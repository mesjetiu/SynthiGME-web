/**
 * Ata la sala al Synthi de este aparato.
 *
 * Al documento van los mandos (sus claves, en mandos.js) y los pines:
 *
 *   audio/<fila>/<columna>   color del pin, o null si no hay
 *   control/<fila>/<columna>
 *
 * Lo de aquí se descubre mirando, no avisando: treinta veces por segundo se lee
 * la interfaz y lo que ha cambiado desde la última vez se envía. Así entra todo
 * lo que mueva un mando, venga del dedo, de MIDI, de un patch o de deshacer; los
 * pasos intermedios se funden solos, y el último no se puede perder.
 *
 * Lo que llega se aplica y se apunta como ya visto, con el valor que de verdad
 * ha quedado en el mando. Por eso no vuelve a salir: no hay ningún plazo
 * durante el que se ignore nada.
 *
 * Las teclas, los gates y los botones no tienen posición que guardar: van
 * aparte, como gestos, en el momento en que se tocan (core/pulsados.js).
 *
 * El secuenciador lo lleva el máster de la sala. Cuenta cada paso que da, y los
 * demás lo siguen: con el reloj al máximo son 500 por segundo, así que el
 * primero sale al momento y los siguientes, juntos cada MS_TANDA.
 *
 * @module sala/enlaceSynthi
 * @see /SALA-DISTRIBUIDA.md
 */

import { createLogger } from '../utils/logger.js';
import { flashGlow } from '../ui/glowManager.js';
import { undoRedoManager } from '../state/undoRedoManager.js';
import { sessionManager } from '../state/sessionManager.js';
import { pulsados as losDeAqui, pulsacionValida } from '../core/pulsados.js';
import { mandosDe, ponerEnRuta } from './mandos.js';

const log = createLogger('Sala');

/** Cada cuánto se mira la interfaz (ms). */
export const MS_MUESTRA = 33;
/** Como mucho, cada cuánto se mandan los pasos del secuenciador (ms). */
export const MS_TANDA = 25;
/** Pasos en un mensaje: si se han juntado más (la página, atascada), los últimos. */
const MAX_TANDA = 64;
/** Entre destellos del mismo mando mientras otro lo gira (ms). */
const MS_DESTELLO = 400;
/** Entre avisos de que algo ha cambiado desde fuera (ms). */
const MS_AVISO = 250;

const COLORES = new Set(['WHITE', 'GREY', 'GREEN', 'RED', 'BLUE', 'YELLOW', 'CYAN', 'PURPLE']);
/** Dónde guardan los patches cada matriz. */
const MATRICES = { audio: 'matrixAudio', control: 'matrixControl' };

/** Parte la clave de un pin; null si no lo es. */
export function leerPin(clave) {
  const m = /^(audio|control)\/(\d{1,2})\/(\d{1,2})$/.exec(clave);
  return m ? { matriz: m[1], r: Number(m[2]), c: Number(m[3]) } : null;
}

/** Pone un pin en un patch (los del historial de deshacer). */
export function ponerPinEnEstado(estado, { matriz: nombre, r, c }, valor) {
  const matriz = estado.modules?.[MATRICES[nombre]];
  if (!matriz) return;
  matriz.connections = matriz.connections.filter(p => p[0] !== r || p[1] !== c);
  if (valor !== null) matriz.connections.push([r, c, valor]);
  matriz.connections.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
}

export class EnlaceSynthi {
  /** @param {object} app @param {{ historial?: object, pulsados?: object }} [opciones] - el de deshacer, y las teclas */
  constructor(app, { historial = undoRedoManager, pulsados = losDeAqui } = {}) {
    this._app = app;
    this._historial = historial;
    this._pulsados = pulsados;
    this._sesion = null;
    this._mandos = mandosDe(app);
    /** Pasos dados y sin mandar, y cuándo salió la última tanda */
    this._pasos = [];
    this._tandaDe = -Infinity;
    /** Aparatos de los que ha llegado algún gesto */
    this._manos = new Set();
    this._visto = this.leer();
    /** Claves cuyo mando está cogido: se ponen al soltarlo */
    this._aplazadas = new Set();
    this._destellos = new Map();
    this._filas = new Map();
  }

  _matriz(nombre) {
    return nombre === 'audio' ? this._app.largeMatrixAudio : this._app.largeMatrixControl;
  }

  /** Cómo está la interfaz ahora: clave → valor. Solo salen los pines puestos. */
  leer() {
    const estado = new Map();
    for (const [clave, mando] of this._mandos) {
      const valor = mando.leer();
      if (mando.vale(valor)) estado.set(clave, valor);
    }
    for (const nombre of Object.keys(MATRICES)) {
      for (const [r, c, color] of this._matriz(nombre)?.pinesPuestos() ?? []) estado.set(`${nombre}/${r}/${c}`, color);
    }
    return estado;
  }

  /** @param {import('./sesion.js').SesionSala} sesion */
  iniciar(sesion) {
    this._sesion = sesion;
    this._visto = this.leer();
    this._reloj = setInterval(() => this.muestrear(), MS_MUESTRA);
    for (const [clave, valor] of this._pulsados.deAqui()) sesion.gesto(clave, 'pulsar', valor);
    this._dejarDeOir = this._pulsados.alGesto((clave, accion, valor) => {
      // Antes, lo que se haya movido: el botón cuenta con ello
      this.muestrear();
      this._sesion.gesto(clave, accion, valor);
    });
    const sec = this._app._sequencerModule;
    if (sec) sec.onMarcha = (marcha) => this._contarPaso(marcha);
    this.maestro(sesion.maestro().soy);
  }

  detener() {
    clearInterval(this._reloj);
    clearTimeout(this._aviso);
    this._aviso = null;
    this._sesion = null;
    this._aplazadas.clear();
    this._dejarDeOir?.();
    this._olvidarPasos();
    const sec = this._app._sequencerModule;
    if (sec) sec.onMarcha = null;
    sec?.setPapel('solo');
    for (const quien of this._manos) this._pulsados.soltarTodo(quien);
    this._manos.clear();
  }

  /** El máster es otro. @param {boolean} soy - si lo es este aparato */
  maestro(soy) {
    this._olvidarPasos();
    this._app._sequencerModule?.setPapel(soy ? 'maestro' : 'seguidor');
  }

  /** Por dónde va el secuenciador del máster. */
  marcha(datos) { this._app._sequencerModule?.seguir(datos); }

  /** El de aquí ha dado un paso, o ha cambiado de marcha. */
  _contarPaso(marcha) {
    if (this._marcha?.paso !== marcha.paso || !this._pasos.length) this._pasos.push(marcha.paso);
    this._marcha = marcha;
    const falta = this._tandaDe + MS_TANDA - performance.now();
    if (falta <= 0) this._mandarPasos();
    else this._tanda ??= setTimeout(() => this._mandarPasos(), falta);
  }

  _mandarPasos() {
    const ahora = performance.now();
    const pasos = this._pasos.slice(-MAX_TANDA);
    const { paso, ...queda } = this._marcha;
    // Uno solo se da al llegar; varios, al ritmo al que se han dado
    const ms = pasos.length > 1 ? Math.min(Math.round(ahora - this._tandaDe), MS_TANDA * 4) : 0;
    this._olvidarPasos();
    this._tandaDe = ahora;
    // Lo grabado en esos pasos, antes que ellos
    if (this._app._sequencerModule.graba) this.muestrear();
    this._sesion.marchar({ pasos, ms, ...queda }, { pasos: [paso], ms: 0, ...queda });
  }

  _olvidarPasos() {
    clearTimeout(this._tanda);
    this._tanda = null;
    this._pasos = [];
  }

  /** Otro aparato pulsa, suelta o toca algo. */
  gesto(aparato, clave, accion, valor) {
    if (!this._sesion) return;
    const quien = `sala:${aparato}`;
    if (accion === 'soltar') return this._pulsados.soltar(clave, quien);
    if (!pulsacionValida(clave, valor)) return;
    this._manos.add(quien);
    if (accion === 'toque') this._pulsados.toque(clave, quien);
    else this._pulsados.pulsar(clave, valor, quien);
  }

  /** Envía lo que ha cambiado aquí, y pone lo que esperaba a que se soltara un mando. */
  muestrear() {
    if (!this._sesion) return;
    const ahora = this.leer();
    const cambios = [];
    for (const [k, v] of ahora) if (this._visto.get(k) !== v) cambios.push([k, v]);
    for (const k of this._visto.keys()) if (!ahora.has(k) && !this._mandos.has(k)) cambios.push([k, null]);
    this._visto = ahora;
    if (cambios.length) this._sesion.escribir(cambios);
    if (this._aplazadas.size) this.aplicar([...this._aplazadas]);
  }

  /** Pone en la interfaz el valor que tienen ahora estas claves en el documento. */
  aplicar(claves) {
    if (!this._sesion) return;
    let cambio = false;
    for (const clave of claves) {
      const mando = this._mandos.get(clave);
      const pin = mando ? null : leerPin(clave);
      if (!mando && !pin) continue;
      const valor = this._sesion.doc.valor(clave);
      this._aplazadas.delete(clave);
      try {
        cambio = (pin ? this._ponerPin(clave, pin, valor ?? null) : this._ponerMando(clave, mando, valor)) || cambio;
      } catch (e) {
        log.error(`No se pudo aplicar ${clave}:`, e);
      }
    }
    if (cambio) this._avisar();
  }

  /** El documento entero es otro: lo que no esté en él, se quita. */
  sustituir() {
    const claves = new Set(this._sesion.doc.claves());
    for (const k of this.leer().keys()) if (!this._mandos.has(k)) claves.add(k);
    this.aplicar(claves);
    // El historial era de otro Synthi, como al cargar un patch
    this._historial.clear();
  }

  _ponerMando(clave, mando, valor) {
    if (!mando.vale(valor)) return false;
    if (mando.cogido()) {
      this._aplazadas.add(clave);
      return false;
    }
    // Ya está así: ni se toca el audio ni destella
    if (mando.leer() !== valor) mando.poner(valor);
    const cambio = this._apuntar(clave, mando.leer(), mando.ruta);
    if (cambio) this._destellar(clave, mando.el());
    return cambio;
  }

  _ponerPin(clave, k, valor) {
    if (valor !== null && !COLORES.has(valor)) return false;
    const matriz = this._matriz(k.matriz);
    if (!matriz || k.r >= matriz.rows || k.c >= matriz.cols) return false;
    const queda = matriz.ponerPin(k.r, k.c, valor, { ejecutar: (fn) => this._enFila(clave, matriz, k, fn) });
    return this._apuntar(clave, queda, k);
  }

  /**
   * Conectar un pin es asíncrono (puede esperar al worklet o al micrófono). Los
   * cambios del mismo pin van en fila: si se quitara antes de que acabe de
   * conectarse, la conexión quedaría sonando sin pin.
   */
  _enFila(clave, matriz, k, fn) {
    const engine = this._app.engine;
    const antes = this._filas.get(clave)
      ?? Promise.resolve(engine?.dspEnabled ? engine.ensureWorkletReady?.() : null);
    const turno = antes.catch(() => {}).then(fn).then(() => {
      // Pudo quitarlo alguien de aquí mientras se conectaba
      if (this._filas.get(clave) !== turno) return undefined;
      this._filas.delete(clave);
      const btn = matriz.getPinElement(k.r, k.c);
      return btn?.classList.contains('active') ? undefined : matriz.onToggle?.(k.r, k.c, false, btn);
    }).catch(e => log.error(`No se pudo conectar ${clave}:`, e));
    this._filas.set(clave, turno);
    return turno;
  }

  /**
   * Da por visto cómo ha quedado una clave.
   * @param {Array|object|null} sitio - en el patch: la ruta de un mando, o un pin; null si no se guarda
   * @returns {boolean} si ha cambiado
   */
  _apuntar(clave, queda, sitio) {
    const antes = this._visto.get(clave) ?? null;
    if (queda === null) this._visto.delete(clave);
    else this._visto.set(clave, queda);
    if (antes === queda) return false;
    if (!sitio) return true;
    this._historial.registrarAjeno(clave, (estado) => {
      if (Array.isArray(sitio)) ponerEnRuta(estado, sitio, queda);
      else ponerPinEnEstado(estado, sitio, queda);
    });
    return true;
  }

  _destellar(clave, el) {
    if (!el) return;
    const ahora = performance.now();
    if (ahora - (this._destellos.get(clave) ?? -Infinity) < MS_DESTELLO) return;
    this._destellos.set(clave, ahora);
    flashGlow(el);
  }

  _avisar() {
    sessionManager.markDirty();
    this._aviso ??= setTimeout(() => {
      this._aviso = null;
      document.dispatchEvent(new CustomEvent('sala:cambioAjeno'));
    }, MS_AVISO);
  }
}
