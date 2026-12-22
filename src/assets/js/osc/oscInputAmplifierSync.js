/**
 * OSC Input Amplifier Sync - Sincronización de amplificadores de entrada via OSC
 * 
 * Gestiona el envío y recepción de mensajes OSC para los 8 canales
 * de entrada del Panel 2. El mando y OSC usan la misma escala (0-10).
 * 
 * @module osc/oscInputAmplifierSync
 * @see /OSC.md - Documentación del protocolo
 */

import { oscBridge } from './oscBridge.js';
import { escucharMando } from './oscEntrada.js';

/**
 * Clase que gestiona la sincronización OSC de amplificadores de entrada
 */
class InputAmplifierOSCSync {
  constructor() {
    /** @type {Map<string, Function>} Funciones para cancelar suscripciones */
    this._unsubscribers = new Map();
    
    /** @type {Object|null} Referencia a la instancia de app */
    this._app = null;
    
    /** @type {boolean} Flag para evitar loops de retroalimentación */
    this._ignoreOSCUpdates = false;
    
    /** @type {Map<string, number>} Cache de últimos valores enviados para deduplicación */
    this._lastSentValues = new Map();
  }

  /**
   * Inicializa la sincronización OSC para amplificadores de entrada
   * 
   * @param {Object} app - Instancia de SGMEApp
   */
  init(app) {
    this._app = app;
    this._setupListeners();
    console.log('[InputAmplifierOSCSync] Inicializado para 8 canales');
  }

  /**
   * Envía un cambio de nivel via OSC
   * 
   * @param {number} channel - Canal (0-based)
   * @param {number} dialValue - Posición del mando (0-10)
   */
  sendLevelChange(channel, dialValue) {
    if (!oscBridge.connected) return;
    
    const address = `in/${channel + 1}/level`;
    
    // Deduplicación
    const lastValue = this._lastSentValues.get(address);
    if (lastValue !== undefined && Math.abs(lastValue - dialValue) < 0.0001) {
      return;
    }
    this._lastSentValues.set(address, dialValue);
    
    oscBridge.send(address, dialValue);
  }

  /**
   * Configura los listeners para recibir mensajes OSC
   * @private
   */
  _setupListeners() {
    this._unsubscribers.forEach(unsub => unsub());
    this._unsubscribers.clear();

    for (let ch = 1; ch <= 8; ch++) {
      const address = `in/${ch}/level`;
      const unsub = escucharMando(this, address, (value) => {
        this._handleIncomingLevel(ch - 1, value);
      });
      this._unsubscribers.set(`in-${ch}-level`, unsub);
    }
  }

  /**
   * Procesa un mensaje OSC entrante de nivel
   * 
   * @param {number} channel - Canal (0-based)
   * @param {number} oscValue - Valor en escala OSC (0-10)
   * @private
   */
  _handleIncomingLevel(channel, oscValue) {
    if (this._ignoreOSCUpdates || !this._app) return;

    const value = Number(oscValue);
    if (!Number.isFinite(value)) return;

    this._ignoreOSCUpdates = true;

    try {
      // Actualizar módulo de audio
      if (this._app.inputAmplifiers) {
        this._app.inputAmplifiers.setLevel(channel, value);
      }
      
      // Actualizar UI
      const inputAmpUI = this._app._inputAmplifierUIs?.['input-amplifiers'];
      if (inputAmpUI && inputAmpUI.knobs?.[channel]) {
        inputAmpUI.knobs[channel].setValue(value);
      }
    } finally {
      this._ignoreOSCUpdates = false;
    }
  }

  /**
   * Verifica si debe ignorar actualizaciones OSC
   * @returns {boolean}
   */
  shouldIgnoreOSC() {
    return this._ignoreOSCUpdates;
  }

  /**
   * Desconecta todos los listeners
   */
  destroy() {
    this._unsubscribers.forEach(unsub => unsub());
    this._unsubscribers.clear();
    this._app = null;
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Singleton y exportación
// ─────────────────────────────────────────────────────────────────────────────

/** @type {InputAmplifierOSCSync} Instancia singleton */
const inputAmplifierOSCSync = new InputAmplifierOSCSync();

export { inputAmplifierOSCSync, InputAmplifierOSCSync };
export default inputAmplifierOSCSync;
