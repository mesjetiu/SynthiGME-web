/**
 * OSC Bridge - Capa de abstracción para comunicación OSC
 *
 * Este módulo proporciona una API unificada para comunicación OSC
 * entre instancias de SynthiGME en red local. Abstrae las diferencias
 * entre Electron (UDP nativo) y navegador (futuro WebSocket).
 *
 * Características:
 * - Envío y recepción de mensajes OSC
 * - Mecanismo anti-loop para evitar reenvíos infinitos
 * - Configuración de prefijo OSC personalizable
 * - Callbacks para mensajes entrantes
 *
 * @module osc/oscBridge
 * @see /OSC.md - Documentación completa del protocolo
 */

import { horaPedida } from '../utils/aSuHora.js';
import { STORAGE_KEYS } from '../utils/constants.js';
import { undoRedoManager } from '../state/undoRedoManager.js';
import { desde } from '../core/origen.js';
import { dejarDeCalentar } from '../utils/calentar.js';
import { dejarDeEsperar } from '../utils/ponerseAlDia.js';

/**
 * Configuración por defecto del bridge OSC
 * @constant {Object}
 */
const DEFAULT_CONFIG = {
  /** Prefijo para direcciones OSC (sin barras, se añaden automáticamente) */
  prefix: 'SynthiGME',
  /** Habilitar envío de mensajes */
  sendEnabled: true,
  /** Habilitar recepción de mensajes */
  receiveEnabled: true,
  /** Log de mensajes en consola (debug) */
  verbose: false
};

/**
 * Clase singleton que gestiona la comunicación OSC
 */
class OSCBridge {
  constructor() {
    /** @type {Object} Configuración actual */
    this.config = { ...DEFAULT_CONFIG };
    
    /** @type {boolean} Estado de conexión */
    this.connected = false;
    
    /** @type {Function|null} Función para cancelar suscripción a mensajes */
    this._unsubscribe = null;
    
    /** @type {Map<string, Set<Function>>} Callbacks por dirección OSC */
    this._listeners = new Map();
  }

  /**
   * Verifica si estamos en Electron con soporte OSC
   * @returns {boolean}
   */
  isAvailable() {
    return typeof window !== 'undefined' && 
           window.oscAPI !== undefined;
  }

  /**
   * Inicia la conexión OSC
   * @param {Object} [config] - Configuración opcional
   * @returns {Promise<boolean>} true si se conectó correctamente
   */
  async start(config = {}) {
    if (!this.isAvailable()) {
      console.warn('[OSCBridge] OSC no disponible (solo funciona en Electron)');
      return false;
    }

    // Aplicar configuración: la de Ajustes y, si se pide otra, esa
    this.aplicarAjustes();
    this.config = { ...this.config, ...config };
    
    // Leer puerto de localStorage si no se especifica
    const guardado = Number(localStorage.getItem(STORAGE_KEYS.OSC_PORT));
    const port = config.port || (Number.isInteger(guardado) && guardado >= 1024 && guardado <= 65535 ? guardado : 57121);

    try {
      const result = await window.oscAPI.start(port ? { port } : undefined);
      
      if (result.success) {
        this.connected = true;
        this._setupMessageHandler();
        
        console.log('[OSCBridge] Conectado correctamente en puerto', result.status?.port || 57121);
        
        if (this.config.verbose) {
          console.log('[OSCBridge] Conectado:', result.status);
        }
        
        // Emitir evento de conexión
        this._emit('osc:connected', result.status);
        return true;
      } else {
        console.error('[OSCBridge] Error al iniciar:', result.error);
        return false;
      }
    } catch (err) {
      console.error('[OSCBridge] Excepción al iniciar:', err);
      return false;
    }
  }

  /**
   * Detiene la conexión OSC
   * @returns {Promise<boolean>}
   */
  async stop() {
    if (!this.isAvailable() || !this.connected) {
      return false;
    }

    try {
      // Cancelar suscripción a mensajes
      if (this._unsubscribe) {
        this._unsubscribe();
        this._unsubscribe = null;
      }

      const result = await window.oscAPI.stop();
      this.connected = false;
      
      if (this.config.verbose) {
        console.log('[OSCBridge] Desconectado');
      }
      
      // Emitir evento de desconexión
      this._emit('osc:disconnected');
      return result.success;
    } catch (err) {
      console.error('[OSCBridge] Error al detener:', err);
      return false;
    }
  }

  /**
   * Aplica el prefijo y el modo elegidos en Ajustes. También en marcha: lo que ya
   * estaba escuchando pasa al prefijo nuevo.
   */
  aplicarAjustes() {
    const modo = localStorage.getItem(STORAGE_KEYS.OSC_MODE);
    this.config.sendEnabled = modo !== 'slave';
    this.config.receiveEnabled = modo !== 'master';

    const antes = this.getFormattedPrefix();
    this.config.prefix = localStorage.getItem(STORAGE_KEYS.OSC_PREFIX) || DEFAULT_CONFIG.prefix;
    const ahora = this.getFormattedPrefix();
    if (ahora === antes) return;
    this._listeners = new Map([...this._listeners].map(([direccion, oyentes]) =>
      [direccion.startsWith(antes) ? ahora + direccion.slice(antes.length) : direccion, oyentes]));
  }

  /**
   * Obtiene el prefijo formateado con barras para construir direcciones OSC
   * El usuario configura 'SynthiGME' pero las direcciones usan '/SynthiGME/'
   * @returns {string}
   */
  getFormattedPrefix() {
    const raw = this.config.prefix || 'SynthiGME';
    // Asegurar formato /prefix/
    const clean = raw.replace(/^\/+|\/+$/g, ''); // Quitar barras existentes
    return `/${clean}/`;
  }

  /**
   * Obtiene el estado actual de la conexión
   * @returns {Promise<Object>}
   */
  async getStatus() {
    if (!this.isAvailable()) {
      return { available: false, running: false };
    }
    
    const status = await window.oscAPI.getStatus();
    return { available: true, ...status };
  }

  /**
   * Envía un mensaje OSC
   * 
   * @param {string} address - Dirección OSC relativa (sin prefijo) o absoluta
   * @param {number|Array} value - Valor o array de valores
   * @param {Object} [options] - Opciones adicionales
   * @param {boolean} [options.skipPrefix=false] - No añadir prefijo automáticamente
   * @returns {boolean} true si se envió correctamente
   * 
   * @example
   * // Enviar con prefijo automático -> /SynthiGME/osc/1/frequency
   * oscBridge.send('osc/1/frequency', 5.0);
   * 
   * // Enviar dirección absoluta
   * oscBridge.send('/SynthiGME/osc/1/frequency', 5.0, { skipPrefix: true });
   */
  send(address, value, options = {}) {
    // Lo que se entrega por adelantado sale fuera cuando toca, no ahora
    if (horaPedida() !== null) return false;
    if (!this.connected || !this.config.sendEnabled) {
      if (this.config.verbose) {
        console.log('[OSCBridge] send blocked - connected:', this.connected, 'sendEnabled:', this.config.sendEnabled);
      }
      return false;
    }

    // Construir dirección completa
    let fullAddress = address;
    const prefix = this.getFormattedPrefix();
    if (!options.skipPrefix && !address.startsWith(prefix)) {
      fullAddress = prefix + address;
    }

    // Normalizar valor a array
    const args = Array.isArray(value) ? value : [value];

    if (this.config.verbose) {
      console.log('[OSCBridge] Enviando:', fullAddress, args);
    }

    // Emitir evento para el log de OSC (dirección de salida)
    this._emit('osc:message', { 
      address: fullAddress, 
      args, 
      direction: 'out' 
    });

    return window.oscAPI.send(fullAddress, args);
  }

  /**
   * Registra un callback para una dirección OSC específica
   * 
   * @param {string} address - Dirección OSC (puede incluir * como wildcard)
   * @param {Function} callback - Función a llamar: (value, address, from) => {}
   * @returns {Function} Función para cancelar la suscripción
   * 
   * @example
   * // Escuchar dirección específica
   * const unsub = oscBridge.on('osc/1/frequency', (value) => {
   *   console.log('Frecuencia:', value);
   * });
   * 
   * // Escuchar con wildcard
   * oscBridge.on('osc/*\/frequency', (value, address) => {
   *   console.log(address, '=', value);
   * });
   * 
   * // Cancelar suscripción
   * unsub();
   */
  on(address, callback) {
    // Añadir prefijo si no está presente
    let fullAddress = address;
    if (address !== '*' && !address.startsWith('/')) {
      fullAddress = this.getFormattedPrefix() + address;
    }

    if (!this._listeners.has(fullAddress)) {
      this._listeners.set(fullAddress, new Set());
    }
    const listeners = this._listeners.get(fullAddress);
    listeners.add(callback);

    // Retornar función para cancelar (la dirección puede haber cambiado de prefijo)
    return () => {
      listeners.delete(callback);
      if (listeners.size) return;
      for (const [direccion, oyentes] of this._listeners) {
        if (oyentes === listeners) this._listeners.delete(direccion);
      }
    };
  }

  /**
   * Registra un callback para TODOS los mensajes OSC
   * @param {Function} callback - Función: (address, args, from) => {}
   * @returns {Function} Función para cancelar
   */
  onAny(callback) {
    return this.on('*', callback);
  }

  /**
   * Actualiza la configuración
   * @param {Object} config - Nueva configuración parcial
   */
  setConfig(config) {
    this.config = { ...this.config, ...config };
    
    if (this.config.verbose) {
      console.log('[OSCBridge] Configuración actualizada:', this.config);
    }
  }

  /**
   * Configura el handler de mensajes entrantes
   * @private
   */
  _setupMessageHandler() {
    if (this._unsubscribe) {
      this._unsubscribe();
    }

    this._unsubscribe = window.oscAPI.onMessage((address, args, from) => {
      // Verificar si recepción está habilitada
      if (!this.config.receiveEnabled) {
        return;
      }

      // Con multicast loopback desactivado en el servidor,
      // solo llegan mensajes de otros peers (no eco propio)

      if (this.config.verbose) {
        console.log('[OSCBridge] Recibido:', address, args, 'de', from);
      }

      // Extraer valor (primer argumento o array completo)
      const value = args.length === 1 ? args[0] : args;

      // Notificar a listeners específicos
      this.recibir(address, value, from);
      
      // Notificar a listeners wildcard (*)
      const wildcardListeners = this._listeners.get('*');
      if (wildcardListeners) {
        wildcardListeners.forEach(cb => {
          try {
            cb(address, args, from);
          } catch (err) {
            console.error('[OSCBridge] Error en listener wildcard:', err);
          }
        });
      }

      // Emitir evento genérico
      this._emit('osc:message', { address, args, from, direction: 'in' });
    });
  }

  /**
   * Aplica un mensaje: el que llega por la red, o el de una sesión de SuperCollider (sesion/seq.js).
   * @param {string} address - sin barra delante, la de aquí sin el prefijo, como en `on`
   * @param {*} value - el argumento, o el array de varios
   */
  recibir(address, value, from) {
    dejarDeCalentar();
    dejarDeEsperar();
    const entera = address.startsWith('/') ? address : this.getFormattedPrefix() + address;
    desde('osc', () => undoRedoManager.deFuera(() => this._notifyListeners(entera, value, from)));
  }

  /**
   * Notifica a los listeners que coinciden con la dirección
   * @private
   */
  _notifyListeners(address, value, from) {
    // Listeners exactos
    const exactListeners = this._listeners.get(address);
    if (exactListeners) {
      exactListeners.forEach(cb => {
        try {
          cb(value, address, from);
        } catch (err) {
          console.error('[OSCBridge] Error en listener:', err);
        }
      });
    }

    // Listeners con wildcard (patrón simple)
    this._listeners.forEach((listeners, pattern) => {
      if (pattern === '*' || !pattern.includes('*')) return;
      
      // Convertir patrón a regex simple (* -> .*); el resto, literal
      const regex = new RegExp('^' + pattern.replace(/[.+^${}()|[\]\\?]/g, '\\$&').replace(/\*/g, '.*') + '$');
      if (regex.test(address)) {
        listeners.forEach(cb => {
          try {
            cb(value, address, from);
          } catch (err) {
            console.error('[OSCBridge] Error en listener wildcard:', err);
          }
        });
      }
    });
  }

  /**
   * Emite un evento de documento
   * @private
   */
  _emit(eventName, detail = null) {
    window.dispatchEvent(new CustomEvent(eventName, { detail }));
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Singleton y exportación
// ─────────────────────────────────────────────────────────────────────────────

/** @type {OSCBridge} Instancia singleton */
const oscBridge = new OSCBridge();

export { oscBridge, OSCBridge };
export default oscBridge;
