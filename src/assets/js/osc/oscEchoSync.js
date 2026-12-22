/**
 * OSC Echo Sync — Sincronización del Echo A.D.L. via OSC
 *
 * Envío y recepción de mensajes OSC para el eco del Panel 1. Módulo único
 * (sin índice). Mismo patrón que oscReverbSync.js.
 *
 * Direcciones OSC (definidas en OSC.md):
 *   /echo/delay     — 0 a 10 (reloj del BBD; 10 = retardo máximo)
 *   /echo/mix       — 0 a 10 (cuánto eco se suma a la directa)
 *   /echo/feedback  — 0 a 10 (realimentación; autooscila cerca del tope)
 *   /echo/level     — 0 a 10 (nivel de salida, curva LOG base 100)
 *
 * @module osc/oscEchoSync
 * @see /OSC.md — Documentación del protocolo
 */

import { oscBridge } from './oscBridge.js';
import { escucharMando } from './oscEntrada.js';

/**
 * Mapeo de claves de parámetro a direcciones OSC
 * @type {Object<string, string>}
 */
const PARAM_TO_ADDRESS = {
  delay: 'echo/delay',
  mix: 'echo/mix',
  feedback: 'echo/feedback',
  level: 'echo/level'
};

/**
 * Mapeo de parámetros a métodos del módulo de audio
 * @type {Object<string, string>}
 */
const PARAM_TO_AUDIO_METHOD = {
  delay: 'setDelay',
  mix: 'setMix',
  feedback: 'setFeedback',
  level: 'setLevel'
};

/**
 * Clase que gestiona la sincronización OSC del módulo Echo A.D.L.
 */
class EchoOSCSync {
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
   * Inicializa la sincronización OSC para el eco.
   * @param {Object} app - Instancia de SGMEApp
   */
  init(app) {
    this._app = app;
    this._setupListeners();
    console.log('[EchoOSCSync] Inicializado');
  }

  /**
   * Envía un cambio de parámetro via OSC.
   *
   * @param {string} param - Clave del parámetro ('delay', 'mix', 'feedback', 'level')
   * @param {number} dialValue - Valor del dial (0-10)
   */
  sendChange(param, dialValue) {
    if (!oscBridge.connected) return;

    const address = PARAM_TO_ADDRESS[param];
    if (!address) return;

    // Deduplicación: no enviar si el valor no cambió
    const lastValue = this._lastSentValues.get(address);
    if (lastValue !== undefined && Math.abs(lastValue - dialValue) < 0.0001) {
      return;
    }
    this._lastSentValues.set(address, dialValue);

    oscBridge.send(address, dialValue);
  }

  /**
   * Configura los listeners para recibir mensajes OSC.
   * @private
   */
  _setupListeners() {
    // Limpiar suscripciones anteriores
    this._unsubscribers.forEach(unsub => unsub());
    this._unsubscribers.clear();

    for (const [param, address] of Object.entries(PARAM_TO_ADDRESS)) {
      const unsub = escucharMando(this, address, (value) => {
        this._handleIncoming(param, value);
      });
      this._unsubscribers.set(param, unsub);
    }
  }

  /**
   * Procesa un mensaje OSC entrante.
   *
   * @param {string} param - Clave del parámetro
   * @param {number} oscValue - Valor recibido via OSC (0-10)
   * @private
   */
  _handleIncoming(param, oscValue) {
    if (this._ignoreOSCUpdates || !this._app) return;

    this._ignoreOSCUpdates = true;

    try {
      // Obtener módulo de audio
      const audioModule = this._app._panel1EchoModule;

      // Obtener UI
      const echoUI = this._app._panel1EchoUI;

      // Aplicar al módulo de audio
      const audioMethod = PARAM_TO_AUDIO_METHOD[param];
      if (audioModule && audioMethod && typeof audioModule[audioMethod] === 'function') {
        audioModule[audioMethod](oscValue);
      }

      // Actualizar knob en la UI
      if (echoUI?.knobs?.[param]) {
        echoUI.knobs[param].setValue(oscValue);
      }
    } finally {
      this._ignoreOSCUpdates = false;
    }
  }

  /**
   * Verifica si debe ignorar actualizaciones OSC (anti-feedback).
   * @returns {boolean}
   */
  shouldIgnoreOSC() {
    return this._ignoreOSCUpdates;
  }

  /**
   * Desconecta todos los listeners.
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

/** @type {EchoOSCSync} Instancia singleton */
const echoOSCSync = new EchoOSCSync();

export { echoOSCSync, EchoOSCSync, PARAM_TO_ADDRESS };
export default echoOSCSync;
