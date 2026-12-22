/**
 * Sincronización OSC de los envíos y retornos para equipo externo (panel 2)
 *
 * Direcciones (las mismas que usa el quark de SuperCollider):
 *   /send/{1-4}/level    — LEVEL de cada envío, 0-10
 *   /return/{1-4}/level  — LEVEL de cada retorno, 0-10
 *
 * Como en el resto de módulos, los mandos son la fuente de verdad: lo que
 * llega por OSC se le pone al mando, y su onChange mueve el módulo.
 */

import { oscBridge } from './oscBridge.js';
import { escucharMando } from './oscEntrada.js';

const INSTANCE_COUNT = 4;

/** Tipo de módulo → prefijo OSC y registro de UIs en la app */
const KINDS = {
  send: { prefix: 'send', uis: '_treatmentSendUIs', modules: '_treatmentSendModules', uiId: i => `extTreatmentSend${i}` },
  return: { prefix: 'return', uis: '_treatmentReturnUIs', modules: '_treatmentReturnModules', uiId: i => `extTreatmentReturn${i}` }
};

class TreatmentOSCSync {
  constructor() {
    this._unsubscribers = new Map();
    this._app = null;
    this._ignoreOSCUpdates = false;
    this._lastSentValues = new Map();
  }

  init(app) {
    this._app = app;
    this._setupListeners();
    console.log('[TreatmentOSCSync] Inicializado');
  }

  /**
   * @param {'send'|'return'} kind
   * @param {number} index - 1 a 4
   * @param {number} dialValue - 0 a 10
   */
  sendChange(kind, index, dialValue) {
    if (!oscBridge.connected) return;
    const k = KINDS[kind];
    if (!k) return;
    const address = `${k.prefix}/${index}/level`;
    const lastValue = this._lastSentValues.get(address);
    if (lastValue !== undefined && Math.abs(lastValue - dialValue) < 0.0001) {
      return;
    }
    this._lastSentValues.set(address, dialValue);
    oscBridge.send(address, dialValue);
  }

  _setupListeners() {
    this._unsubscribers.forEach(unsub => unsub());
    this._unsubscribers.clear();
    for (const kind of Object.keys(KINDS)) {
      for (let i = 1; i <= INSTANCE_COUNT; i++) {
        const unsub = escucharMando(this, `${KINDS[kind].prefix}/${i}/level`, (value) => {
          this._handleIncoming(kind, i, value);
        });
        this._unsubscribers.set(`${kind}-${i}`, unsub);
      }
    }
  }

  _handleIncoming(kind, index, oscValue) {
    if (this._ignoreOSCUpdates || !this._app) return;
    const value = Number(oscValue);
    if (!Number.isFinite(value)) return;
    const k = KINDS[kind];
    this._ignoreOSCUpdates = true;
    try {
      const knob = this._app[k.uis]?.[`${k.uiId(index)}-module`]?.knobs?.level;
      if (knob) {
        knob.setValue(value);
      } else {
        this._app[k.modules]?.[index - 1]?.setLevel?.(value);
      }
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
    this._lastSentValues.clear();
    this._app = null;
  }
}

const treatmentOSCSync = new TreatmentOSCSync();

export { treatmentOSCSync, TreatmentOSCSync, INSTANCE_COUNT };
export default treatmentOSCSync;
