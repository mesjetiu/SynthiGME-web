/**
 * OSC Invertor/Buffer Sync — Sincronización del Invertor/Buffer del panel 4 via OSC
 *
 * Módulo único. Mismo patrón que oscSlewLimiterSync.js: el mando del panel es la
 * fuente de verdad; lo que llega por OSC se le pone al mando, y su onChange mueve
 * el módulo de audio.
 *
 * Direcciones OSC (definidas en OSC.md):
 *   /invertor/gain    — −5 a 5 (−5, del revés; 0, nada; 5, igual que entra)
 *   /invertor/offset  — −5 a 5 (de −12 a +12 V, sumados a la entrada)
 *
 * @module osc/oscInvertorBufferSync
 * @see /OSC.md — Documentación del protocolo
 */

import { oscBridge } from './oscBridge.js';
import { escucharMando } from './oscEntrada.js';

/** Parámetros: clave interna → dirección OSC */
const PARAM_TO_ADDRESS = {
  gain: 'invertor/gain',
  offset: 'invertor/offset'
};

class InvertorBufferOSCSync {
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
    this._unsubscribers.forEach(unsub => unsub());
    this._unsubscribers.clear();
    for (const [param, address] of Object.entries(PARAM_TO_ADDRESS)) {
      this._unsubscribers.set(param, escucharMando(this, address, (value) => this._handleIncoming(param, value)));
    }
    console.log('[InvertorBufferOSCSync] Inicializado');
  }

  /**
   * Envía un cambio de mando por OSC.
   * @param {string} param - 'gain' u 'offset'
   * @param {number} dialValue - −5 a 5
   */
  sendChange(param, dialValue) {
    const address = PARAM_TO_ADDRESS[param];
    if (!oscBridge.connected || !address) return;
    const lastValue = this._lastSentValues.get(address);
    if (lastValue !== undefined && Math.abs(lastValue - dialValue) < 0.0001) return;
    this._lastSentValues.set(address, dialValue);
    oscBridge.send(address, dialValue);
  }

  /** @private */
  _handleIncoming(param, oscValue) {
    if (this._ignoreOSCUpdates || !this._app) return;
    const value = Number(oscValue);
    if (!Number.isFinite(value)) return;
    this._ignoreOSCUpdates = true;
    try {
      this._app._invertorBufferUI?.knobs?.[param]?.setValue(value);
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

const invertorBufferOSCSync = new InvertorBufferOSCSync();

export { invertorBufferOSCSync, InvertorBufferOSCSync, PARAM_TO_ADDRESS };
export default invertorBufferOSCSync;
