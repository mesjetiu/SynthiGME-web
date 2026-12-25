/**
 * Gestor centralizado de atajos de teclado
 * Permite personalización con persistencia en localStorage
 */

import { enAndroid } from '../utils/entorno.js';
import { pedirReinicio } from './pedirReinicio.js';
import { createLogger } from '../utils/logger.js';
import { STORAGE_KEYS } from '../utils/constants.js';
import { getPanelLights, isSalaAOscuras, setPanelLights, setSalaAOscuras } from '../utils/corriente.js';
import { TODOS_LOS_PANELES } from '../utils/paneles.js';
import { focusPip, getFocusedPipLockState, isPipped, toggleRememberedPip, closeAllPips, openAllPips } from './pipManager.js';
import { toggleKeyboard } from './keyboardWindow.js';
import { dialogoEnPantalla } from './dialogos.js';

const log = createLogger('KeyboardShortcuts');

// Teclas reservadas que no pueden asignarse
const RESERVED_KEYS = ['Tab', 'Enter', 'Escape', ' ', 'Space'];

const esReservada = (key) => RESERVED_KEYS.some(k => k.toLowerCase() === key?.toLowerCase());

// Con un diálogo tapando la pantalla, los atajos no tocan lo que hay debajo
const CON_DIALOGO = new Set(['mute']);
const CON_AJUSTES = new Set(['mute', 'record', 'settings']);

// Al mantener la tecla, solo estas acciones se repiten; las demás son conmutadores
const REPETIBLES = new Set(['undo', 'redo']);

// Los <input> en los que no se escribe: con el foco ahí, los atajos siguen
const SIN_ESCRITURA = ['range', 'checkbox', 'radio', 'button'];

// En los teclados checo y francés los números van con mayúsculas: ahí no cuenta
const esCifra = (key) => /^[0-9]$/.test(key);

/**
 * Comprueba si el usuario está escribiendo en un campo de texto
 * @param {KeyboardEvent} e - Evento de teclado
 * @returns {boolean} true si el foco está en un elemento de entrada de texto
 */
function isUserTyping(e) {
  const target = e.target;
  const tag = target.tagName;
  const inputType = target.type?.toLowerCase();
  
  // Ignorar si está en textarea o select
  if (tag === 'TEXTAREA' || tag === 'SELECT') return true;
  
  if (tag === 'INPUT' && !SIN_ESCRITURA.includes(inputType)) return true;
  
  // Ignorar si está en un elemento contenteditable
  if (target.isContentEditable) return true;
  
  return false;
}

// Atajos por defecto
const DEFAULT_SHORTCUTS = {
  undo: { key: 'z', shift: false, ctrl: true, alt: false },
  redo: { key: 'u', shift: false, ctrl: true, alt: false },
  mute: { key: 'm', shift: false, ctrl: false, alt: false },
  record: { key: 'r', shift: false, ctrl: false, alt: false },
  patches: { key: 'p', shift: false, ctrl: false, alt: false },
  settings: { key: 's', shift: false, ctrl: false, alt: false },
  fullscreen: { key: 'f', shift: false, ctrl: false, alt: false },
  reset: { key: 'i', shift: true, ctrl: false, alt: false },
  // La llave y las luces
  encender: { key: 'e', shift: false, ctrl: false, alt: false },
  salaAOscuras: { key: 'o', shift: false, ctrl: false, alt: false },
  panelLights: { key: 'l', shift: false, ctrl: false, alt: false },
  // Tecla modificadora para mostrar hints de navegación de paneles (Alt o Control)
  showPanelHints: { key: 'Alt', shift: false, ctrl: false, alt: false },
  // Tecla modificadora para activar el resaltado de flujo de señal
  signalFlow: { key: 'Control', shift: false, ctrl: false, alt: false },
  // Los paneles: cada uno, su número o su letra
  ...Object.fromEntries(TODOS_LOS_PANELES.map(({ accion, rotulo }) => [accion, { key: rotulo.toLowerCase(), shift: false, ctrl: false, alt: false }])),
  closeAllPips: { key: '0', shift: false, ctrl: false, alt: false },
  toggleKeyboard: { key: '8', shift: false, ctrl: false, alt: false },
  openAllPips: { key: '9', shift: false, ctrl: false, alt: false }
};

/**
 * Si el panel está en canvas lo detached; si ya está en PiP, solo lo devuelve
 * al canvas cuando esa PiP es la enfocada. En caso contrario, lo trae al frente.
 * @param {string} panelId - ID del panel
 */
function panelShortcutAction(panelId) {
  if (isPipped(panelId)) {
    const { hasFocusedPip, panelId: focusedPanelId } = getFocusedPipLockState();
    if (hasFocusedPip && focusedPanelId === panelId) {
      toggleRememberedPip(panelId);
      return;
    }
    focusPip(panelId);
    return;
  }

  toggleRememberedPip(panelId);
}

// Mapeo de acciones a eventos/handlers
const SHORTCUT_ACTIONS = {
  undo: () => document.dispatchEvent(new CustomEvent('synth:undo')),
  redo: () => document.dispatchEvent(new CustomEvent('synth:redo')),
  mute: () => document.dispatchEvent(new CustomEvent('synth:toggleMute')),
  record: () => document.dispatchEvent(new CustomEvent('synth:toggleRecording')),
  patches: () => document.dispatchEvent(new CustomEvent('synth:togglePatches')),
  settings: () => document.dispatchEvent(new CustomEvent('synth:toggleSettings')),
  fullscreen: async () => {
    if (enAndroid()) return; // ya lo está siempre
    try {
      if (document.fullscreenElement) {
        if (typeof window.__synthPrepareForFullscreen === 'function') {
          window.__synthPrepareForFullscreen(false);
        }
        await document.exitFullscreen();
      } else {
        if (typeof window.__synthPrepareForFullscreen === 'function') {
          window.__synthPrepareForFullscreen(true);
        }
        await document.documentElement.requestFullscreen();
      }
    } catch (error) {
      log.error('No se pudo alternar pantalla completa:', error);
    }
  },
  reset: () => pedirReinicio(),
  encender: () => document.dispatchEvent(new CustomEvent('synth:alternarEncendido')),
  salaAOscuras: () => setSalaAOscuras(!isSalaAOscuras()),
  panelLights: () => setPanelLights(!getPanelLights()),
  // Navegación de paneles (toggle canvas ↔ PiP con estado recordado)
  ...Object.fromEntries(TODOS_LOS_PANELES.map(({ accion, id }) => [accion, () => panelShortcutAction(id)])),
  closeAllPips: () => closeAllPips(),
  toggleKeyboard: () => toggleKeyboard(),
  openAllPips: () => openAllPips()
};

/**
 * Clase singleton para gestionar atajos de teclado
 */
class KeyboardShortcutsManager {
  constructor() {
    this.shortcuts = this._load();
    this._boundHandler = this._handleKeyDown.bind(this);
    this._boundHintsKeyDown = this._handleHintsKeyDown.bind(this);
    this._boundHintsKeyUp = this._handleHintsKeyUp.bind(this);
    this._boundWindowBlur = this._handleWindowBlur.bind(this);
    this._listeners = new Set();
    this._initialized = false;
  }

  /**
   * Carga shortcuts de localStorage o usa defaults
   */
  _load() {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.KEYBOARD_SHORTCUTS);
      if (saved) {
        const parsed = JSON.parse(saved);
        const migrated = { ...parsed };
        if (!migrated.closeAllPips && migrated.overview) {
          migrated.closeAllPips = migrated.overview;
        }
        const knownEntries = Object.fromEntries(
          Object.entries(migrated).filter(([actionId]) => Object.hasOwn(DEFAULT_SHORTCUTS, actionId))
        );
        // Merge con defaults por si hay nuevas acciones
        return { ...DEFAULT_SHORTCUTS, ...knownEntries };
      }
    } catch (e) {
      log.warn(' Error loading:', e);
    }
    return { ...DEFAULT_SHORTCUTS };
  }

  /**
   * Guarda shortcuts en localStorage
   */
  _save() {
    try {
      localStorage.setItem(STORAGE_KEYS.KEYBOARD_SHORTCUTS, JSON.stringify(this.shortcuts));
    } catch (e) {
      log.warn(' Error saving:', e);
    }
  }

  /**
   * Inicia la escucha de eventos de teclado
   */
  init() {
    if (this._initialized) return;

    document.addEventListener('keydown', this._boundHandler, true);
    document.addEventListener('keydown', this._boundHintsKeyDown);
    document.addEventListener('keyup', this._boundHintsKeyUp);
    window.addEventListener('blur', this._boundWindowBlur);
    this._initialized = true;
  }

  /**
   * Detiene la escucha (para cleanup)
   */
  destroy() {
    if (!this._initialized) return;

    document.removeEventListener('keydown', this._boundHandler, true);
    document.removeEventListener('keydown', this._boundHintsKeyDown);
    document.removeEventListener('keyup', this._boundHintsKeyUp);
    window.removeEventListener('blur', this._boundWindowBlur);
    this._initialized = false;
  }

  /**
   * Muestra badges de panel mientras se mantiene la tecla configurada.
   */
  _handleHintsKeyDown(e) {
    if (isUserTyping(e)) return;

    const hintKey = this.shortcuts.showPanelHints?.key || 'Alt';
    if (e.key === hintKey && !e.repeat) {
      e.preventDefault();
      document.body.classList.add('show-panel-shortcuts');
    }
  }

  /**
   * Oculta badges de panel al soltar la tecla configurada.
   */
  _handleHintsKeyUp(e) {
    const hintKey = this.shortcuts.showPanelHints?.key || 'Alt';
    if (e.key === hintKey) {
      document.body.classList.remove('show-panel-shortcuts');
    }
  }

  /**
   * Oculta badges de panel si la ventana pierde el foco.
   */
  _handleWindowBlur() {
    document.body.classList.remove('show-panel-shortcuts');
  }

  /**
   * Maneja eventos keydown
   */
  _handleKeyDown(e) {
    // Ignorar si el usuario está escribiendo en un campo de texto
    if (isUserTyping(e)) return;
    
    // Ignorar teclas reservadas
    if (RESERVED_KEYS.includes(e.key)) return;

    const dialogo = dialogoEnPantalla();
    // El menú rápido no tapa nada, y enseña los atajos: valen también con él abierto
    const permitidas = dialogo === 'ajustes' ? CON_AJUSTES : dialogo && dialogo !== 'menu' ? CON_DIALOGO : null;

    // Buscar si algún shortcut coincide
    for (const actionId of this.getActionIds()) {
      const binding = this.shortcuts[actionId];
      if (this._matchesBinding(e, binding)) {
        if (permitidas && !permitidas.has(actionId)) return;
        e.preventDefault();
        if (e.repeat && !REPETIBLES.has(actionId)) return;
        // Quitar focus visual de sliders/pines antes de ejecutar el shortcut
        if (document.activeElement && typeof document.activeElement.blur === 'function') {
          document.activeElement.blur();
        }
        const action = SHORTCUT_ACTIONS[actionId];
        if (action) action();
        return;
      }
    }
  }

  /**
   * Comprueba si un evento coincide con un binding
   */
  _matchesBinding(e, binding) {
    if (!binding || !binding.key) return false;
    
    const keyMatch = e.key.toLowerCase() === binding.key.toLowerCase();
    const shiftMatch = esCifra(e.key) || e.shiftKey === Boolean(binding.shift);
    const ctrlMatch = (e.ctrlKey || e.metaKey) === Boolean(binding.ctrl);
    const altMatch = e.altKey === Boolean(binding.alt);
    
    return keyMatch && shiftMatch && ctrlMatch && altMatch;
  }

  /**
   * Obtiene todos los shortcuts actuales
   */
  getAll() {
    return { ...this.shortcuts };
  }

  /**
   * Obtiene un shortcut específico
   */
  get(actionId) {
    return this.shortcuts[actionId] ? { ...this.shortcuts[actionId] } : null;
  }

  /**
   * Establece un shortcut
   * @returns {{ success: boolean, conflict?: string }} 
   */
  set(actionId, binding) {
    // Validar tecla reservada
    if (esReservada(binding.key)) {
      return { success: false, error: 'reserved' };
    }

    // Comprobar conflictos
    const conflict = this._findConflict(actionId, binding);
    if (conflict) {
      return { success: false, conflict };
    }

    this.shortcuts[actionId] = { ...binding };
    this._save();
    this._notifyListeners();
    return { success: true };
  }

  /**
   * Busca si hay conflicto con otro shortcut
   */
  _findConflict(actionId, newBinding) {
    for (const [id, existing] of Object.entries(this.shortcuts)) {
      if (id === actionId) continue;
      if (!existing || !existing.key) continue;
      
      const sameKey = existing.key.toLowerCase() === newBinding.key.toLowerCase();
      const sameShift = esCifra(newBinding.key) || Boolean(existing.shift) === Boolean(newBinding.shift);
      const sameCtrl = Boolean(existing.ctrl) === Boolean(newBinding.ctrl);
      const sameAlt = Boolean(existing.alt) === Boolean(newBinding.alt);
      
      if (sameKey && sameShift && sameCtrl && sameAlt) {
        return id;
      }
    }
    return null;
  }

  /**
   * Borra un shortcut (lo deja sin asignar)
   */
  clear(actionId) {
    if (this.shortcuts[actionId]) {
      this.shortcuts[actionId] = { key: '', shift: false, ctrl: false, alt: false };
      this._save();
      this._notifyListeners();
    }
  }

  /**
   * Restaura todos los shortcuts a valores por defecto
   */
  resetToDefaults() {
    this.shortcuts = { ...DEFAULT_SHORTCUTS };
    this._save();
    this._notifyListeners();
  }

  /**
   * Formatea un binding para mostrar (ej: "Shift+I")
   */
  formatBinding(binding) {
    if (!binding || !binding.key) return '—';
    
    const parts = [];
    if (binding.ctrl) parts.push('Ctrl');
    if (binding.alt) parts.push('Alt');
    if (binding.shift) parts.push('Shift');
    parts.push(binding.key.toUpperCase());
    
    return parts.join('+');
  }

  /**
   * Suscribirse a cambios
   */
  onChange(callback) {
    this._listeners.add(callback);
    return () => this._listeners.delete(callback);
  }

  /**
   * Notifica a los listeners
   */
  _notifyListeners() {
    this._listeners.forEach(cb => cb(this.shortcuts));
  }

  /**
   * Lista de IDs de acciones disponibles
   */
  getActionIds() {
    return Object.keys(DEFAULT_SHORTCUTS);
  }

  /**
   * Comprueba si una tecla es reservada
   */
  isReservedKey(key) {
    return esReservada(key);
  }
}

// Exportar instancia singleton
export const keyboardShortcuts = new KeyboardShortcutsManager();

// Exportar constantes útiles
export { RESERVED_KEYS, DEFAULT_SHORTCUTS };
