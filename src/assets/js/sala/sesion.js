/**
 * El protocolo de la sala: qué se dicen los aparatos para que todos tengan el
 * mismo documento. No sabe por dónde viajan los mensajes (ver «transporte») ni
 * qué es un oscilador (ver enlaceSynthi.js).
 *
 * Mensajes (objetos planos, JSON):
 *   hola       {p, id, nombre, raiz, edad, h, g, m}  al conocerse y cada pocos segundos
 *   asciende   {raiz}                          «tu documento es el de la sala»
 *   estado     {raiz, e}                       el documento entero
 *   cambios    {raiz, e}                       unas cuantas entradas
 *   versiones  {raiz, v}                       lo que tengo, si los resúmenes difieren
 *   pide       {raiz, k}                       claves que el otro tiene más nuevas
 *   gesto      {raiz, g, k, a, v}              una tecla, un gate o un botón
 *
 * De quién es el documento
 * ------------------------
 * Cada uno entra con el suyo, y dos documentos de origen distinto no se
 * mezclan: uno sustituye al otro. Los distingue su raíz {peso, id}. La de quien
 * está solo pesa 0. Cuando dos se encuentran, la que lleva más tiempo en la
 * sala asciende: su peso pasa a ser ese tiempo, y no cambia más. Entre raíces
 * que ya pesan gana la mayor, siempre la misma, la mire quien la mire.
 * El tiempo es una duración medida en cada aparato, nunca la hora.
 *
 * Los gestos
 * ----------
 * Una tecla no es un mando: no tiene un valor que se guarde, y un botón
 * repetido sería otra pulsación. Van aparte, numerados por quien los hace, y
 * cada «hola» lleva lo que se tiene pulsado (m, con el número del último
 * gesto, g): lo que se perdiera por el camino se pulsa o se suelta entonces. De
 * quien se va, o deja de dar señales, se suelta todo.
 *
 * Nada depende de que un mensaje llegue: cada «hola» vuelve a poner en marcha
 * lo que falte.
 *
 * Transporte: { entrar({alMensaje, alLlegar, alMarchar, alError}), salir(),
 *               enviar(mensaje, destino?) }, con destino null = todos.
 *
 * @module sala/sesion
 * @see /SALA-DISTRIBUIDA.md
 */

import { Documento } from './documento.js';

/** Versión del protocolo: dos distintas no se entienden, y se dice en pantalla. */
export const PROTOCOLO = 2;
/** Cada cuánto se manda el resumen (ms). */
export const MS_HOLA = 3000;
/** Sin noticias de un aparato durante este tiempo, se le da por callado (ms). */
export const MS_CALLADO = 10000;
/** Una edad llega con el retardo de la red: por menos que esto, no es más antiguo (ms). */
const MARGEN_EDAD = 2000;
const MAX_NOMBRE = 24;
/** Cosas distintas que puede pulsar un aparato: de sobra para las teclas, y con tope. */
const MAX_PULSABLES = 512;
const ACCIONES = new Set(['pulsar', 'soltar', 'toque']);

const relojReal = {
  ahora: () => performance.now(),
  cada: (fn, ms) => { const t = setInterval(fn, ms); return () => clearInterval(t); }
};

/** Identificador al azar para esta estancia en la sala. */
export function nuevoId() {
  const b = new Uint8Array(8);
  crypto.getRandomValues(b);
  return [...b].map(x => x.toString(16).padStart(2, '0')).join('');
}

const numeroDeGesto = (n) => Number.isSafeInteger(n) && n > 0;
const claveDeGesto = (k) => typeof k === 'string' && k.length > 0 && k.length <= 64;

/** Lo que se sabe de las manos de otro aparato. */
const manosVacias = () => ({
  /** clave → {n, pulsada}: el último gesto suyo en esa clave */
  claves: new Map(),
  /** El último gesto del que habló un «hola»: las pulsaciones de antes ya están contadas */
  contados: 0
});

const raizValida = (r) => !!r && Number.isFinite(r.peso) && r.peso >= 0
  && typeof r.id === 'string' && r.id.length > 0 && r.id.length <= 64;

/** Orden total entre raíces: > 0 si gana a. */
export function compararRaiz(a, b) {
  if (a.peso !== b.peso) return a.peso - b.peso;
  return a.id === b.id ? 0 : (a.id > b.id ? 1 : -1);
}

export class SesionSala {
  /**
   * @param {object} o
   * @param {object} o.transporte
   * @param {string} [o.nombre] - cómo se presenta este aparato
   * @param {Iterable<[string, *]>} o.estado - lo que trae este aparato
   * @param {(claves: string[]) => void} o.alCambiar - han llegado cambios de fuera
   * @param {() => void} o.alSustituir - el documento entero es otro
   * @param {() => void} [o.alPresencia] - cambia quién está
   * @param {(aparato: string, clave: string, accion: 'pulsar'|'soltar'|'toque', valor: *) => void} [o.alGesto]
   * @param {(error: {codigo: string}) => void} [o.alError]
   */
  constructor({ transporte, nombre = '', estado = [], alCambiar, alSustituir, alPresencia, alGesto, alError, id = nuevoId(), reloj = relojReal }) {
    this.id = id;
    this.nombre = String(nombre).slice(0, MAX_NOMBRE);
    this.doc = new Documento(id);
    for (const [k, v] of estado) this.doc.escribir(k, v);
    this.raiz = { peso: 0, id };
    this._transporte = transporte;
    this._reloj = reloj;
    this._alCambiar = alCambiar ?? (() => {});
    this._alSustituir = alSustituir ?? (() => {});
    this._alPresencia = alPresencia ?? (() => {});
    this._alGesto = alGesto ?? (() => {});
    this._alError = alError ?? (() => {});
    /** Canal del transporte → aparato que hay al otro lado */
    this._otros = new Map();
    /** Cuántos gestos se han hecho aquí, y lo que se tiene pulsado: clave → [valor, número] */
    this._gestos = 0;
    this._pulsado = new Map();
    this._dentro = false;
  }

  async entrar() {
    this._dentro = true;
    this._desde = this._reloj.ahora();
    this._parar = this._reloj.cada(() => this._latido(), MS_HOLA);
    await this._transporte.entrar({
      alMensaje: (m, canal) => this._recibir(m, canal),
      alLlegar: (canal) => {
        if (this._dentro) this._conocer(canal);
      },
      alMarchar: (canal) => {
        const otro = this._otros.get(canal);
        if (!otro || !this._dentro) return;
        this._otros.delete(canal);
        this._soltar(otro, canal);
        this._alPresencia();
      },
      alError: (e) => { if (this._dentro) this._alError(e); }
    });
  }

  async salir() {
    if (!this._dentro) return;
    this._dentro = false;
    this._parar?.();
    for (const [canal, otro] of this._otros) this._soltar(otro, canal);
    this._otros.clear();
    await this._transporte.salir();
  }

  /** Los demás aparatos con los que hay conexión directa. */
  aparatos() {
    return [...this._otros.values()].map(({ id, nombre, callado, otraVersion }) => ({ id, nombre, callado, otraVersion }));
  }

  /** Cambios hechos aquí: [[clave, valor], …]. Se envían en un solo mensaje. */
  escribir(cambios) {
    const e = cambios.map(([k, v]) => this.doc.escribir(k, v));
    if (e.length && this._otros.size) this._enviar({ t: 'cambios', raiz: this.raiz, e });
  }

  /**
   * Una tecla, un gate o un botón tocado aquí. Sale en el momento.
   * @param {'pulsar'|'soltar'|'toque'} accion
   */
  gesto(clave, accion, valor = null) {
    const n = ++this._gestos;
    if (accion === 'pulsar') this._pulsado.set(clave, [valor, n]);
    else if (accion === 'soltar') this._pulsado.delete(clave);
    if (this._otros.size) this._enviar({ t: 'gesto', raiz: this.raiz, g: n, k: clave, a: accion, v: valor });
  }

  // ───────────────────────────────────────────────────────────────────────

  /** Cuánto lleva en la sala el documento que tengo (ms). */
  _edad() { return Math.max(1, Math.round(this._reloj.ahora() - this._desde)); }

  _hola() {
    return { t: 'hola', p: PROTOCOLO, id: this.id, nombre: this.nombre, raiz: this.raiz, edad: this._edad(), h: this.doc.resumen(),
      g: this._gestos, m: [...this._pulsado].map(([k, [v, n]]) => [k, v, n]) };
  }

  /** Hay conexión con un aparato: nos presentamos. */
  _conocer(canal) {
    if (this._otros.has(canal)) return;
    this._otros.set(canal, { id: null, nombre: '', visto: this._reloj.ahora(), callado: false, otraVersion: false, manos: manosVacias() });
    this._enviar(this._hola(), canal);
    this._alPresencia();
  }

  _enviar(mensaje, canal = null) {
    if (this._dentro) this._transporte.enviar(mensaje, canal);
  }

  _latido() {
    const ahora = this._reloj.ahora();
    let cambio = false;
    for (const [canal, o] of this._otros) {
      const callado = ahora - o.visto > MS_CALLADO;
      if (callado === o.callado) continue;
      o.callado = callado;
      cambio = true;
      if (callado) this._soltar(o, canal);
    }
    if (cambio) this._alPresencia();
    if (this._otros.size) this._enviar(this._hola());
  }

  _recibir(m, canal) {
    if (!this._dentro || !m || typeof m !== 'object') return;
    // Su presentación puede adelantarse al aviso de que ha llegado
    if (m.t === 'hola') this._conocer(canal);
    const otro = this._otros.get(canal);
    if (!otro) return;
    otro.visto = this._reloj.ahora();
    if (otro.callado) { otro.callado = false; this._alPresencia(); }
    if (m.t === 'hola') return this._alHola(m, canal, otro);
    // Hasta que no se presente no se sabe si habla el mismo protocolo
    if (otro.id === null || otro.otraVersion || !raizValida(m.raiz)) return;
    if (m.t === 'gesto') return this._recibirGesto(m, canal, otro);
    const orden = compararRaiz(m.raiz, this.raiz);
    switch (m.t) {
      case 'asciende':
        // Solo si sigue siendo mi documento, y sigo solo con él
        if (orden === 0 && this.raiz.peso === 0) { this._ascender(); this._enviar(this._hola()); this._darEstado(canal); }
        break;
      case 'estado':
        if (orden > 0) this._adoptar(m);
        else if (orden === 0) this._integrar(m.e);
        break;
      case 'cambios':
        // De otro documento no se mezcla nada: el «hola» lo pondrá en su sitio
        if (orden === 0) this._integrar(m.e);
        break;
      case 'versiones': {
        if (orden !== 0) break;
        const { dar, pedir } = this.doc.comparar(m.v);
        if (dar.length) this._enviar({ t: 'cambios', raiz: this.raiz, e: dar }, canal);
        if (pedir.length) this._enviar({ t: 'pide', raiz: this.raiz, k: pedir }, canal);
        break;
      }
      case 'pide': {
        if (orden !== 0 || !Array.isArray(m.k)) break;
        const e = m.k.map(k => this.doc.entrada(k)).filter(Boolean);
        if (e.length) this._enviar({ t: 'cambios', raiz: this.raiz, e }, canal);
        break;
      }
    }
  }

  _alHola(m, canal, otro) {
    const otraVersion = m.p !== PROTOCOLO;
    const nombre = String(m.nombre ?? '').slice(0, MAX_NOMBRE);
    // Por el mismo canal, otra estancia: sus gestos empiezan de cero
    if (otro.id !== null && otro.id !== m.id) this._soltar(otro, canal, true);
    if (otro.id !== m.id || otro.nombre !== nombre || otro.otraVersion !== otraVersion) {
      Object.assign(otro, { id: m.id, nombre, otraVersion });
      this._alPresencia();
    }
    if (otraVersion || !raizValida(m.raiz) || typeof m.id !== 'string') return;
    const suya = m.raiz;
    const orden = compararRaiz(suya, this.raiz);
    this._repasarManos(m, canal, otro, orden === 0);
    if (orden === 0) {
      if (m.h !== this.doc.resumen()) this._enviar({ t: 'versiones', raiz: this.raiz, v: this.doc.versiones() }, canal);
      return;
    }
    if (suya.peso === 0 && this.raiz.peso === 0) {
      // Dos que estaban solos. Lo decide uno de los dos, el de menor id, para
      // que el retardo no haga que ambos se crean el más antiguo.
      if (this.id > m.id) return;
      if (this._edad() < m.edad) { this._enviar({ t: 'asciende', raiz: suya }, canal); return; }
      this._ascender();
      this._enviar(this._hola());
      this._darEstado(canal);
      return;
    }
    if (this.raiz.peso === 0) {
      // Yo solo, y él con un documento compartido. Solo si llevo aquí más
      // tiempo que ese documento, el bueno es el mío.
      if (this._edad() > m.edad + MARGEN_EDAD) { this._ascender(); this._darEstado(canal); }
      this._enviar(this._hola());
      return;
    }
    // Aquí ya pesa el mío. Si gana, se lo doy, salvo que el suyo sea más antiguo y vaya a ascender
    if (orden < 0 && !(suya.peso === 0 && m.edad > this._edad() + MARGEN_EDAD)) this._darEstado(canal);
    else if (orden > 0) this._enviar(this._hola(), canal);
  }

  /** Con el mismo documento se pulsa; soltar, siempre. */
  _recibirGesto(m, canal, { manos }) {
    if (!numeroDeGesto(m.g) || !claveDeGesto(m.k) || !ACCIONES.has(m.a)) return;
    const ultimo = manos.claves.get(m.k);
    // Repetido, o adelantado por otro más nuevo de la misma tecla
    if (ultimo ? m.g <= ultimo.n : manos.claves.size >= MAX_PULSABLES) return;
    if (m.a !== 'soltar' && compararRaiz(m.raiz, this.raiz) !== 0) return;
    // Un «hola» posterior ya dijo si seguía pulsada
    if (m.a === 'pulsar' && m.g <= manos.contados) return;
    manos.claves.set(m.k, { n: m.g, pulsada: m.a === 'pulsar' });
    if (m.a !== 'soltar' || ultimo?.pulsada) this._alGesto(canal, m.k, m.a, m.v);
  }

  /** Lo que dice un «hola» que su aparato tiene pulsado, contra lo que se sabía. */
  _repasarManos(m, canal, { manos }, mismoDocumento) {
    if (!Number.isSafeInteger(m.g) || m.g < manos.contados || !Array.isArray(m.m)) return;
    const suyas = new Map();
    for (const e of m.m.slice(0, MAX_PULSABLES)) {
      if (Array.isArray(e) && claveDeGesto(e[0]) && numeroDeGesto(e[2])) suyas.set(e[0], e);
    }
    for (const [k, u] of manos.claves) {
      // Una pulsación más nueva que este «hola» se queda
      if (!u.pulsada || suyas.has(k) || u.n > m.g) continue;
      u.pulsada = false;
      this._alGesto(canal, k, 'soltar', null);
    }
    if (!mismoDocumento) return;
    manos.contados = m.g;
    for (const [k, v, n] of suyas.values()) {
      const u = manos.claves.get(k);
      if (u ? n <= u.n : manos.claves.size >= MAX_PULSABLES) continue;
      manos.claves.set(k, { n, pulsada: true });
      this._alGesto(canal, k, 'pulsar', v);
    }
  }

  /** Suelta todo lo que tuviera un aparato. @param {boolean} [otraEstancia] - y olvida sus números */
  _soltar(otro, canal, otraEstancia = false) {
    const { claves } = otro.manos;
    if (otraEstancia) otro.manos = manosVacias();
    for (const [k, u] of claves) {
      if (!u.pulsada) continue;
      // Si vuelve y la sigue teniendo, su «hola» la vuelve a pulsar
      claves.delete(k);
      this._alGesto(canal, k, 'soltar', null);
    }
  }

  _ascender() { this.raiz = { peso: this._edad(), id: this.raiz.id }; }

  _darEstado(canal) {
    this._enviar({ t: 'estado', raiz: this.raiz, edad: this._edad(), e: this.doc.entradas() }, canal);
  }

  _integrar(entradas) {
    const claves = this.doc.integrar(entradas);
    if (claves.length) this._alCambiar(claves);
  }

  /** El documento del otro sustituye al mío. */
  _adoptar(m) {
    const doc = new Documento(this.id);
    doc.integrar(m.e);
    this.doc = doc;
    this.raiz = { peso: m.raiz.peso, id: m.raiz.id };
    if (Number.isFinite(m.edad)) this._desde = this._reloj.ahora() - m.edad;
    this._alSustituir();
    // Quien venga detrás de mí se entera ya, sin esperar al próximo latido
    this._enviar(this._hola());
  }
}
