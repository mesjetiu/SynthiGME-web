/**
 * OSC Slew Limiter Sync — Sincronización de los tres slew limiters del panel 4 via OSC
 *
 * 3 instancias, indexadas desde 1. Mismo patrón que oscRingModSync.js.
 *
 * Direcciones OSC (definidas en OSC.md):
 *   /slew/{1-3}/rate   — 0 a 10 (Slew Rate: 0 = lo más rápido, ~9,5 o más = salida congelada)
 *
 * El mando del panel 4 es la fuente de verdad: lo que llega por OSC se le
 * pone al mando, y su onChange mueve el módulo de audio.
 *
 * @module osc/oscSlewLimiterSync
 * @see /OSC.md — Documentación del protocolo
 */

import { oscBridge } from './oscBridge.js';
import { escucharMando } from './oscEntrada.js';

const INSTANCE_COUNT = 3;

/**
 * Parámetros: clave interna → dirección OSC
 * @type {Object<string, string>}
 */
const MODULE_PARAMETERS = {
  rate: 'rate'
};

class SlewLimiterOSCSync {
  constructor() {
    /** @type {Map<string, Function>} */
    this._unsubscribers = new Map();
    /** @type {Object|null} */
    this._app = null;
    /** @type {boolean} Evita bucles de retroalimentación */
    this._ignoreOSCUpdates = false;
    /** @type {Map<string, number>} Últimos valores enviados (deduplicación) */
    this._lastSentValues = new Map();
  }

  /** @param {Object} app - Instancia de la app */
  init(app) {
    this._app = app;
    this._setupListeners();
    console.log('[SlewLimiterOSCSync] Inicializado');
  }

  /**
   * Envía un cambio de mando por OSC.
   * @param {number} index - 1 a 3
   * @param {string} param - 'rate'
   * @param {number} dialValue - 0 a 10
   */
  sendChange(index, param, dialValue) {
    if (!oscBridge.connected) return;
    const addr = MODULE_PARAMETERS[param];
    if (!addr) return;
    const address = `slew/${index}/${addr}`;
    const lastValue = this._lastSentValues.get(address);
    if (lastValue !== undefined && Math.abs(lastValue - dialValue) < 0.0001) {
      return;
    }
    this._lastSentValues.set(address, dialValue);
    oscBridge.send(address, dialValue);
  }

  /** @private */
  _setupListeners() {
    this._unsubscribers.forEach(unsub => unsub());
    this._unsubscribers.clear();
    for (let i = 1; i <= INSTANCE_COUNT; i++) {
      for (const [param, addr] of Object.entries(MODULE_PARAMETERS)) {
        const unsub = escucharMando(this, `slew/${i}/${addr}`, (value) => {
          this._handleIncoming(i, param, value);
        });
        this._unsubscribers.set(`${i}-${param}`, unsub);
      }
    }
  }

  /**
   * @param {number} index - 1 a 3
   * @param {string} param
   * @param {number} oscValue - 0 a 10
   * @private
   */
  _handleIncoming(index, param, oscValue) {
    if (this._ignoreOSCUpdates || !this._app) return;
    const value = Number(oscValue);
    if (!Number.isFinite(value)) return;
    this._ignoreOSCUpdates = true;
    try {
      const ui = this._app._slewLimiterUIs?.[`slewLimiter${index}-module`];
      const knob = ui?.knobs?.[param];
      if (knob) {
        knob.setValue(value);
      } else {
        this._app._slewLimiterModules?.[index - 1]?.setRate?.(value);
      }
    } finally {
      this._ignoreOSCUpdates = false;
    }
  }

  /** @returns {boolean} */
  shouldIgnoreOSC() {
    return this._ignoreOSCUpdates;
  }

  destroy() {
    this._unsubscribers.forEach(unsub => unsub());
    this._unsubscribers.clear();
    this._lastSentValues.clear();
    this._app = null;
  }
}

const slewLimiterOSCSync = new SlewLimiterOSCSync();

export { slewLimiterOSCSync, SlewLimiterOSCSync, MODULE_PARAMETERS, INSTANCE_COUNT };
export default slewLimiterOSCSync;
