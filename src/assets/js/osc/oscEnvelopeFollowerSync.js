/**
 * OSC Envelope Follower Sync — Sincronización de los dos envelope followers del panel 4 via OSC
 *
 * 2 instancias, indexadas desde 1. Mismo patrón que oscRingModSync.js.
 *
 * Direcciones OSC (definidas en OSC.md):
 *   /follower/{1-2}/range   — 0 a 10 (mando «Range»: 0 invierte, 5 anula, 10 salida plena)
 *
 * El mando del panel 4 es la fuente de verdad: lo que llega por OSC se le
 * pone al mando, y su onChange mueve el módulo de audio.
 *
 * @module osc/oscEnvelopeFollowerSync
 * @see /OSC.md — Documentación del protocolo
 */

import { oscBridge } from './oscBridge.js';
import { escucharMando } from './oscEntrada.js';

const INSTANCE_COUNT = 2;

/**
 * Parámetros: clave interna → dirección OSC
 * @type {Object<string, string>}
 */
const MODULE_PARAMETERS = {
  level: 'range'
};

class EnvelopeFollowerOSCSync {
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
    console.log('[EnvelopeFollowerOSCSync] Inicializado');
  }

  /**
   * Envía un cambio de mando por OSC.
   * @param {number} index - 1 a 2
   * @param {string} param - 'level'
   * @param {number} dialValue - 0 a 10
   */
  sendChange(index, param, dialValue) {
    if (!oscBridge.connected) return;
    const addr = MODULE_PARAMETERS[param];
    if (!addr) return;
    const address = `follower/${index}/${addr}`;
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
        const unsub = escucharMando(this, `follower/${i}/${addr}`, (value) => {
          this._handleIncoming(i, param, value);
        });
        this._unsubscribers.set(`${i}-${param}`, unsub);
      }
    }
  }

  /**
   * @param {number} index - 1 a 2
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
      const ui = this._app._envelopeFollowerUIs?.[`envelopeFollower${index}-module`];
      const knob = ui?.knobs?.[param];
      if (knob) {
        knob.setValue(value);
      } else {
        this._app._envelopeFollowerModules?.[index - 1]?.setLevel?.(value);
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

const envelopeFollowerOSCSync = new EnvelopeFollowerOSCSync();

export { envelopeFollowerOSCSync, EnvelopeFollowerOSCSync, MODULE_PARAMETERS, INSTANCE_COUNT };
export default envelopeFollowerOSCSync;
