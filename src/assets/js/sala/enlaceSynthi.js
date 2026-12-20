/**
 * Ata el documento de la sala al Synthi de este aparato: qué claves hay, cómo
 * se leen de la interfaz y cómo se ponen en ella.
 *
 *   osc/<1-12>/<parámetro>   posición del mando, la misma que guardan los patches
 *   osc/<1-12>/range         'hi' | 'lo'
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
 * @module sala/enlaceSynthi
 * @see /SALA-DISTRIBUIDA.md
 */

import { createLogger } from '../utils/logger.js';
import { flashGlow } from '../ui/glowManager.js';
import { undoRedoManager } from '../state/undoRedoManager.js';
import { sessionManager } from '../state/sessionManager.js';

const log = createLogger('Sala');

/** Cada cuánto se mira la interfaz (ms). */
export const MS_MUESTRA = 33;
/** Entre destellos del mismo mando mientras otro lo gira (ms). */
const MS_DESTELLO = 400;
/** Entre avisos de que algo ha cambiado desde fuera (ms). */
const MS_AVISO = 250;

/** Mandos del oscilador, en el orden de SGME_Oscillator.knobs. */
export const PARAMETROS = ['pulseLevel', 'pulseWidth', 'sineLevel', 'sineSymmetry', 'triangleLevel', 'sawtoothLevel', 'frequency'];
const COLORES = new Set(['WHITE', 'GREY', 'GREEN', 'RED', 'BLUE', 'YELLOW', 'CYAN', 'PURPLE']);
/** Dónde guardan los patches cada matriz. */
const MATRICES = { audio: 'matrixAudio', control: 'matrixControl' };

const idOsc = (n) => `panel3-osc-${n}`;

/** Parte una clave; null si no es de las que este Synthi entiende. */
export function leerClave(clave) {
  let m = /^osc\/(1[0-2]|[1-9])\/([a-zA-Z]+)$/.exec(clave);
  if (m) {
    if (m[2] === 'range') return { tipo: 'rango', osc: Number(m[1]) };
    const mando = PARAMETROS.indexOf(m[2]);
    return mando < 0 ? null : { tipo: 'mando', osc: Number(m[1]), mando };
  }
  m = /^(audio|control)\/(\d{1,2})\/(\d{1,2})$/.exec(clave);
  return m ? { tipo: 'pin', matriz: m[1], r: Number(m[2]), c: Number(m[3]) } : null;
}

/** Pone una clave en un estado serializado (los del historial de deshacer). */
export function ponerEnEstado(estado, clave, valor) {
  const k = leerClave(clave);
  if (!k) return;
  if (k.tipo === 'pin') {
    const matriz = estado.modules?.[MATRICES[k.matriz]];
    if (!matriz) return;
    matriz.connections = matriz.connections.filter(p => p[0] !== k.r || p[1] !== k.c);
    if (valor !== null) matriz.connections.push([k.r, k.c, valor]);
    matriz.connections.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    return;
  }
  const osc = estado.modules?.oscillators?.[idOsc(k.osc)];
  if (!osc) return;
  if (k.tipo === 'rango') osc.rangeState = valor;
  else osc.knobs[k.mando] = valor;
}

export class EnlaceSynthi {
  /** @param {object} app @param {{ historial?: object }} [opciones] - el de deshacer */
  constructor(app, { historial = undoRedoManager } = {}) {
    this._app = app;
    this._historial = historial;
    this._sesion = null;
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
    for (let n = 1; n <= 12; n++) {
      const ui = this._app._oscillatorUIs?.[idOsc(n)];
      if (!ui) continue;
      PARAMETROS.forEach((p, i) => { if (ui.knobs[i]) estado.set(`osc/${n}/${p}`, ui.knobs[i].getValue()); });
      estado.set(`osc/${n}/range`, ui.rangeState);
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
  }

  detener() {
    clearInterval(this._reloj);
    clearTimeout(this._aviso);
    this._aviso = null;
    this._sesion = null;
    this._aplazadas.clear();
  }

  /** Envía lo que ha cambiado aquí, y pone lo que esperaba a que se soltara un mando. */
  muestrear() {
    if (!this._sesion) return;
    const ahora = this.leer();
    const cambios = [];
    for (const [k, v] of ahora) if (this._visto.get(k) !== v) cambios.push([k, v]);
    for (const k of this._visto.keys()) if (!ahora.has(k)) cambios.push([k, null]);
    this._visto = ahora;
    if (cambios.length) this._sesion.escribir(cambios);
    if (this._aplazadas.size) this.aplicar([...this._aplazadas]);
  }

  /** Pone en la interfaz el valor que tienen ahora estas claves en el documento. */
  aplicar(claves) {
    if (!this._sesion) return;
    let cambio = false;
    for (const clave of claves) {
      const k = leerClave(clave);
      if (!k) continue;
      const valor = this._sesion.doc.valor(clave);
      this._aplazadas.delete(clave);
      try {
        cambio = (k.tipo === 'pin' ? this._ponerPin(clave, k, valor ?? null) : this._ponerOsc(clave, k, valor)) || cambio;
      } catch (e) {
        log.error(`No se pudo aplicar ${clave}:`, e);
      }
    }
    if (cambio) this._avisar();
  }

  /** El documento entero es otro: lo que no esté en él, se quita. */
  sustituir() {
    const claves = new Set(this._sesion.doc.claves());
    for (const k of this.leer().keys()) if (leerClave(k).tipo === 'pin') claves.add(k);
    this.aplicar(claves);
    // El historial era de otro Synthi, como al cargar un patch
    this._historial.clear();
  }

  _ponerOsc(clave, k, valor) {
    const ui = this._app._oscillatorUIs?.[idOsc(k.osc)];
    if (!ui) return false;
    if (k.tipo === 'rango') {
      if (valor !== 'hi' && valor !== 'lo') return false;
      ui.ponerRango(valor);
      return this._apuntar(clave, ui.rangeState);
    }
    const mando = ui.knobs[k.mando];
    if (!mando || typeof valor !== 'number') return false;
    if (mando.dragging) {
      this._aplazadas.add(clave);
      return false;
    }
    mando.setValue(valor, { avisar: false });
    const cambio = this._apuntar(clave, mando.getValue());
    if (cambio) this._destellar(clave, mando.rootEl);
    return cambio;
  }

  _ponerPin(clave, k, valor) {
    if (valor !== null && !COLORES.has(valor)) return false;
    const matriz = this._matriz(k.matriz);
    if (!matriz || k.r >= matriz.rows || k.c >= matriz.cols) return false;
    const queda = matriz.ponerPin(k.r, k.c, valor, { ejecutar: (fn) => this._enFila(clave, matriz, k, fn) });
    return this._apuntar(clave, queda);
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

  /** Da por visto cómo ha quedado una clave. @returns {boolean} si ha cambiado */
  _apuntar(clave, queda) {
    const antes = this._visto.get(clave) ?? null;
    if (queda === null) this._visto.delete(clave);
    else this._visto.set(clave, queda);
    if (antes === queda) return false;
    this._historial.registrarAjeno(clave, (estado) => ponerEnEstado(estado, clave, queda));
    return true;
  }

  _destellar(clave, el) {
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
