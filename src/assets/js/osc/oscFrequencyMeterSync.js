/**
 * Sincronización OSC del frecuencímetro (panel 2)
 *
 * Direcciones (módulo único, sin índice; documentadas en OSC.md):
 *   /freqMeter/function — 0 a 5: Frequency, Period, Frequency ratio,
 *                         Time interval, Unit counter, Osc frequency
 *   /freqMeter/range    — 0 a 3: 0,01 s/1 ciclo, 0,1 s/10, 1 s/100, 10 s/1000
 *
 * Como en el resto de módulos, los mandos son la fuente de verdad: lo que
 * llega por OSC se le pone al mando, y su onChange mueve el módulo.
 */

import { oscBridge } from './oscBridge.js';
import { escucharMando } from './oscEntrada.js';
import { MODULE_PARAMETERS } from './oscAddressMap.js';

/** Mando → dirección OSC */
export const PARAM_TO_ADDRESS = {
  function: 'freqMeter/function',
  range: 'freqMeter/range'
};

class FrequencyMeterOSCSync {
  constructor() {
    this._unsubscribers = new Map();
    this._app = null;
    this._ignoreOSCUpdates = false;
    this._lastSentValues = new Map();
  }

  init(app) {
    this._app = app;
    this._setupListeners();
    console.log('[FrequencyMeterOSCSync] Inicializado');
  }

  /**
   * @param {'function'|'range'} param
   * @param {number} value - posición del selector
   */
  sendChange(param, value) {
    if (!oscBridge.connected) return;
    const address = PARAM_TO_ADDRESS[param];
    if (!address) return;
    const step = Math.round(value);
    if (this._lastSentValues.get(address) === step) return;
    this._lastSentValues.set(address, step);
    oscBridge.send(address, step);
  }

  _setupListeners() {
    this._unsubscribers.forEach(unsub => unsub());
    this._unsubscribers.clear();
    for (const [param, address] of Object.entries(PARAM_TO_ADDRESS)) {
      this._unsubscribers.set(param, escucharMando(this, address, (value) => {
        this._handleIncoming(param, value);
      }, MODULE_PARAMETERS.freqMeter.parameters[param]));
    }
  }

  _handleIncoming(param, value) {
    if (this._ignoreOSCUpdates || !this._app) return;
    this._ignoreOSCUpdates = true;
    try {
      const address = PARAM_TO_ADDRESS[param];
      const step = Math.round(Number(value));
      if (!Number.isFinite(step)) return;
      this._lastSentValues.set(address, step);
      this._app._frequencyMeterUI?.knobs?.[param]?.setValue(step);
    } finally {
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

const frequencyMeterOSCSync = new FrequencyMeterOSCSync();

export { frequencyMeterOSCSync, FrequencyMeterOSCSync };
export default frequencyMeterOSCSync;
