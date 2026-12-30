/**
 * Reproduce una sesión en el propio Synthi: los mandos giran, los pines aparecen y las teclas bajan.
 *
 * El momento de cada evento se calcula desde el principio y se compara con el reloj: si uno sale tarde, el
 * siguiente sale a su hora. Los `setTimeout` solo despiertan.
 *
 * Tocar algo mientras suena no la para. Mientras un dedo tiene un mando, manda el dedo; al soltarlo, se pone
 * donde la sesión lo haya llevado entretanto, si lo ha movido. Lo que la sesión no toca se queda como se deje.
 *
 * En pausa el Synthi sigue como esté, con el secuenciador en marcha si lo estaba, y se puede seguir tocando.
 * Al continuar, vuelve a como estaba al parar.
 *
 * @module sesion/reproductor
 */

import { alMomento } from '../utils/deGolpe.js';
import { createLogger } from '../utils/logger.js';
import { desde } from '../core/origen.js';
import { SESION, pulsacionValida, pulsados as losDeAqui } from '../core/pulsados.js';
import { retenidaValida } from '../modules/keyboard.js';
import { oscBridge } from '../osc/oscBridge.js';
import { completarConFabrica } from '../stateSerializer.js';
import { PuenteSynthi } from '../sala/puenteSynthi.js';
import { CLAVE_PARTE, CLAVE_PATCH } from './fichero.js';

const log = createLogger('Sesion');

/** Con un mando cogido, cada cuánto se mira si lo han soltado (ms). */
const MS_SOLTADO = 50;
/** Lo que se duerme como mucho de una vez (ms). */
const MS_SIESTA = 1000;

const esPulsador = (clave) => /^(tecla|gate|boton)\//.test(clave);

/** Cuándo toca cada evento, y el final, con las esperas de más de `espera` ms recortadas. */
export function momentos({ eventos, duracion }, espera = Infinity) {
  let antes = 0;
  let suma = 0;
  const cuando = [...eventos.map(e => e[0]), duracion].map((ms) => {
    suma += Math.min(ms - antes, espera);
    antes = ms;
    return suma;
  });
  return { total: cuando.pop(), cuando };
}

export class Reproductor extends PuenteSynthi {
  /**
   * @param {object} app
   * @param {{ historial?: object, pulsados?: object, osc?: object, reloj?: () => number, alCambiar?: () => void }} [opciones]
   */
  constructor(app, { historial, pulsados = losDeAqui, osc = oscBridge, reloj = () => performance.now(), alCambiar = () => {} } = {}) {
    super(app, { historial });
    this._pulsados = pulsados;
    this._osc = osc;
    this._ahora = reloj;
    this._alCambiar = alCambiar;
    this.sesion = null;
    /** 'parado' (al principio o al final) | 'sonando' | 'pausa' */
    this.estado = 'parado';
    /** Lo más que se espera entre un evento y el siguiente (ms) */
    this.espera = Infinity;
    /** Está poniendo un patch de la sesión: lo que avise de ello es suyo */
    this.poniendo = false;
    this._paso = null;
    this._olvidar();
  }

  _olvidar() {
    this._i = 0;
    this._pos = 0;
    /** Por qué parte va una demo; 0, sin empezar */
    this.parte = 0;
    this._valores = new Map();
    this._teclas = new Map();
    this._aplazadas.clear();
    this._foto = null;
  }

  /** Por dónde va (ms), con las esperas ya recortadas. */
  get posicion() { return this.estado === 'sonando' ? Math.min(this._ahora() - this._cero, this._total) : this._pos; }

  get duracion() { return this.sesion ? this._total : 0; }

  /** @param {object|null} sesion - ya comprobada (fichero.js) */
  cargar(sesion) {
    this.parar();
    this.sesion = sesion;
    if (sesion) this._medir();
  }

  _medir() {
    ({ cuando: this._cuando, total: this._total } = momentos(this.sesion, this.espera));
  }

  /** Se puede cambiar mientras suena: sigue por el mismo evento. */
  ponerEspera(ms) {
    if (!this.sesion) { this.espera = ms; return; }
    const antes = this._i ? this._cuando[this._i - 1] : 0;
    const pasado = this.posicion - antes;
    this.espera = ms;
    this._medir();
    const hueco = (this._cuando[this._i] ?? this._total) - (this._i ? this._cuando[this._i - 1] : 0);
    this._pos = (this._i ? this._cuando[this._i - 1] : 0) + Math.min(pasado, hueco);
    if (this.estado === 'sonando') {
      this._cero = this._ahora() - this._pos;
      if (!this.poniendo) this._avanzar();
    }
  }

  /** Reproduce desde el principio, o sigue desde donde se paró. */
  async tocar() {
    // Aún se está poniendo un patch de la que había: en cuanto acabe
    if (this.poniendo && this.estado !== 'sonando') await this._puesto;
    if (!this.sesion || this.estado === 'sonando' || this.poniendo) return;
    if (this.estado === 'pausa') return this._seguir();
    this._olvidar();
    const { inicio } = this.sesion;
    this._pasar('sonando');
    this._cero = this._ahora();
    if (inicio) {
      // Un paso del historial: con deshacer vuelve lo que hubiera antes de la sesión
      await this._ponerPatch(inicio, async (poner) => { this._paso = await this._historial.registrar(poner); });
      // El patch puede tardar en entrar: el tiempo empieza cuando ya está
      if (this.estado === 'sonando') this._cero = this._ahora();
    }
    this._avanzar();
  }

  pausar() {
    if (this.estado !== 'sonando') return;
    // A medio poner un patch no hay nada fijo que recordar
    if (this.poniendo) { this._puesto.then(() => this.pausar()); return; }
    this._pos = this.posicion;
    clearTimeout(this._despertador);
    this._foto = this.leer();
    this._pulsados.soltarTodo(SESION);
    this._pasar('pausa');
  }

  _seguir() {
    this._pasar('sonando');
    this._cero = this._ahora() - this._pos;
    const ahora = this.leer();
    const claves = new Set([...this._foto.keys(), ...ahora.keys()].filter(k => this._foto.get(k) !== ahora.get(k)));
    for (const k of claves) this._valores.set(k, this._foto.get(k) ?? null);
    this._foto = null;
    desde('sesion', () => {
      alMomento(() => this._poner(claves));
      for (const [clave, valor] of this._teclas) this._pulsados.pulsar(clave, valor, SESION);
    });
    this._avanzar();
  }

  /** Vuelve al principio, y si estaba sonando sigue desde ahí. */
  async alPrincipio() {
    if (!this.sesion || this.poniendo) return;
    const sonaba = this.estado === 'sonando';
    this.parar();
    if (sonaba) await this.tocar();
  }

  /** La deja, con el Synthi como esté. */
  parar() {
    clearTimeout(this._despertador);
    this._pulsados.soltarTodo(SESION);
    this._olvidar();
    this._pasar('parado');
  }

  /** ¿Sigue ahí lo de antes de la sesión? Si se ha deshecho hasta más atrás, ya no pinta nada seguir. */
  get deshecha() { return !!this._paso && !this.poniendo && this._historial.deshecho(this._paso); }

  _pasar(estado) {
    if (estado === 'parado') this._paso = null;
    if (estado === this.estado) return;
    this.estado = estado;
    this._alCambiar();
  }

  _valor(clave) { return this._valores.get(clave); }

  /** Lo que haya movido otro desde la última vez no lo ha visto: aquí no se muestrea. */
  _poner(claves) {
    this._visto = this.leer();
    this.aplicar(claves);
  }

  _apuntar(clave, queda, sitio) {
    const paso = this._paso;
    const historial = this._historial;
    // Lo de antes de la sesión se guarda como estaba
    this._historial = { registrarAjeno: (k, poner) => historial.registrarAjeno(k, poner, paso) };
    try {
      return super._apuntar(clave, queda, sitio);
    } finally {
      this._historial = historial;
    }
  }

  /** Pone lo que toque ya, y se duerme hasta lo siguiente. */
  _avanzar() {
    clearTimeout(this._despertador);
    if (this.estado !== 'sonando' || this.poniendo) return;
    const ahora = this._ahora() - this._cero;
    const { eventos, claves } = this.sesion;
    const { parte } = this;
    // Los mandos se ponen juntos, y antes que la tecla que viene detrás
    let movidas = new Set(this._aplazadas);
    const poner = () => { if (movidas.size) this._poner(movidas); movidas = new Set(); };
    const patch = desde('sesion', () => {
      while (this._i < eventos.length && this._cuando[this._i] <= ahora) {
        const [, k, valor] = eventos[this._i++];
        const clave = claves[k];
        if (clave === CLAVE_PATCH) { poner(); return valor; }
        if (clave === CLAVE_PARTE) this.parte = valor;
        else if (clave.startsWith('/')) { poner(); this._osc.recibir(clave.slice(1), valor); }
        else if (esPulsador(clave)) { poner(); this._pulsar(clave, valor); }
        else { this._valores.set(clave, valor); movidas.add(clave); }
      }
      poner();
      return null;
    });
    if (this.parte !== parte) this._alCambiar();
    if (patch) { this._ponerPatch(patch).then(() => this._avanzar()); return; }
    if (this._i === eventos.length && ahora >= this._total) { this.parar(); return; }
    const falta = (this._cuando[this._i] ?? this._total) - ahora;
    this._despertador = setTimeout(() => this._avanzar(), Math.min(Math.max(0, falta), this._aplazadas.size ? MS_SOLTADO : MS_SIESTA));
  }

  _pulsar(clave, valor) {
    if (valor === null) {
      this._teclas.delete(clave);
      this._pulsados.soltar(clave, SESION);
    } else if (pulsacionValida(clave, valor)) {
      if (clave.startsWith('boton/')) { this._pulsados.toque(clave, SESION); return; }
      this._teclas.set(clave, valor);
      this._pulsados.pulsar(clave, valor, SESION);
    }
  }

  /** El Synthi entero de una vez, con lo que no va en el patch. */
  _ponerPatch(foto, envolver) {
    this._puesto = this._ponerFoto(foto, envolver);
    return this._puesto;
  }

  async _ponerFoto({ patch, marcha, retenidas }, envolver = null) {
    const app = this._app;
    const poner = async () => {
      await app._applyPatch(completarConFabrica(patch, app._estadoDeFabrica), { abrir: true });
      if (marcha) app._sequencerModule?.ponerMarcha(marcha);
      for (const [lado, nota] of Object.entries(retenidas ?? {})) if (retenidaValida(nota)) app._keyboardModules?.[lado]?.ponerRetenida(nota);
    };
    this.poniendo = true;
    this._aplazadas.clear();
    this._visto = this.leer();
    try {
      if (envolver) await envolver(poner);
      else {
        await this._historial.sinApuntar(poner);
        const queda = this.leer();
        for (const k of new Set([...this._visto.keys(), ...queda.keys()])) this._apuntar(k, queda.get(k) ?? null, this._sitio(k));
      }
    } catch (e) {
      log.error('No se pudo poner un patch de la sesión:', e);
    } finally {
      this.poniendo = false;
    }
  }
}
