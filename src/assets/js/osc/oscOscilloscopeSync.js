/**
 * Sincronización OSC del osciloscopio (panel 2)
 *
 * Una dirección por mando, /oscilloscope/<mando>, con los nombres y recorridos
 * de configs/modules/oscilloscope.config.js (documentadas en OSC.md).
 *
 * Como en el resto de módulos, los mandos son la fuente de verdad: lo que
 * llega por OSC se le pone al mando, y su onChange mueve el módulo.
 */

import { oscBridge } from './oscBridge.js';
import { normalizeControl, oscilloscopeControls } from '../modules/oscilloscopeModel.js';

/** Mando → dirección OSC */
export const PARAM_TO_ADDRESS = Object.fromEntries(
  Object.keys(oscilloscopeControls).map((key) => [key, `oscilloscope/${key}`])
);

class OscilloscopeOSCSync {
  constructor() {
    this._unsubscribers = new Map();
    this._app = null;
    this._ignoreOSCUpdates = false;
    this._lastSentValues = new Map();
  }

  init(app) {
    this._app = app;
    this._setupListeners();
    console.log('[OscilloscopeOSCSync] Inicializado');
  }

  /**
   * @param {string} param - mando
   * @param {number} value
   */
  sendChange(param, value) {
    if (!oscBridge.connected) return;
    const address = PARAM_TO_ADDRESS[param];
    const next = normalizeControl(param, value);
    if (!address || next === null || this._lastSentValues.get(address) === next) return;
    this._lastSentValues.set(address, next);
    oscBridge.send(address, next);
  }

  _setupListeners() {
    this._unsubscribers.forEach(unsub => unsub());
    this._unsubscribers.clear();
    for (const [param, address] of Object.entries(PARAM_TO_ADDRESS)) {
      this._unsubscribers.set(param, oscBridge.on(address, (value) => {
        this._handleIncoming(param, value);
      }));
    }
  }

  _handleIncoming(param, value) {
    const next = normalizeControl(param, value);
    if (this._ignoreOSCUpdates || !this._app || next === null) return;
    this._ignoreOSCUpdates = true;
    try {
      this._lastSentValues.set(PARAM_TO_ADDRESS[param], next);
      this._app._oscilloscopeUI?.controls[param]?.setValue(next);
    } finally {
      // Solo lo que dispare este mismo cambio: otro mando puede llegar ya detrás
      this._ignoreOSCUpdates = false;
    }
  }

  shouldIgnoreOSC() {
    return this._ignoreOSCUpdates;
  }

  destroy() {
    this._unsubscribers.forEach(unsub => unsub());
    this._unsubscribers.clear();
    this._app = null;
  }
}

const oscilloscopeOSCSync = new OscilloscopeOSCSync();

export { oscilloscopeOSCSync, OscilloscopeOSCSync };
export default oscilloscopeOSCSync;
