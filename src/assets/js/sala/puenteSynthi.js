/**
 * Leer y mover el Synthi por claves: los mandos (mandos.js) y los pines.
 *
 *   audio/<fila>/<columna>   color del pin, o null si no hay
 *   control/<fila>/<columna>
 *
 * Lo usan quien trae cambios que no ha hecho la mano de aquí: la sala
 * (enlaceSynthi.js) y una sesión que se reproduce (sesion/reproductor.js).
 *
 * Lo que se pone no avisa como si lo hubiera tocado alguien, destella, y se
 * incorpora al historial sin ser un paso suyo. Si un dedo tiene cogido el mando,
 * espera a que lo suelte.
 *
 * @module sala/puenteSynthi
 */

import { createLogger } from '../utils/logger.js';
import { flashGlow } from '../ui/glowManager.js';
import { undoRedoManager } from '../state/undoRedoManager.js';
import { sessionManager } from '../state/sessionManager.js';
import { ponerPinEnEstado } from '../state/pinEnEstado.js';
import { mandosDe, ponerEnRuta } from './mandos.js';
import { dejarDeCalentar } from '../utils/calentar.js';
import { dejarDeEsperar } from '../utils/ponerseAlDia.js';

const log = createLogger('Puente');

/** Entre destellos del mismo mando mientras otro lo gira (ms). */
const MS_DESTELLO = 400;
/** Entre avisos de que algo ha cambiado desde fuera (ms). */
const MS_AVISO = 250;

const COLORES = new Set(['WHITE', 'GREY', 'GREEN', 'RED', 'BLUE', 'YELLOW', 'CYAN', 'PURPLE']);

/** Parte la clave de un pin; null si no lo es. */
export function leerPin(clave) {
  // Sin ceros delante: cada pin, una sola clave
  const m = /^(audio|control)\/(0|[1-9]\d?)\/(0|[1-9]\d?)$/.exec(clave);
  return m ? { matriz: m[1], r: Number(m[2]), c: Number(m[3]) } : null;
}

/** Quien lo use dice con `_valor(clave)` qué valor le toca ahora a cada clave. */
export class PuenteSynthi {
  /** @param {object} app @param {{ historial?: object }} [opciones] */
  constructor(app, { historial = undoRedoManager } = {}) {
    this._app = app;
    this._historial = historial;
    this._mandos = mandosDe(app);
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
    for (const nombre of ['audio', 'control']) {
      for (const [r, c, color] of this._matriz(nombre)?.pinesPuestos() ?? []) estado.set(`${nombre}/${r}/${c}`, color);
    }
    return estado;
  }

  /** El sitio de una clave en el patch (_apuntar). */
  _sitio(clave) { return this._mandos.has(clave) ? this._mandos.get(clave).ruta : leerPin(clave); }

  /** Pone en la interfaz el valor que tienen ahora estas claves en el documento. */
  aplicar(claves) {
    let cambio = false;
    for (const clave of claves) {
      const mando = this._mandos.get(clave);
      const pin = mando ? null : leerPin(clave);
      if (!mando && !pin) continue;
      const valor = this._valor(clave);
      this._aplazadas.delete(clave);
      try {
        cambio = (pin ? this._ponerPin(clave, pin, valor ?? null) : this._ponerMando(clave, mando, valor)) || cambio;
      } catch (e) {
        log.error(`No se pudo aplicar ${clave}:`, e);
      }
    }
    if (cambio) this._avisar();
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
    const queda = matriz.ponerPin(k.r, k.c, valor, { ajeno: true, ejecutar: (fn) => this._enFila(clave, matriz, k, fn) });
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
    dejarDeCalentar();
    dejarDeEsperar();
    sessionManager.markDirty();
    this._aviso ??= setTimeout(() => {
      this._aviso = null;
      document.dispatchEvent(new CustomEvent('sala:cambioAjeno'));
    }, MS_AVISO);
  }
}
