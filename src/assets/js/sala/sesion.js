/**
 * El protocolo de la sala: qué se dicen los aparatos para que todos tengan el
 * mismo documento. No sabe por dónde viajan los mensajes (ver «transporte») ni
 * qué es un oscilador (ver enlaceSynthi.js).
 *
 * Mensajes (objetos planos, JSON):
 *   hola       {p, id, nombre, raiz, edad, h, g, m, s, yo, ve, ma, d, q}  al conocerse y cada pocos segundos
 *   asciende   {raiz}                          «tu documento es el de la sala»
 *   estado     {raiz, e, q}                    el documento entero
 *   cambios    {raiz, e, j}                    unas cuantas entradas; j: no las ha movido una mano (un patch, deshacer)
 *   versiones  {raiz, v}                       lo que tengo, si los resúmenes difieren
 *   pide       {raiz, k}                       claves que el otro tiene más nuevas
 *   gesto      {raiz, g, k, a, v}              una tecla, un gate o un botón
 *   marcha     {raiz, q}                       por dónde va el máster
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
 * El máster
 * ---------
 * Uno lleva lo que no puede hacer cada cual por su cuenta: el secuenciador. Es
 * una clave más del documento, «sala/maestro», con su identificador y un «*» si
 * ha echado el candado. Así, si dos lo cogen a la vez, todos acaban viendo al
 * mismo, y quien entra lo sabe. De entrada es el dueño del documento. Lo coge
 * quien quiera, salvo con candado; y si desaparece, el más antiguo.
 * Quien se queda solo lo es de forma interina, sin escribirlo: no sabe si se han
 * ido los demás o se ha ido él, y al volver no ha de quitárselo a nadie. Quien
 * siendo máster se ha quedado dormido (un móvil bloqueado), al despertar lo dice
 * (d), y se lo queda quien lo estuviera llevando (ma: el máster, para cada uno).
 * Su marcha va en q = [id, u, datos], numerada (u) y siempre completa: la más
 * nueva vale por todas las anteriores. Lleva el suyo cada «hola», y la pasa
 * quien la recibe a los que no ven al máster (ve: el máster, si se le ve).
 * Qué hay en los datos no es cosa de aquí.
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
export const PROTOCOLO = 3;
/** Cada cuánto se manda el resumen (ms). */
export const MS_HOLA = 3000;
/** Sin noticias de un aparato durante este tiempo, se le da por callado (ms). */
export const MS_CALLADO = 10000;
/** Una edad llega con el retardo de la red: por menos que esto, no es más antiguo (ms). */
const MARGEN_EDAD = 2000;
const MAX_NOMBRE = 24;
/** Cosas distintas que puede pulsar un aparato: de sobra para las teclas, y con tope. */
const MAX_PULSABLES = 512;
const CLAVE_MAESTRO = 'sala/maestro';
/** Marchas de otros que se guardan: la del que aún no se sabe que es el máster ya puede haber llegado. */
const MAX_MARCHAS = 16;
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
const idValido = (id) => typeof id === 'string' && id.length > 0 && id.length <= 64;
const claveDeGesto = (k) => typeof k === 'string' && k.length > 0 && k.length <= 64;

/** Lo que se sabe de las manos de otro aparato. */
const manosVacias = () => ({
  /** clave → {n, pulsada}: el último gesto suyo en esa clave */
  claves: new Map(),
  /** El último gesto del que habló un «hola»: las pulsaciones de antes ya están contadas */
  contados: 0
});

const raizValida = (r) => !!r && Number.isFinite(r.peso) && r.peso >= 0
  && idValido(r.id);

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
   * @param {(claves: string[], como: { sinMano: boolean }) => void} o.alCambiar - han llegado cambios de fuera
   * @param {() => void} o.alSustituir - el documento entero es otro
   * @param {() => void} [o.alPresencia] - cambia quién está
   * @param {(aparato: string, clave: string, accion: 'pulsar'|'soltar'|'toque', valor: *) => void} [o.alGesto]
   * @param {(soy: boolean) => void} [o.alMaestro] - el máster es otro: ¿lo es este aparato?
   * @param {(datos: *) => void} [o.alMarcha] - por dónde va el máster, si es otro
   * @param {(error: {codigo: string}) => void} [o.alError]
   */
  constructor({ transporte, nombre = '', estado = [], alCambiar, alSustituir, alPresencia, alGesto, alMaestro, alMarcha, alError, id = nuevoId(), reloj = relojReal }) {
    this.id = id;
    this.nombre = String(nombre).slice(0, MAX_NOMBRE);
    this.doc = new Documento(id);
    for (const [k, v] of estado) this.doc.escribir(k, v);
    this.doc.escribir(CLAVE_MAESTRO, id);
    this.raiz = { peso: 0, id };
    this._transporte = transporte;
    this._reloj = reloj;
    this._alCambiar = alCambiar ?? (() => {});
    this._alSustituir = alSustituir ?? (() => {});
    this._alPresencia = alPresencia ?? (() => {});
    this._alGesto = alGesto ?? (() => {});
    this._alMaestro = alMaestro ?? (() => {});
    this._alMarcha = alMarcha ?? (() => {});
    this._alError = alError ?? (() => {});
    /** Canal del transporte → aparato que hay al otro lado */
    this._otros = new Map();
    /** Cuántos gestos se han hecho aquí, y lo que se tiene pulsado: clave → [valor, número] */
    this._gestos = 0;
    this._pulsado = new Map();
    /** Cuántos «hola» se han mandado */
    this._holas = 0;
    /** El máster que se ha contado a la aplicación, y desde cuándo falta (null: está) */
    this._maestroDe = this._escritoDe = id;
    this._interino = false;
    this._faltaDesde = null;
    /** Última noticia suya, y el último máster al que se ha visto irse */
    this._oido = 0;
    this._ido = null;
    /** Este aparato era el máster y ha estado parado un rato */
    this._dormido = false;
    /** id → [id, u, datos]: por dónde iba cada uno; la de aquí, también */
    this._marchas = new Map();
    this._dentro = false;
  }

  async entrar() {
    this._dentro = true;
    this._desde = this._llegada = this._oido = this._ultimoLatido = this._reloj.ahora();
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
        this._perder(otro);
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
    const { id: maestro } = this.maestro();
    return [...this._otros.values()].map(({ id, nombre, callado, otraVersion }) => ({ id, nombre, callado, otraVersion, maestro: id === maestro }));
  }

  /** Quién es el máster. @returns {{ id: string|null, soy: boolean, candado: boolean }} */
  maestro() {
    return this._interino ? { id: this.id, soy: true, candado: false } : this._escrito();
  }

  /** Quién es el máster según el documento. */
  _escrito() {
    const v = this.doc.valor(CLAVE_MAESTRO);
    const candado = typeof v === 'string' && v.endsWith('*');
    const id = candado ? v.slice(0, -1) : v;
    return idValido(id) ? { id, soy: id === this.id, candado } : { id: null, soy: false, candado: false };
  }

  /** Este aparato pasa a ser el máster. @returns {boolean} false si otro tiene echado el candado */
  tomarMaestro() {
    const { id, soy, candado } = this.maestro();
    if (soy) return true;
    if (candado && this._esta(id)) return false;
    this._nombrarme(false);
    return true;
  }

  /** Con candado nadie más puede hacerse máster. Solo lo pone y lo quita él. */
  ponerCandado(candado) {
    const { soy, candado: antes } = this.maestro();
    if (soy && candado !== antes) this._nombrarme(candado);
  }

  /**
   * El máster cuenta por dónde va.
   * @param {*} datos - lo que ha pasado
   * @param {*} [queda] - cómo ha quedado, para quien llegue después
   */
  marchar(datos, queda = datos) {
    if (!this.maestro().soy) return;
    const u = (this._marchas.get(this.id)?.[1] ?? 0) + 1;
    this._marchas.set(this.id, [this.id, u, queda]);
    if (this._otros.size) this._enviar({ t: 'marcha', raiz: this.raiz, q: [this.id, u, datos] });
  }

  /**
   * Cambios hechos aquí: [[clave, valor], …]. Se envían en un solo mensaje.
   * @param {{ sinMano?: boolean }} [como] - sinMano: es un patch, un deshacer…, y en los demás también ha de ir al momento
   */
  escribir(cambios, { sinMano = false } = {}) {
    const e = cambios.map(([k, v]) => this.doc.escribir(k, v));
    if (e.length && this._otros.size) this._enviar({ t: 'cambios', raiz: this.raiz, e, ...(sinMano ? { j: true } : {}) });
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
    const { id } = this._escrito();
    const { id: ma } = this.maestro();
    return { t: 'hola', p: PROTOCOLO, id: this.id, nombre: this.nombre, raiz: this.raiz, edad: this._edad(), h: this.doc.resumen(),
      g: this._gestos, m: [...this._pulsado].map(([k, [v, n]]) => [k, v, n]),
      s: ++this._holas, yo: Math.round(this._reloj.ahora() - this._llegada), ve: id === this.id || this._cerca(id) ? id : null,
      ma, d: this._dormido, q: this._marchas.get(ma) ?? null };
  }

  /** Hay conexión con un aparato: nos presentamos. */
  _conocer(canal) {
    if (this._otros.has(canal)) return;
    this._otros.set(canal, { id: null, nombre: '', visto: this._reloj.ahora(), callado: false, otraVersion: false, manos: manosVacias(), holas: 0, llego: null, ve: null, gracia: false });
    this._enviar(this._hola(), canal);
    this._alPresencia();
  }

  _enviar(mensaje, canal = null) {
    if (this._dentro) this._transporte.enviar(mensaje, canal);
  }

  _latido() {
    const ahora = this._reloj.ahora();
    // Si el que ha estado parado es este aparato, los demás no han callado: se
    // les da hasta el siguiente latido para decir algo
    const parado = ahora - this._ultimoLatido;
    const desperto = parado > MS_HOLA * 2;
    this._ultimoLatido = ahora;
    if (desperto) this._oido = ahora;
    if (parado > MS_CALLADO && this._escrito().soy) this._dormido = true;
    let cambio = false;
    for (const [canal, o] of this._otros) {
      const enSilencio = ahora - o.visto > MS_CALLADO;
      const callado = o.callado || (enSilencio && (!desperto || o.gracia));
      o.gracia = enSilencio && desperto;
      if (callado === o.callado) continue;
      o.callado = callado;
      cambio = true;
      if (callado) {
        this._soltar(o, canal);
        this._perder(o);
      }
    }
    if (cambio) this._alPresencia();
    const { soy } = this.maestro();
    // Un número más aunque no pase nada: a quien no lo vea le dice que sigue ahí
    if (soy) {
      const [, u, datos] = this._marchas.get(this.id) ?? [this.id, 0, null];
      this._marchas.set(this.id, [this.id, u + 1, datos]);
    }
    this._repasarMaestro();
    if (this._otros.size) this._enviar(this._hola());
  }

  _recibir(m, canal) {
    if (!this._dentro || !m || typeof m !== 'object') return;
    // Su presentación puede adelantarse al aviso de que ha llegado
    if (m.t === 'hola') this._conocer(canal);
    const otro = this._otros.get(canal);
    if (!otro) return;
    otro.visto = this._reloj.ahora();
    otro.gracia = false;
    if (otro.callado) { otro.callado = false; this._alPresencia(); }
    if (m.t === 'hola') return this._alHola(m, canal, otro);
    // Hasta que no se presente no se sabe si habla el mismo protocolo
    if (otro.id === null || otro.otraVersion || !raizValida(m.raiz)) return;
    if (m.t === 'gesto') return this._recibirGesto(m, canal, otro);
    if (m.t === 'marcha') return this._recibirMarcha(m, canal);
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
        if (orden === 0) this._integrar(m.e, m.j === true);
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
        const e = [...new Set(m.k)].map(k => this.doc.entrada(k)).filter(Boolean);
        if (e.length) this._enviar({ t: 'cambios', raiz: this.raiz, e }, canal);
        break;
      }
    }
  }

  _alHola(m, canal, otro) {
    if (!idValido(m.id) || m.id === this.id) return;
    const otraVersion = m.p !== PROTOCOLO;
    const nombre = typeof m.nombre === 'string' ? m.nombre.slice(0, MAX_NOMBRE) : '';
    // Por el mismo canal, otra estancia: sus gestos empiezan de cero
    if (otro.id !== null && otro.id !== m.id) {
      this._soltar(otro, canal, true);
      Object.assign(otro, { holas: 0, llego: null, ve: null });
    }
    if (otro.id !== m.id || otro.nombre !== nombre || otro.otraVersion !== otraVersion) {
      Object.assign(otro, { id: m.id, nombre, otraVersion });
      this._alPresencia();
    }
    if (otraVersion || !raizValida(m.raiz)) return;
    const suya = m.raiz;
    const orden = compararRaiz(suya, this.raiz);
    if (otro.id === this._ido) this._ido = null;
    // Uno adelantado por otro más nuevo no dice a quién ve ahora
    if (Number.isSafeInteger(m.s) && m.s > otro.holas) Object.assign(otro, { holas: m.s, ve: idValido(m.ve) ? m.ve : null });
    // Con el retardo de la red siempre parece más nuevo de lo que es: el menor es el mejor
    if (Number.isFinite(m.yo)) otro.llego = Math.min(otro.llego ?? Infinity, otro.visto - m.yo);
    if (orden === 0) {
      // Se quedó dormido siendo el máster: no lo recupera
      if (m.d === true && this._interino) this._nombrarme(false);
      else if (this._dormido && m.ma === this.id) this._dormido = false;
    }
    this._recibirMarcha(m, canal);
    this._repasarMaestro();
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
    this._enviar({ t: 'estado', raiz: this.raiz, edad: this._edad(), e: this.doc.entradas(), q: this._marchas.get(this.maestro().id) ?? null }, canal);
  }

  // ── El máster ──────────────────────────────────────────────────────────

  _nombrarme(candado) {
    this._interino = this._dormido = false;
    this.escribir([[CLAVE_MAESTRO, candado ? `${this.id}*` : this.id]]);
    this._repasarMaestro();
    this._alPresencia();
  }

  /** Los que están ahora mismo, con conexión directa. */
  _vivos() { return [...this._otros.values()].filter(o => o.id !== null && !o.callado && !o.otraVersion); }

  _cerca(id) { return this._vivos().some(o => o.id === id); }

  /** Uno se ha ido o ha callado. Si era el máster, que los demás sepan que aquí ya no se le ve. */
  _perder({ id }) {
    if (id === null || id !== this._escrito().id) return;
    this._ido = id;
    if (this._otros.size) this._enviar(this._hola());
    this._repasarMaestro();
  }

  /** ¿Sigue el máster en la sala, se le vea o no? */
  _esta(id) {
    if (id === null) return false;
    if (id === this.id || this._vivos().some(o => o.id === id || o.ve === id)) return true;
    // Al que nunca se ha visto se le conoce por otros: cuentan sus noticias
    return id !== this._ido && this._reloj.ahora() - this._oido <= MS_CALLADO;
  }

  /** Si falta el máster pone al más antiguo, y si ha cambiado lo cuenta. */
  _repasarMaestro() {
    if (!this._dentro) return;
    const ahora = this._reloj.ahora();
    const escrito = this._escrito().id;
    if (escrito !== this._escritoDe) {
      this._escritoDe = escrito;
      this._oido = ahora;
      this._faltaDesde = null;
      if (escrito !== this.id) this._dormido = false;
      // Que se sepa ya si aquí se ve al nuevo: si otro lo pierde, cuenta con ello
      if (this._otros.size) this._enviar(this._hola());
    }
    if (this._esta(escrito)) {
      this._faltaDesde = null;
      this._interino = false;
    } else {
      this._faltaDesde ??= ahora;
      const vivos = this._vivos();
      // El más antiguo puede no haberse dado cuenta: no se le espera siempre
      const meToca = vivos.every(o => o.llego === null || o.llego >= this._llegada) || ahora - this._faltaDesde > MS_HOLA * 2;
      if (meToca && vivos.length) return this._nombrarme(false);
      if (meToca) this._interino = true;
    }
    const { id, soy } = this.maestro();
    if (id === this._maestroDe) return;
    this._maestroDe = id;
    this._alMaestro(soy);
    const suya = this._marchas.get(id);
    if (suya && !soy) this._alMarcha(suya[2]);
    this._alPresencia();
  }

  _recibirMarcha({ raiz, q }, canal) {
    if (!Array.isArray(q) || !idValido(q[0]) || q[0] === this.id || !Number.isSafeInteger(q[1]) || q[1] < 1) return;
    if (compararRaiz(raiz, this.raiz) !== 0) return;
    const [id, u, datos] = q;
    if (u <= (this._marchas.get(id)?.[1] ?? 0)) return;
    this._marchas.delete(id);
    this._marchas.set(id, [id, u, datos]);
    for (const k of this._marchas.keys()) {
      if (this._marchas.size <= MAX_MARCHAS) break;
      if (k !== this.id && k !== id) this._marchas.delete(k);
    }
    if (id !== this.maestro().id) return;
    this._oido = this._reloj.ahora();
    for (const [c, o] of this._otros) {
      if (c !== canal && o.id !== id && o.ve !== id && !o.otraVersion) this._enviar({ t: 'marcha', raiz: this.raiz, q }, c);
    }
    this._alMarcha(datos);
  }

  _integrar(entradas, sinMano = false) {
    const claves = this.doc.integrar(entradas);
    const suyas = claves.filter(k => k !== CLAVE_MAESTRO);
    if (suyas.length) this._alCambiar(suyas, { sinMano });
    if (suyas.length === claves.length) return;
    this._repasarMaestro();
    // El candado también se enseña
    this._alPresencia();
  }

  /** El documento del otro sustituye al mío. */
  _adoptar(m) {
    const doc = new Documento(this.id);
    // Uno sin nada quitaría todos los pines
    if (!doc.integrar(m.e).length) return;
    this.doc = doc;
    this.raiz = { peso: m.raiz.peso, id: m.raiz.id };
    if (Number.isFinite(m.edad)) this._desde = this._reloj.ahora() - m.edad;
    this._alSustituir();
    this._repasarMaestro();
    this._recibirMarcha(m, null);
    // Quien venga detrás de mí se entera ya, sin esperar al próximo latido
    this._enviar(this._hola());
  }
}
