/**
 * Modal de ajustes generales
 * 
 * Permite configurar:
 * - Idioma de la interfaz
 * - Escala de renderizado (1×, 2×, 3×, 4×)
 * - Atajos de teclado
 * - Buscar actualizaciones manualmente
 * 
 * Sigue el mismo patrón visual que AudioSettingsModal.
 */

import { t, getLocale, setLocale, getSupportedLocales, onLocaleChange } from '../i18n/index.js';
import { checkForUpdates, applyUpdate, hasWaitingUpdate, onUpdateAvailable } from '../utils/serviceWorker.js';
import { keyboardShortcuts } from './keyboardShortcuts.js';
import { ConfirmDialog } from './confirmDialog.js';
import { STORAGE_KEYS, STORAGE_PREFIX, AUTOSAVE_INTERVALS, DEFAULT_AUTOSAVE_INTERVAL, isMobileDevice } from '../utils/constants.js';
import { WakeLockManager } from '../utils/wakeLock.js';
import { showToast } from './toast.js';
import { setEnabled as telemetrySetEnabled, hayDireccion } from '../utils/telemetry.js';
import { getGlowPreset, setGlowPreset, getGlowPresetIds } from './glowManager.js';
import { midiAccess } from '../midi/midiAccess.js';
import { midiLearnManager } from '../midi/midiLearnManager.js';
import { getVistaGeneral, setVistaGeneral, getInclinacionPupitre, setInclinacionPupitre, getLuzArmario, setLuzArmario, getModoTrabajo, setModoTrabajo, MODOS_TRABAJO } from '../utils/muebleState.js';
import { PROPORCIONES_MUEBLE } from '../utils/muebleProporciones.js';

/** Adónde escribe quien quiere dar su opinión. Vacía, el botón no sale. */
const CORREO = 'synthigme@academiadeorgano.com';

/**
 * Modal de configuración general con pestañas
 * Integra: General, Audio, Grabación, Avanzado
 */
export class SettingsModal {
  /**
   * @param {Object} options
   * @param {Function} [options.onResolutionChange] - Callback cuando cambia la escala
   * @param {Function} [options.onAutoSaveIntervalChange] - Callback cuando cambia el intervalo de autoguardado
   * @param {Function} [options.onSaveOnExitChange] - Callback cuando cambia la opción de guardar al salir
   * @param {Function} [options.onRestoreOnStartChange] - Callback cuando cambia la opción de restaurar al inicio
   * @param {Function} [options.onWakeLockChange] - Callback cuando cambia la opción de mantener pantalla encendida
   * @param {import('./audioSettingsModal.js').AudioSettingsModal} [options.audioSettingsModal] - Modal de audio
   * @param {import('./recordingSettingsModal.js').RecordingSettingsModal} [options.recordingSettingsModal] - Modal de grabación
   */
  constructor(options = {}) {
    const { 
      onResolutionChange, 
      onAutoSaveIntervalChange, 
      onSaveOnExitChange, 
      onRestoreOnStartChange,
      onWakeLockChange,
      audioSettingsModal,
      recordingSettingsModal
    } = options;
    
    this.onResolutionChange = onResolutionChange;
    this.onAutoSaveIntervalChange = onAutoSaveIntervalChange;
    this.onSaveOnExitChange = onSaveOnExitChange;
    this.onRestoreOnStartChange = onRestoreOnStartChange;
    this.onWakeLockChange = onWakeLockChange;
    
    // Referencias a modales para integración
    this.audioSettingsModal = audioSettingsModal;
    this.recordingSettingsModal = recordingSettingsModal;
    
    // Pestaña activa
    this.activeTab = 'general';
    
    // Escalas disponibles: 1x, 1.5x, 2x, 2.5x, 3x (todas disponibles en cualquier dispositivo)
    const isMobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
    this.resolutionFactors = [1, 1.5, 2, 2.5, 3];
    this.isMobile = isMobile;
    this.mobileWarningThreshold = 2; // Avisar en móvil si > 2x
    
    // Escala actual: siempre 1x al inicio (la opción de resolución está oculta)
    // TODO: En el futuro, si se rehabilita la opción, descomentar la lógica de localStorage
    // const rememberResolution = localStorage.getItem(STORAGE_KEYS.REMEMBER_RESOLUTION) === 'true';
    // const savedFactor = parseFloat(localStorage.getItem(STORAGE_KEYS.RESOLUTION));
    // this.currentResolution = (rememberResolution && this.resolutionFactors.includes(savedFactor)) ? savedFactor : 1;
    // this.rememberResolution = rememberResolution;
    this.currentResolution = 1;
    this.rememberResolution = false;
    
    // Configuración de autoguardado: encendido salvo que se haya apagado a mano
    const savedInterval = localStorage.getItem(STORAGE_KEYS.AUTOSAVE_INTERVAL);
    this.autoSaveInterval = savedInterval && AUTOSAVE_INTERVALS.hasOwnProperty(savedInterval) ? savedInterval : DEFAULT_AUTOSAVE_INTERVAL;
    this.saveOnExit = localStorage.getItem(STORAGE_KEYS.SAVE_ON_EXIT) !== 'false';
    this.restoreOnStart = localStorage.getItem(STORAGE_KEYS.RESTORE_ON_START) !== 'false';
    
    // "Preguntar antes de restaurar" - por defecto true (preguntar)
    const savedAskBeforeRestore = localStorage.getItem(STORAGE_KEYS.ASK_BEFORE_RESTORE);
    this.askBeforeRestore = savedAskBeforeRestore === null ? true : savedAskBeforeRestore === 'true';
    
    // ─────────────────────────────────────────────────────────────────────
    // Optimizaciones de rendimiento
    // ─────────────────────────────────────────────────────────────────────
    
    // Debug global de optimizaciones
    this.optimizationsDebug = localStorage.getItem(STORAGE_KEYS.OPTIMIZATIONS_DEBUG) === 'true';
    
    // Dormancy system
    const savedDormancyEnabled = localStorage.getItem(STORAGE_KEYS.DORMANCY_ENABLED);
    this.dormancyEnabled = savedDormancyEnabled === null ? true : savedDormancyEnabled === 'true';
    this.dormancyDebug = localStorage.getItem(STORAGE_KEYS.DORMANCY_DEBUG) === 'true';
    
    // Filter bypass
    const savedFilterBypassEnabled = localStorage.getItem(STORAGE_KEYS.FILTER_BYPASS_ENABLED);
    this.filterBypassEnabled = savedFilterBypassEnabled === null ? true : savedFilterBypassEnabled === 'true';
    this.filterBypassDebug = localStorage.getItem(STORAGE_KEYS.FILTER_BYPASS_DEBUG) === 'true';
    
    // Latency mode: 'playback' (estable) o 'interactive' (baja latencia)
    // Por defecto: móviles usan 'playback', desktop usa 'interactive'
    const savedLatencyMode = localStorage.getItem(STORAGE_KEYS.LATENCY_MODE);
    const defaultLatencyMode = isMobileDevice() ? 'playback' : 'interactive';
    this.latencyMode = savedLatencyMode || defaultLatencyMode;
    
    // DSP (motor de audio)
    const savedDspEnabled = localStorage.getItem(STORAGE_KEYS.DSP_ENABLED);
    this.dspEnabled = savedDspEnabled === null ? true : savedDspEnabled === 'true';
    const savedDspStartEnabled = localStorage.getItem(STORAGE_KEYS.DSP_START_ENABLED);
    this.dspStartEnabled = savedDspStartEnabled === null ? true : savedDspStartEnabled === 'true';
    
    // ─────────────────────────────────────────────────────────────────────
    // Emulación de voltajes (Synthi 100 Cuenca/Datanomics 1982)
    // ─────────────────────────────────────────────────────────────────────
    
    // Soft clipping: activado por defecto
    const savedSoftClip = localStorage.getItem(STORAGE_KEYS.VOLTAGE_SOFT_CLIP_ENABLED);
    this.voltageSoftClipEnabled = savedSoftClip === null ? true : savedSoftClip === 'true';
    
    // Pin tolerance: activado por defecto
    const savedPinTolerance = localStorage.getItem(STORAGE_KEYS.VOLTAGE_PIN_TOLERANCE_ENABLED);
    this.voltagePinToleranceEnabled = savedPinTolerance === null ? true : savedPinTolerance === 'true';
    
    // Thermal drift: activado por defecto
    const savedThermalDrift = localStorage.getItem(STORAGE_KEYS.VOLTAGE_THERMAL_DRIFT_ENABLED);
    this.voltageThermalDriftEnabled = savedThermalDrift === null ? true : savedThermalDrift === 'true';

    // Detectar Firefox (no necesita selector de resolución)
    this.isFirefox = /Firefox\/\d+/.test(navigator.userAgent);
    
    // Estilo visual de knobs: aplicar al inicio (antes de que se creen los knobs)
    this.knobStyle = localStorage.getItem(STORAGE_KEYS.KNOB_STYLE) || 'svg';
    this._applyKnobStyle(this.knobStyle);
    
    // Elementos DOM
    this.overlay = null;
    this.modal = null;
    this.isOpen = false;
    
    // Selectores
    this.languageSelect = null;
    this.resolutionSelect = null;
    
    // Crear modal
    this._create();
    
    // Escuchar cambios de idioma para actualizar textos
    this._unsubscribeLocale = onLocaleChange(() => this._updateTexts());
    
    // Escuchar cuando hay actualización disponible para actualizar el UI
    this._unsubscribeUpdate = onUpdateAvailable((available) => {
      if (available && this.updateCheckBtn) {
        this._showUpdateAvailable();
      }
    });
    
    // NOTA: La resolución guardada se aplica directamente en viewportNavigation.js
    // al inicializar, leyendo de localStorage. No es necesario hacerlo aquí.
  }
  
  /**
   * Abre el modal
   * @param {string} [tabId] - ID de pestaña a activar (general, interface, audio, advanced, midi, osc, about)
   */
  open(tabId) {
    if (this.isOpen) {
      // Ya abierto y piden una pestaña (menú de Electron): se lleva ahí
      if (this.tabButtons[tabId]) this._switchTab(tabId);
      return;
    }
    this.isOpen = true;
    
    // Re-sincronizar checkboxes desde localStorage (por si el menú nativo las cambió)
    this._syncCheckboxesFromStorage();
    
    // Cambiar a pestaña específica si se indica
    if (tabId && ['general', 'interface', 'audio', 'advanced', 'midi', 'osc', 'about'].includes(tabId)) {
      this._switchTab(tabId);
    }
    
    this.overlay.classList.add('settings-overlay--visible');
    this.overlay.setAttribute('aria-hidden', 'false');
    
    requestAnimationFrame(() => {
      const closeBtn = this.modal.querySelector('.settings-modal__close');
      if (closeBtn) closeBtn.focus();
    });
  }
  
  /**
   * Cierra el modal
   */
  close() {
    if (!this.isOpen) return;
    this.isOpen = false;
    this.overlay.classList.remove('settings-overlay--visible');
    this.overlay.setAttribute('aria-hidden', 'true');
  }
  
  /**
   * Re-sincroniza el estado de los checkboxes desde localStorage.
   * Necesario cuando el menú nativo de Electron cambia ajustes sin pasar por el modal.
   * @private
   */
  _syncCheckboxesFromStorage() {
    const readBool = (key, def) => {
      const v = localStorage.getItem(key);
      return v === null ? def : v === 'true';
    };
    
    // Display
    if (this.inactivePinsCheckbox) {
      this.showInactivePins = readBool(STORAGE_KEYS.SHOW_INACTIVE_PINS, false);
      this.inactivePinsCheckbox.checked = this.showInactivePins;
    }
    if (this.faderLinearCheckbox) {
      this.faderLinearResponse = readBool(STORAGE_KEYS.FADER_LINEAR_RESPONSE, true);
      this.faderLinearCheckbox.checked = this.faderLinearResponse;
    }
    if (this.tooltipVoltageCheckbox) {
      this.showTooltipVoltage = readBool(STORAGE_KEYS.TOOLTIP_SHOW_VOLTAGE, true);
      this.tooltipVoltageCheckbox.checked = this.showTooltipVoltage;
    }
    if (this.tooltipAudioCheckbox) {
      this.showTooltipAudio = readBool(STORAGE_KEYS.TOOLTIP_SHOW_AUDIO_VALUES, true);
      this.tooltipAudioCheckbox.checked = this.showTooltipAudio;
    }
    if (this.pipRememberCheckbox) {
      this.rememberPips = readBool(STORAGE_KEYS.REMEMBER_VISUAL_LAYOUT, false);
      this.pipRememberCheckbox.checked = this.rememberPips;
    }
    if (this.sharpRasterizeCheckbox) {
      this.sharpRasterizeEnabled = readBool(STORAGE_KEYS.SHARP_RASTERIZE_ENABLED, false);
      this.sharpRasterizeCheckbox.checked = this.sharpRasterizeEnabled;
    }
    if (this.singleFingerPanCheckbox) {
      this.singleFingerPanEnabled = readBool(STORAGE_KEYS.SINGLE_FINGER_PAN, true);
      this.singleFingerPanCheckbox.checked = this.singleFingerPanEnabled;
    }
    if (this.multitouchControlsCheckbox) {
      this.multitouchControlsEnabled = readBool(STORAGE_KEYS.MULTITOUCH_CONTROLS, false);
      this.multitouchControlsCheckbox.checked = this.multitouchControlsEnabled;
    }
    
    // Knob style (radio buttons)
    const savedKnobStyle = localStorage.getItem(STORAGE_KEYS.KNOB_STYLE) || 'svg';
    const knobStyleRadio = this.modal?.querySelector(`#knobStyle-${savedKnobStyle}`);
    if (knobStyleRadio) knobStyleRadio.checked = true;
    this._applyKnobStyle(savedKnobStyle);
    
    // Sequencer display format (radio buttons)
    const savedSeqFormat = localStorage.getItem(STORAGE_KEYS.SEQUENCER_DISPLAY_FORMAT) || 'decimal';
    const seqFormatRadio = this.modal?.querySelector(`input[name="seqDisplayFormat"][value="${savedSeqFormat}"]`);
    if (seqFormatRadio) seqFormatRadio.checked = true;
    
    // Avanzado - Optimizaciones
    if (this.optimizationsDebugCheckbox) {
      this.optimizationsDebug = readBool(STORAGE_KEYS.OPTIMIZATIONS_DEBUG, false);
      this.optimizationsDebugCheckbox.checked = this.optimizationsDebug;
    }
    if (this.dormancyEnabledCheckbox) {
      this.dormancyEnabled = readBool(STORAGE_KEYS.DORMANCY_ENABLED, true);
      this.dormancyEnabledCheckbox.checked = this.dormancyEnabled;
    }
    if (this.dormancyDebugCheckbox) {
      this.dormancyDebug = readBool(STORAGE_KEYS.DORMANCY_DEBUG, false);
      this.dormancyDebugCheckbox.checked = this.dormancyDebug;
    }
    if (this.filterBypassEnabledCheckbox) {
      this.filterBypassEnabled = readBool(STORAGE_KEYS.FILTER_BYPASS_ENABLED, true);
      this.filterBypassEnabledCheckbox.checked = this.filterBypassEnabled;
    }
    if (this.filterBypassDebugCheckbox) {
      this.filterBypassDebug = readBool(STORAGE_KEYS.FILTER_BYPASS_DEBUG, false);
      this.filterBypassDebugCheckbox.checked = this.filterBypassDebug;
    }
    
    // Avanzado - Emulación de voltaje
    if (this.voltageSoftClipCheckbox) {
      this.voltageSoftClipEnabled = readBool(STORAGE_KEYS.VOLTAGE_SOFT_CLIP_ENABLED, true);
      this.voltageSoftClipCheckbox.checked = this.voltageSoftClipEnabled;
    }
    if (this.voltagePinToleranceCheckbox) {
      this.voltagePinToleranceEnabled = readBool(STORAGE_KEYS.VOLTAGE_PIN_TOLERANCE_ENABLED, true);
      this.voltagePinToleranceCheckbox.checked = this.voltagePinToleranceEnabled;
    }
    if (this.voltageThermalDriftCheckbox) {
      this.voltageThermalDriftEnabled = readBool(STORAGE_KEYS.VOLTAGE_THERMAL_DRIFT_ENABLED, true);
      this.voltageThermalDriftCheckbox.checked = this.voltageThermalDriftEnabled;
    }
    
    // Avanzado - Telemetría
    if (this.telemetryEnabledCheckbox) {
      this.telemetryEnabledCheckbox.checked = readBool(STORAGE_KEYS.TELEMETRY_ENABLED, false);
    }
    
    // Audio - DSP
    if (this.dspEnabledCheckbox) {
      this.dspEnabled = readBool(STORAGE_KEYS.DSP_ENABLED, true);
      this.dspEnabledCheckbox.checked = this.dspEnabled;
    }
    if (this.dspStartEnabledCheckbox) {
      this.dspStartEnabled = readBool(STORAGE_KEYS.DSP_START_ENABLED, true);
      this.dspStartEnabledCheckbox.checked = this.dspStartEnabled;
    }
    
    // General - Confirmación de reinicio
    if (this.confirmResetCheckbox) {
      this.confirmResetCheckbox.checked = localStorage.getItem(STORAGE_KEYS.CONFIRM_SYNTH_RESET) !== 'false';
    }
  }
  
  /**
   * Alterna el estado del modal
   */
  toggle() {
    if (this.isOpen) {
      this.close();
    } else {
      this.open();
    }
  }
  
  /**
   * Obtiene la escala actual
   * @returns {number}
   */
  getResolution() {
    return this.currentResolution;
  }
  
  /**
   * Crea la estructura DOM del modal
   */
  _create() {
    // Overlay
    this.overlay = document.createElement('div');
    this.overlay.className = 'settings-overlay';
    this.overlay.setAttribute('aria-hidden', 'true');
    
    // Contenedor modal
    this.modal = document.createElement('div');
    this.modal.className = 'settings-modal settings-modal--tabbed';
    this.modal.setAttribute('role', 'dialog');
    this.modal.setAttribute('aria-labelledby', 'settingsTitle');
    this.modal.setAttribute('aria-modal', 'true');
    
    // Header principal (solo título y botón cerrar)
    const header = document.createElement('div');
    header.className = 'settings-modal__header';
    
    this.titleElement = document.createElement('h2');
    this.titleElement.id = 'settingsTitle';
    this.titleElement.className = 'settings-modal__title';
    this.titleElement.textContent = t('settings.title');
    
    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'settings-modal__close';
    closeBtn.setAttribute('aria-label', t('settings.close'));
    closeBtn.innerHTML = '&times;';
    closeBtn.addEventListener('click', () => this.close());
    
    header.appendChild(this.titleElement);
    header.appendChild(closeBtn);
    
    // Layout principal: sidebar + contenido
    const layout = document.createElement('div');
    layout.className = 'settings-modal__layout';
    
    // Sidebar con pestañas (desktop)
    const tabsContainer = this._createTabs();
    
    // Dropdown para móvil
    const tabDropdown = this._createTabDropdown();
    
    // Área de contenido (derecha)
    const contentArea = document.createElement('div');
    contentArea.className = 'settings-modal__content-area';
    
    // Header del contenido (muestra el nombre de la pestaña activa)
    const contentHeader = document.createElement('div');
    contentHeader.className = 'settings-modal__content-header';
    
    this.contentTitleElement = document.createElement('h3');
    this.contentTitleElement.className = 'settings-modal__content-title';
    this.contentTitleElement.textContent = t('settings.tab.general');
    contentHeader.appendChild(this.contentTitleElement);
    
    // Body con contenido de pestañas
    const body = document.createElement('div');
    body.className = 'settings-modal__body';
    
    // Contenedores de cada pestaña (lazy loading para performance)
    this.tabContents = {};
    this.tabContentCreated = {
      general: false,
      interface: false,
      audio: false,
      advanced: false,
      about: false
    };
    
    // Crear solo la pestaña General al inicio
    this.tabContents.general = this._createGeneralTabContent();
    this.tabContentCreated.general = true;
    body.appendChild(this.tabContents.general);
    
    // Contenedor del body para lazy loading
    this.bodyElement = body;
    
    // Activar pestaña inicial
    this._switchTab('general');
    
    // Ensamblar área de contenido
    contentArea.appendChild(contentHeader);
    contentArea.appendChild(body);
    
    // Ensamblar layout
    layout.appendChild(tabsContainer);
    layout.appendChild(tabDropdown);
    layout.appendChild(contentArea);
    
    // Ensamblar modal
    this.modal.appendChild(header);
    this.modal.appendChild(layout);
    this.overlay.appendChild(this.modal);
    
    // Cerrar al hacer clic fuera del modal
    this.overlay.addEventListener('click', (e) => {
      if (e.target === this.overlay) this.close();
    });
    
    // Cerrar con Escape
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && this.isOpen) this.close();
    });
    
    // Añadir al DOM
    document.body.appendChild(this.overlay);
  }
  
  /**
   * Iconos SVG para las pestañas
   */
  _getTabIcon(tabId) {
    const icons = {
      general: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <circle cx="12" cy="12" r="3"/>
        <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z"/>
      </svg>`,
      interface: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <rect x="2" y="3" width="20" height="14" rx="2" ry="2"/>
        <line x1="8" y1="21" x2="16" y2="21"/>
        <line x1="12" y1="17" x2="12" y2="21"/>
      </svg>`,
      audio: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/>
        <path d="M19.07 4.93a10 10 0 0 1 0 14.14"/>
        <path d="M15.54 8.46a5 5 0 0 1 0 7.07"/>
      </svg>`,
      advanced: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <line x1="4" y1="21" x2="4" y2="14"/>
        <line x1="4" y1="10" x2="4" y2="3"/>
        <line x1="12" y1="21" x2="12" y2="12"/>
        <line x1="12" y1="8" x2="12" y2="3"/>
        <line x1="20" y1="21" x2="20" y2="16"/>
        <line x1="20" y1="12" x2="20" y2="3"/>
        <line x1="1" y1="14" x2="7" y2="14"/>
        <line x1="9" y1="8" x2="15" y2="8"/>
        <line x1="17" y1="16" x2="23" y2="16"/>
      </svg>`,
      osc: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <path d="M22 12h-4l-3 9L9 3l-3 9H2"/>
      </svg>`,
      midi: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
        <circle cx="12" cy="12" r="10"/>
        <circle cx="8" cy="9" r="1.2" fill="currentColor"/>
        <circle cx="16" cy="9" r="1.2" fill="currentColor"/>
        <circle cx="6" cy="13" r="1.2" fill="currentColor"/>
        <circle cx="18" cy="13" r="1.2" fill="currentColor"/>
        <circle cx="12" cy="15" r="1.2" fill="currentColor"/>
      </svg>`,
      about: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <circle cx="12" cy="12" r="10"/>
        <line x1="12" y1="16" x2="12" y2="12"/>
        <line x1="12" y1="8" x2="12.01" y2="8"/>
      </svg>`
    };
    return icons[tabId] || '';
  }
  
  /**
   * Crea las pestañas de navegación
   */
  _createTabs() {
    const container = document.createElement('div');
    container.className = 'settings-modal__tabs';
    container.setAttribute('role', 'tablist');
    
    const tabs = [
      { id: 'general', label: t('settings.tab.general') },
      { id: 'interface', label: t('settings.tab.interface') },
      { id: 'audio', label: t('settings.tab.audio') },
      { id: 'advanced', label: t('settings.tab.advanced') },
      { id: 'osc', label: t('settings.tab.osc') },
      { id: 'midi', label: t('settings.tab.midi') },
      { id: 'about', label: t('settings.tab.about') }
    ];
    
    this.tabButtons = {};
    this.tabLabels = {};
    
    tabs.forEach(tab => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'settings-modal__tab';
      btn.dataset.tab = tab.id;
      btn.setAttribute('role', 'tab');
      btn.setAttribute('aria-selected', 'false');
      
      // Icono
      const iconSpan = document.createElement('span');
      iconSpan.className = 'settings-modal__tab-icon';
      iconSpan.innerHTML = this._getTabIcon(tab.id);
      
      // Label
      const labelSpan = document.createElement('span');
      labelSpan.className = 'settings-modal__tab-label';
      labelSpan.textContent = tab.label;
      
      btn.appendChild(iconSpan);
      btn.appendChild(labelSpan);
      btn.addEventListener('click', () => this._switchTab(tab.id));
      
      this.tabButtons[tab.id] = btn;
      this.tabLabels[tab.id] = tab.label;
      container.appendChild(btn);
    });
    
    return container;
  }
  
  /**
   * Crea el dropdown de pestañas para móvil
   */
  _createTabDropdown() {
    const container = document.createElement('div');
    container.className = 'settings-modal__tab-dropdown';
    
    const select = document.createElement('select');
    select.className = 'settings-modal__tab-select';
    select.setAttribute('aria-label', t('settings.tab.select'));
    
    const tabs = [
      { id: 'general', label: t('settings.tab.general') },
      { id: 'interface', label: t('settings.tab.interface') },
      { id: 'audio', label: t('settings.tab.audio') },
      { id: 'advanced', label: t('settings.tab.advanced') },
      { id: 'osc', label: t('settings.tab.osc') },
      { id: 'midi', label: t('settings.tab.midi') },
      { id: 'about', label: t('settings.tab.about') }
    ];
    
    tabs.forEach(tab => {
      const option = document.createElement('option');
      option.value = tab.id;
      option.textContent = tab.label;
      select.appendChild(option);
    });
    
    select.addEventListener('change', (e) => {
      this._switchTab(e.target.value);
    });
    
    this.tabSelectElement = select;
    container.appendChild(select);
    
    return container;
  }
  
  /** Crea la pestaña si aún no existe. @returns {boolean} false si no hay tal pestaña */
  _asegurarPestana(tabId) {
    if (!this.tabContentCreated[tabId]) {
      let content;
      switch (tabId) {
        case 'interface':
          content = this._createInterfaceTabContent();
          break;
        case 'audio':
          content = this._createAudioTabContent();
          break;
        case 'advanced':
          content = this._createAdvancedTabContent();
          break;
        case 'osc':
          content = this._createOSCTabContent();
          break;
        case 'midi':
          content = this._createMIDITabContent();
          break;
        case 'about':
          content = this._createAboutTabContent();
          break;
        default:
          return false; // general ya está creada
      }
      this.tabContents[tabId] = content;
      this.tabContentCreated[tabId] = true;
      this.bodyElement.appendChild(content);
    }
    return true;
  }

  /**
   * Los controles de una opción: la casilla, el desplegable o el deslizador con ese id, o los
   * radios con ese name.
   */
  _controles(nombre) {
    const uno = this.modal.querySelector(`[id="${nombre}"]`);
    return uno ? [uno] : [...this.modal.querySelectorAll(`input[type="radio"][name="${nombre}"]`)];
  }

  /**
   * Para el menú de Electron, que enseña los ajustes fuera de este diálogo: crea las pestañas
   * que los tienen y avisa cuando se toca cualquiera.
   * @param {() => void} alCambiar
   */
  enlazarMenu(alCambiar) {
    for (const tab of ['interface', 'audio', 'advanced', 'osc']) this._asegurarPestana(tab);
    this.modal.addEventListener('change', alCambiar);
  }

  /**
   * Mueve un control como si se hiciera a mano en el diálogo, con todo lo que eso hace.
   * @param {string} nombre - id del control, o name si son radios
   * @param {boolean|string|number} valor
   * @returns {boolean} false si no está, está deshabilitado o no tiene ese valor
   */
  ponerAjuste(nombre, valor) {
    const controles = this._controles(nombre);
    const el = controles[0]?.type === 'radio' ? controles.find(c => c.value === String(valor)) : controles[0];
    if (!el || el.disabled) return false;
    if (el.type === 'checkbox' || el.type === 'radio') {
      el.checked = el.type === 'radio' || Boolean(valor);
    } else {
      el.value = String(valor);
      if (el.value !== String(valor)) return false;
      el.dispatchEvent(new Event('input', { bubbles: true }));
    }
    el.dispatchEvent(new Event('change', { bubbles: true }));
    return true;
  }

  /** El valor de cada control de ajustes creado: { id o name: valor }. */
  leerAjustes() {
    this._syncCheckboxesFromStorage();
    const valores = {};
    for (const el of this.modal.querySelectorAll('input, select')) {
      if (el.type === 'radio') {
        if (el.checked) valores[el.name] = el.value;
      } else if (el.id) {
        valores[el.id] = el.type === 'checkbox' ? el.checked : el.value;
      }
    }
    return valores;
  }

  /**
   * Cambia a una pestaña específica
   */
  _switchTab(tabId) {
    this.activeTab = tabId;
    if (!this._asegurarPestana(tabId)) return;
    
    // Actualizar botones y aria
    Object.entries(this.tabButtons).forEach(([id, btn]) => {
      const isActive = id === tabId;
      btn.classList.toggle('settings-modal__tab--active', isActive);
      btn.setAttribute('aria-selected', isActive ? 'true' : 'false');
    });
    
    // Actualizar dropdown (para sincronizar con botones de pestaña en desktop)
    if (this.tabSelectElement && this.tabSelectElement.value !== tabId) {
      this.tabSelectElement.value = tabId;
    }
    
    // Actualizar título del contenido
    if (this.contentTitleElement && this.tabLabels[tabId]) {
      this.contentTitleElement.textContent = this.tabLabels[tabId];
    }
    
    // Mostrar/ocultar contenidos
    if (this.tabContents) {
      Object.entries(this.tabContents).forEach(([id, content]) => {
        content.classList.toggle('settings-tab-content--active', id === tabId);
      });
    }
    
    // Refrescar dispositivos de audio al entrar en la pestaña Audio
    if (tabId === 'audio' && this.audioSettingsModal) {
      this.audioSettingsModal.refreshDevices();
    }

    // Refrescar tabla de mappings al entrar en la pestaña MIDI
    if (tabId === 'midi') {
      // Aquí es donde se pide el permiso, y no al entrar en la web
      if (midiAccess.supported && !midiAccess.initialized) {
        midiAccess.init().then(() => {
          const lista = document.getElementById('midi-devices-list');
          if (lista) this._updateMIDIDevicesList(lista);
        });
      }
      const tbl = document.getElementById('midi-mappings-table');
      if (tbl) this._updateMIDIMappingsTable(tbl);
    }
  }
  
  /**
   * Crea el contenido de la pestaña General
   */
  _createGeneralTabContent() {
    const container = document.createElement('div');
    container.className = 'settings-tab-content';
    container.dataset.tab = 'general';
    
    // Idioma
    container.appendChild(this._createLanguageSection());
    
    // Autoguardado
    container.appendChild(this._createAutoSaveSection());
    
    // Confirmación de reinicio
    container.appendChild(this._createConfirmResetSection());
    
    // Pantalla (Wake Lock)
    container.appendChild(this._createWakeLockSection());
    
    // Actualizaciones (movido desde Avanzado)
    container.appendChild(this._createUpdatesSection());
    
    // Reportes anónimos: solo si esta versión tiene adónde enviarlos
    if (hayDireccion()) container.appendChild(this._createTelemetrySection());
    
    return container;
  }
  
  /**
   * Crea el contenido de la pestaña Interfaz (antes Visualización)
   */
  _createInterfaceTabContent() {
    const container = document.createElement('div');
    container.className = 'settings-tab-content';
    container.dataset.tab = 'interface';
    
    // Escala de renderizado: oculta temporalmente (la funcionalidad se mantiene para uso futuro)
    // TODO: Rehabilitar cuando se necesite la opción de resolución
    // if (!this.isFirefox) {
    //   container.appendChild(this._createResolutionSection());
    // }
    
    // Vista general: el mueble entero o los paneles en plano, e inclinación del pupitre
    container.appendChild(this._createVistaGeneralSection());

    // Pines inactivos de la matriz
    container.appendChild(this._createInactivePinsSection());
    
    // Disposición visual (paneles flotantes + vista del canvas)
    container.appendChild(this._createPipSection());
    
    // Información de parámetros (tooltips)
    container.appendChild(this._createParamInfoSection());
    
    // Efecto glow (halo brillante en controles)
    container.appendChild(this._createGlowSection());
    
    // Resaltado de flujo de señal
    container.appendChild(this._createSignalFlowSection());
    
    // Respuesta de faders de salida
    container.appendChild(this._createFaderResponseSection());
    
    // Estilo visual de knobs (SVG auténtico vs CSS simplificado)
    container.appendChild(this._createKnobStyleSection());
    
    // Rasterización adaptativa (nitidez de zoom)
    container.appendChild(this._createSharpRasterizeSection());
    
    // Formato del display del secuenciador (decimal / hexadecimal)
    container.appendChild(this._createSeqDisplayFormatSection());
    
    // Interacción táctil (multitouch, pan con un dedo)
    container.appendChild(this._createTouchInteractionSection());
    
    // Atajos de teclado (movido desde General)
    container.appendChild(this._createShortcutsSection());
    
    return container;
  }
  
  /**
   * Crea el contenido de la pestaña Audio
   */
  _createAudioTabContent() {
    const container = document.createElement('div');
    container.className = 'settings-tab-content';
    container.dataset.tab = 'audio';
    
    // Sección DSP (motor de audio on/off) - Al principio de la pestaña Audio
    container.appendChild(this._createDSPSection());
    
    if (this.audioSettingsModal) {
      const content = this.audioSettingsModal.createEmbeddableContent();
      container.appendChild(content);
    } else {
      const placeholder = document.createElement('p');
      placeholder.className = 'settings-section__description';
      placeholder.textContent = 'Audio settings not available';
      container.appendChild(placeholder);
    }
    
    // Grabación (integrada en la pestaña Audio)
    if (this.recordingSettingsModal) {
      const recContent = this.recordingSettingsModal.createEmbeddableContent();
      container.appendChild(recContent);
    }
    
    return container;
  }
  
  // ═══════════════════════════════════════════════════════════════════════════
  // SECCIÓN: DSP (Motor de audio)
  // ═══════════════════════════════════════════════════════════════════════════
  
  /**
   * Crea la sección DSP dentro de la pestaña Audio.
   * Incluye checkbox para encender/apagar el motor de audio en vivo
   * y checkbox para habilitar audio al inicio.
   * @returns {HTMLElement}
   */
  _createDSPSection() {
    const section = document.createElement('section');
    section.className = 'settings-section';
    
    // Título
    this.dspTitleElement = document.createElement('h3');
    this.dspTitleElement.className = 'settings-section__title';
    this.dspTitleElement.textContent = t('settings.dsp');
    section.appendChild(this.dspTitleElement);
    
    // Descripción
    this.dspDescElement = document.createElement('p');
    this.dspDescElement.className = 'settings-section__description';
    this.dspDescElement.textContent = t('settings.dsp.description');
    section.appendChild(this.dspDescElement);
    
    // Checkbox: DSP habilitado (toggle en vivo)
    const enabledRow = document.createElement('div');
    enabledRow.className = 'settings-row settings-row--checkbox';
    
    this.dspEnabledCheckbox = document.createElement('input');
    this.dspEnabledCheckbox.type = 'checkbox';
    this.dspEnabledCheckbox.id = 'dspEnabledCheckbox';
    this.dspEnabledCheckbox.className = 'settings-checkbox';
    this.dspEnabledCheckbox.checked = this.dspEnabled;
    
    this.dspEnabledLabelElement = document.createElement('label');
    this.dspEnabledLabelElement.className = 'settings-checkbox-label';
    this.dspEnabledLabelElement.htmlFor = 'dspEnabledCheckbox';
    this.dspEnabledLabelElement.textContent = t('settings.dsp.enabled');
    
    this.dspEnabledCheckbox.addEventListener('change', () => {
      this.dspEnabled = this.dspEnabledCheckbox.checked;
      document.dispatchEvent(new CustomEvent('synth:toggleDSP', {
        detail: { enabled: this.dspEnabled }
      }));
    });
    
    enabledRow.appendChild(this.dspEnabledCheckbox);
    enabledRow.appendChild(this.dspEnabledLabelElement);
    section.appendChild(enabledRow);
    
    // Checkbox: Iniciar con audio encendido
    const startRow = document.createElement('div');
    startRow.className = 'settings-row settings-row--checkbox';
    
    this.dspStartEnabledCheckbox = document.createElement('input');
    this.dspStartEnabledCheckbox.type = 'checkbox';
    this.dspStartEnabledCheckbox.id = 'dspStartEnabledCheckbox';
    this.dspStartEnabledCheckbox.className = 'settings-checkbox';
    this.dspStartEnabledCheckbox.checked = this.dspStartEnabled;
    
    this.dspStartEnabledLabelElement = document.createElement('label');
    this.dspStartEnabledLabelElement.className = 'settings-checkbox-label';
    this.dspStartEnabledLabelElement.htmlFor = 'dspStartEnabledCheckbox';
    this.dspStartEnabledLabelElement.textContent = t('settings.dsp.startEnabled');
    
    this.dspStartEnabledCheckbox.addEventListener('change', () => {
      this.dspStartEnabled = this.dspStartEnabledCheckbox.checked;
      localStorage.setItem(STORAGE_KEYS.DSP_START_ENABLED, String(this.dspStartEnabled));
    });
    
    startRow.appendChild(this.dspStartEnabledCheckbox);
    startRow.appendChild(this.dspStartEnabledLabelElement);
    section.appendChild(startRow);
    
    // Escuchar cambios de estado de DSP (desde menú Electron o programático)
    document.addEventListener('synth:dspChanged', (e) => {
      this.dspEnabled = e.detail?.enabled ?? true;
      if (this.dspEnabledCheckbox) {
        this.dspEnabledCheckbox.checked = this.dspEnabled;
      }
    });
    
    return section;
  }
  
  /**
   * Crea el contenido de la pestaña Advanced
   */
  _createAdvancedTabContent() {
    const container = document.createElement('div');
    container.className = 'settings-tab-content';
    container.dataset.tab = 'advanced';
    
    // Optimizaciones de rendimiento (agrupa dormancy + filter bypass + futuras)
    container.appendChild(this._createOptimizationsSection());
    
    // Emulación de voltajes (Synthi 100 Cuenca/Datanomics 1982)
    container.appendChild(this._createVoltageEmulationSection());
    
    // Reset
    container.appendChild(this._createResetSection());
    
    return container;
  }
  
  // ═══════════════════════════════════════════════════════════════════════════
  // PESTAÑA: OSC
  // ═══════════════════════════════════════════════════════════════════════════
  
  /**
   * Crea el contenido de la pestaña OSC
   */
  _createOSCTabContent() {
    const container = document.createElement('div');
    container.className = 'settings-tab-content';
    container.dataset.tab = 'osc';
    
    // Descripción de OSC
    container.appendChild(this._createOSCDescriptionSection());
    
    // Habilitar OSC
    container.appendChild(this._createOSCEnableSection());
    
    // SuperCollider
    container.appendChild(this._createOSCSuperColliderSection());
    
    // Puerto de escucha
    container.appendChild(this._createOSCPortSection());
    
    // Modo de comunicación
    container.appendChild(this._createOSCModeSection());
    
    // Prefijo de direcciones
    container.appendChild(this._createOSCPrefixSection());
    
    // Targets unicast
    container.appendChild(this._createOSCTargetsSection());
    
    // Log flotante
    container.appendChild(this._createOSCLogSection());
    
    return container;
  }
  
  /**
   * Sección: Descripción de OSC
   */
  _createOSCDescriptionSection() {
    const section = document.createElement('section');
    section.className = 'settings-section';
    
    const title = document.createElement('h3');
    title.className = 'settings-section__title';
    title.textContent = t('settings.osc.title');
    section.appendChild(title);
    
    const description = document.createElement('p');
    description.className = 'settings-section__description';
    description.textContent = t('settings.osc.description');
    section.appendChild(description);
    
    // Estado actual
    const statusRow = document.createElement('div');
    statusRow.className = 'settings-row';
    
    const statusLabel = document.createElement('span');
    statusLabel.className = 'settings-row__label';
    statusLabel.textContent = t('settings.osc.status');
    statusRow.appendChild(statusLabel);
    
    const statusValue = document.createElement('span');
    statusValue.className = 'settings-row__value osc-status';
    statusValue.id = 'osc-status-indicator';
    this._updateOSCStatusIndicator(statusValue);
    statusRow.appendChild(statusValue);
    
    section.appendChild(statusRow);
    
    return section;
  }
  
  /**
   * Actualiza el indicador de estado OSC
   */
  async _updateOSCStatusIndicator(element) {
    const isElectron = typeof window.oscAPI !== 'undefined';
    
    if (!isElectron) {
      element.textContent = t('settings.osc.electronOnly');
      element.classList.add('osc-status--disabled');
      return;
    }
    
    try {
      const status = await window.oscAPI.getStatus();
      if (status.running) {
        element.textContent = t('settings.osc.status.running');
        element.classList.remove('osc-status--stopped', 'osc-status--error', 'osc-status--disabled');
        element.classList.add('osc-status--running');
      } else {
        element.textContent = t('settings.osc.status.stopped');
        element.classList.remove('osc-status--running', 'osc-status--error', 'osc-status--disabled');
        element.classList.add('osc-status--stopped');
      }
    } catch (error) {
      element.textContent = t('settings.osc.status.error');
      element.classList.remove('osc-status--running', 'osc-status--stopped', 'osc-status--disabled');
      element.classList.add('osc-status--error');
    }
  }
  
  /**
   * Sección: Habilitar OSC
   */
  _createOSCEnableSection() {
    const section = document.createElement('section');
    section.className = 'settings-section';
    
    const isElectron = typeof window.oscAPI !== 'undefined';
    
    const row = document.createElement('div');
    row.className = 'settings-row';
    
    const label = document.createElement('label');
    label.className = 'settings-row__label';
    label.htmlFor = 'osc-enable-checkbox';
    label.textContent = t('settings.osc.enable');
    row.appendChild(label);
    
    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    checkbox.id = 'osc-enable-checkbox';
    checkbox.className = 'settings-checkbox';
    checkbox.disabled = !isElectron;
    
    // Obtener estado real de OSC al crear (asíncrono)
    if (isElectron && window.oscAPI.getStatus) {
      window.oscAPI.getStatus().then(status => {
        checkbox.checked = status?.running ?? false;
      });
    }
    
    checkbox.addEventListener('change', async () => {
      // Usar el mismo mecanismo centralizado que el quickbar
      document.dispatchEvent(new CustomEvent('osc:toggle'));
    });
    
    // Escuchar cambios desde quickbar para sincronizar
    document.addEventListener('osc:statusChanged', (e) => {
      checkbox.checked = e.detail?.enabled ?? false;
      // Actualizar indicador de estado
      const statusEl = document.getElementById('osc-status-indicator');
      if (statusEl) {
        this._updateOSCStatusIndicator(statusEl);
      }
    });
    
    row.appendChild(checkbox);
    section.appendChild(row);
    
    if (!isElectron) {
      const warning = document.createElement('p');
      warning.className = 'settings-section__warning';
      warning.textContent = t('settings.osc.electronOnly');
      section.appendChild(warning);
    }
    
    return section;
  }
  
  /**
   * Sección: SuperCollider
   */
  _createOSCSuperColliderSection() {
    const section = document.createElement('section');
    section.className = 'settings-section';
    
    const title = document.createElement('h3');
    title.className = 'settings-section__title';
    title.textContent = t('settings.osc.supercollider');
    section.appendChild(title);
    
    const isElectron = typeof window.oscAPI !== 'undefined';
    const sendEnabled = localStorage.getItem(STORAGE_KEYS.OSC_SUPERCOLLIDER_SEND) === 'true';
    const receiveEnabled = localStorage.getItem(STORAGE_KEYS.OSC_SUPERCOLLIDER_RECEIVE) === 'true';
    
    // === Enviar a SC ===
    const sendRow = document.createElement('div');
    sendRow.className = 'settings-row';
    
    const sendLabel = document.createElement('label');
    sendLabel.className = 'settings-row__label';
    sendLabel.htmlFor = 'osc-sc-send-checkbox';
    sendLabel.textContent = t('settings.osc.supercollider.send');
    sendRow.appendChild(sendLabel);
    
    const sendCheckbox = document.createElement('input');
    sendCheckbox.type = 'checkbox';
    sendCheckbox.id = 'osc-sc-send-checkbox';
    sendCheckbox.className = 'settings-checkbox';
    sendCheckbox.checked = sendEnabled;
    sendCheckbox.disabled = !isElectron;
    
    sendCheckbox.addEventListener('change', async () => {
      const enabled = sendCheckbox.checked;
      localStorage.setItem(STORAGE_KEYS.OSC_SUPERCOLLIDER_SEND, enabled);
      document.dispatchEvent(new CustomEvent('synth:settingChanged', {
        detail: { key: 'oscSendToSC', value: enabled }
      }));
      
      const SC_HOST = '127.0.0.1';
      const SC_PORT = parseInt(localStorage.getItem(STORAGE_KEYS.OSC_SUPERCOLLIDER_PORT) || '57120', 10);
      
      if (enabled) {
        await this._addOSCTarget(SC_HOST, SC_PORT);
      } else {
        await this._removeOSCTarget(SC_HOST, SC_PORT);
      }
      
      // Refrescar lista de targets si está visible
      const targetsList = document.getElementById('osc-targets-list');
      if (targetsList) {
        this._loadOSCTargets(targetsList);
      }
    });
    
    sendRow.appendChild(sendCheckbox);
    section.appendChild(sendRow);
    
    // Campo para puerto de SC
    const portRow = document.createElement('div');
    portRow.className = 'settings-row';
    portRow.style.marginLeft = '20px';
    portRow.style.marginTop = '8px';
    
    const portLabel = document.createElement('label');
    portLabel.className = 'settings-row__label';
    portLabel.htmlFor = 'osc-sc-port-input';
    portLabel.textContent = t('settings.osc.supercollider.port', 'Puerto SC');
    portLabel.style.minWidth = '80px';
    portRow.appendChild(portLabel);
    
    const scPort = localStorage.getItem(STORAGE_KEYS.OSC_SUPERCOLLIDER_PORT) || '57120';
    const portInput = document.createElement('input');
    portInput.type = 'number';
    portInput.id = 'osc-sc-port-input';
    portInput.className = 'settings-input';
    portInput.value = scPort;
    portInput.min = '1024';
    portInput.max = '65535';
    portInput.style.width = '80px';
    portInput.disabled = !isElectron;
    
    portInput.addEventListener('change', async () => {
      const port = parseInt(portInput.value, 10);
      if (port >= 1024 && port <= 65535) {
        const oldPort = parseInt(localStorage.getItem(STORAGE_KEYS.OSC_SUPERCOLLIDER_PORT) || '57120', 10);
        localStorage.setItem(STORAGE_KEYS.OSC_SUPERCOLLIDER_PORT, port.toString());
        
        // Si está activo el envío a SC, actualizar target
        if (sendCheckbox.checked) {
          await this._removeOSCTarget('127.0.0.1', oldPort);
          await this._addOSCTarget('127.0.0.1', port);
          
          const targetsList = document.getElementById('osc-targets-list');
          if (targetsList) {
            this._loadOSCTargets(targetsList);
          }
        }
      } else {
        portInput.value = scPort;
      }
    });
    
    portRow.appendChild(portInput);
    section.appendChild(portRow);
    
    const sendDesc = document.createElement('p');
    sendDesc.className = 'settings-section__description';
    sendDesc.textContent = t('settings.osc.supercollider.send.description');
    section.appendChild(sendDesc);
    
    // === Recibir de SC ===
    const receiveRow = document.createElement('div');
    receiveRow.className = 'settings-row';
    
    const receiveLabel = document.createElement('label');
    receiveLabel.className = 'settings-row__label';
    receiveLabel.htmlFor = 'osc-sc-receive-checkbox';
    receiveLabel.textContent = t('settings.osc.supercollider.receive');
    receiveRow.appendChild(receiveLabel);
    
    const receiveCheckbox = document.createElement('input');
    receiveCheckbox.type = 'checkbox';
    receiveCheckbox.id = 'osc-sc-receive-checkbox';
    receiveCheckbox.className = 'settings-checkbox';
    receiveCheckbox.checked = receiveEnabled;
    receiveCheckbox.disabled = !isElectron;
    
    receiveCheckbox.addEventListener('change', () => {
      localStorage.setItem(STORAGE_KEYS.OSC_SUPERCOLLIDER_RECEIVE, receiveCheckbox.checked);
      document.dispatchEvent(new CustomEvent('synth:settingChanged', {
        detail: { key: 'oscReceiveFromSC', value: receiveCheckbox.checked }
      }));
      // La recepción ya funciona vía multicast, solo guardamos la preferencia
      // para futura configuración (ej: filtrar mensajes de SC)
    });
    
    receiveRow.appendChild(receiveCheckbox);
    section.appendChild(receiveRow);
    
    const receiveDesc = document.createElement('p');
    receiveDesc.className = 'settings-section__description';
    receiveDesc.textContent = t('settings.osc.supercollider.receive.description');
    section.appendChild(receiveDesc);
    
    return section;
  }
  
  /**
   * Sección: Puerto de escucha OSC
   */
  _createOSCPortSection() {
    const section = document.createElement('section');
    section.className = 'settings-section';
    
    const title = document.createElement('h3');
    title.className = 'settings-section__title';
    title.textContent = t('settings.osc.port', 'Puerto de escucha');
    section.appendChild(title);
    
    const description = document.createElement('p');
    description.className = 'settings-section__description';
    description.textContent = t('settings.osc.port.description', 'Puerto UDP donde SynthiGME recibe mensajes OSC. Cambiar si otro programa (ej: SuperCollider) usa el puerto por defecto.');
    section.appendChild(description);
    
    const isElectron = typeof window.oscAPI !== 'undefined';
    const currentPort = localStorage.getItem(STORAGE_KEYS.OSC_PORT) || '57121';
    
    const row = document.createElement('div');
    row.className = 'settings-row';
    
    const input = document.createElement('input');
    input.type = 'number';
    input.id = 'osc-port-input';
    input.className = 'settings-input';
    input.value = currentPort;
    input.min = '1024';
    input.max = '65535';
    input.placeholder = '57121';
    input.disabled = !isElectron;
    input.style.width = '100px';
    
    input.addEventListener('change', () => {
      const port = parseInt(input.value, 10);
      if (port >= 1024 && port <= 65535) {
        localStorage.setItem(STORAGE_KEYS.OSC_PORT, port.toString());
      } else {
        input.value = currentPort;
      }
    });
    
    const label = document.createElement('span');
    label.className = 'settings-label';
    label.textContent = t('settings.osc.port.note', '(Requiere reiniciar OSC)');
    label.style.marginLeft = '10px';
    label.style.opacity = '0.7';
    label.style.fontSize = '0.9em';
    
    row.appendChild(input);
    row.appendChild(label);
    section.appendChild(row);
    
    return section;
  }
  
  /**
   * Sección: Modo de comunicación OSC
   */
  _createOSCModeSection() {
    const section = document.createElement('section');
    section.className = 'settings-section';
    
    const title = document.createElement('h3');
    title.className = 'settings-section__title';
    title.textContent = t('settings.osc.mode');
    section.appendChild(title);
    
    const isElectron = typeof window.oscAPI !== 'undefined';
    const currentMode = localStorage.getItem(STORAGE_KEYS.OSC_MODE) || 'peer';
    
    const modes = [
      { value: 'peer', label: t('settings.osc.mode.peer') },
      { value: 'master', label: t('settings.osc.mode.master') },
      { value: 'slave', label: t('settings.osc.mode.slave') }
    ];
    
    modes.forEach(mode => {
      const row = document.createElement('div');
      row.className = 'settings-row';
      
      const radio = document.createElement('input');
      radio.type = 'radio';
      radio.name = 'osc-mode';
      radio.id = `osc-mode-${mode.value}`;
      radio.value = mode.value;
      radio.checked = currentMode === mode.value;
      radio.disabled = !isElectron;
      
      radio.addEventListener('change', () => {
        localStorage.setItem(STORAGE_KEYS.OSC_MODE, mode.value);
      });
      
      const label = document.createElement('label');
      label.htmlFor = radio.id;
      label.textContent = mode.label;
      
      row.appendChild(radio);
      row.appendChild(label);
      section.appendChild(row);
    });
    
    return section;
  }
  
  /**
   * Sección: Prefijo de direcciones OSC
   */
  _createOSCPrefixSection() {
    const section = document.createElement('section');
    section.className = 'settings-section';
    
    const title = document.createElement('h3');
    title.className = 'settings-section__title';
    title.textContent = t('settings.osc.prefix');
    section.appendChild(title);
    
    const description = document.createElement('p');
    description.className = 'settings-section__description';
    description.textContent = t('settings.osc.prefix.description');
    section.appendChild(description);
    
    const isElectron = typeof window.oscAPI !== 'undefined';
    const currentPrefix = localStorage.getItem(STORAGE_KEYS.OSC_PREFIX) || 'SynthiGME';
    
    const row = document.createElement('div');
    row.className = 'settings-row';
    
    const input = document.createElement('input');
    input.type = 'text';
    input.id = 'osc-prefix-input';
    input.className = 'settings-input';
    input.value = currentPrefix;
    input.placeholder = 'SynthiGME';
    input.disabled = !isElectron;
    
    input.addEventListener('change', () => {
      let prefix = input.value.trim();
      // Asegurar que empiece y termine con /
      if (!prefix.startsWith('/')) prefix = '/' + prefix;
      if (!prefix.endsWith('/')) prefix = prefix + '/';
      input.value = prefix;
      localStorage.setItem(STORAGE_KEYS.OSC_PREFIX, prefix);
    });
    
    row.appendChild(input);
    section.appendChild(row);
    
    return section;
  }
  
  /**
   * Sección: Targets unicast
   */
  _createOSCTargetsSection() {
    const section = document.createElement('section');
    section.className = 'settings-section';
    
    const title = document.createElement('h3');
    title.className = 'settings-section__title';
    title.textContent = t('settings.osc.targets');
    section.appendChild(title);
    
    const description = document.createElement('p');
    description.className = 'settings-section__description';
    description.textContent = t('settings.osc.targets.description');
    section.appendChild(description);
    
    const isElectron = typeof window.oscAPI !== 'undefined';
    
    // Lista de targets
    const targetsList = document.createElement('div');
    targetsList.className = 'osc-targets-list';
    targetsList.id = 'osc-targets-list';
    section.appendChild(targetsList);
    
    // Cargar targets existentes
    this._loadOSCTargets(targetsList);
    
    // Formulario para añadir nuevo target
    const addForm = document.createElement('div');
    addForm.className = 'osc-targets-add';
    
    const ipInput = document.createElement('input');
    ipInput.type = 'text';
    ipInput.className = 'settings-input osc-targets-add__ip';
    ipInput.placeholder = t('settings.osc.targets.ip');
    ipInput.disabled = !isElectron;
    
    const portInput = document.createElement('input');
    portInput.type = 'number';
    portInput.className = 'settings-input osc-targets-add__port';
    portInput.placeholder = t('settings.osc.targets.port');
    portInput.value = '57120';
    portInput.min = '1';
    portInput.max = '65535';
    portInput.disabled = !isElectron;
    
    const addButton = document.createElement('button');
    addButton.type = 'button';
    addButton.className = 'settings-button';
    addButton.textContent = t('settings.osc.targets.add');
    addButton.disabled = !isElectron;
    
    addButton.addEventListener('click', async () => {
      const ip = ipInput.value.trim();
      const port = parseInt(portInput.value, 10);
      
      if (ip && port > 0 && port <= 65535) {
        await this._addOSCTarget(ip, port);
        ipInput.value = '';
        this._loadOSCTargets(targetsList);
      }
    });
    
    addForm.appendChild(ipInput);
    addForm.appendChild(portInput);
    addForm.appendChild(addButton);
    section.appendChild(addForm);
    
    return section;
  }
  
  /**
   * Carga los targets OSC desde localStorage y la API
   */
  async _loadOSCTargets(container) {
    container.innerHTML = '';
    
    const isElectron = typeof window.oscAPI !== 'undefined';
    if (!isElectron) return;
    
    try {
      const targets = await window.oscAPI.getTargets();
      
      targets.forEach(target => {
        const row = document.createElement('div');
        row.className = 'osc-target-row';
        
        const address = document.createElement('span');
        address.className = 'osc-target-row__address';
        address.textContent = `${target.ip}:${target.port}`;
        row.appendChild(address);
        
        const removeBtn = document.createElement('button');
        removeBtn.type = 'button';
        removeBtn.className = 'settings-button settings-button--danger';
        removeBtn.textContent = t('settings.osc.targets.remove');
        removeBtn.addEventListener('click', async () => {
          await this._removeOSCTarget(target.ip, target.port);
          this._loadOSCTargets(container);
        });
        row.appendChild(removeBtn);
        
        container.appendChild(row);
      });
    } catch (error) {
      console.error('Error loading OSC targets:', error);
    }
  }
  
  /**
   * Añade un target unicast OSC
   */
  async _addOSCTarget(ip, port) {
    if (typeof window.oscAPI === 'undefined') return;
    
    try {
      await window.oscAPI.addTarget(ip, port);
      
      // Guardar en localStorage para persistencia
      const targets = JSON.parse(localStorage.getItem(STORAGE_KEYS.OSC_UNICAST_TARGETS) || '[]');
      if (!targets.some(t => t.ip === ip && t.port === port)) {
        targets.push({ ip, port });
        localStorage.setItem(STORAGE_KEYS.OSC_UNICAST_TARGETS, JSON.stringify(targets));
      }
    } catch (error) {
      console.error('Error adding OSC target:', error);
    }
  }
  
  /**
   * Elimina un target unicast OSC
   */
  async _removeOSCTarget(ip, port) {
    if (typeof window.oscAPI === 'undefined') return;
    
    try {
      await window.oscAPI.removeTarget(ip, port);
      
      // Actualizar localStorage
      const targets = JSON.parse(localStorage.getItem(STORAGE_KEYS.OSC_UNICAST_TARGETS) || '[]');
      const filtered = targets.filter(t => !(t.ip === ip && t.port === port));
      localStorage.setItem(STORAGE_KEYS.OSC_UNICAST_TARGETS, JSON.stringify(filtered));
    } catch (error) {
      console.error('Error removing OSC target:', error);
    }
  }
  
  /**
   * Sección: Log flotante de OSC
   */
  _createOSCLogSection() {
    const section = document.createElement('section');
    section.className = 'settings-section';
    
    const title = document.createElement('h3');
    title.className = 'settings-section__title';
    title.textContent = t('settings.osc.log');
    section.appendChild(title);
    
    const isElectron = typeof window.oscAPI !== 'undefined';
    const showLog = localStorage.getItem(STORAGE_KEYS.OSC_LOG_VISIBLE) === 'true';
    
    const row = document.createElement('div');
    row.className = 'settings-row';
    
    const label = document.createElement('label');
    label.className = 'settings-row__label';
    label.htmlFor = 'osc-log-checkbox';
    label.textContent = t('settings.osc.log.show');
    row.appendChild(label);
    
    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    checkbox.id = 'osc-log-checkbox';
    checkbox.className = 'settings-checkbox';
    checkbox.checked = showLog;
    checkbox.disabled = !isElectron;
    
    checkbox.addEventListener('change', () => {
      localStorage.setItem(STORAGE_KEYS.OSC_LOG_VISIBLE, checkbox.checked);
      document.dispatchEvent(new CustomEvent('synth:settingChanged', {
        detail: { key: 'oscLogVisible', value: checkbox.checked }
      }));
      // Emitir evento para que el log window responda
      // La ventana solo se mostrará si OSC está activo (controlado en oscLogWindow)
      window.dispatchEvent(new CustomEvent('osc:log-visibility', { 
        detail: { visible: checkbox.checked } 
      }));
    });
    
    row.appendChild(checkbox);
    section.appendChild(row);
    
    return section;
  }
  
  // ═══════════════════════════════════════════════════════════════════════════
  // PESTAÑA: MIDI
  // ═══════════════════════════════════════════════════════════════════════════
  
  /**
   * Crea el contenido de la pestaña MIDI
   */
  _createMIDITabContent() {
    const container = document.createElement('div');
    container.className = 'settings-tab-content';
    container.dataset.tab = 'midi';
    
    // ── 1. Descripción ──
    container.appendChild(this._createMIDIDescriptionSection());
    
    // ── 2. Dispositivos detectados ──
    container.appendChild(this._createMIDIDevicesSection());
    
    // ── 3. Tabla de mappings ──
    container.appendChild(this._createMIDIMappingsSection());
    
    // ── 4. Acciones (importar/exportar/borrar) ──
    container.appendChild(this._createMIDIActionsSection());
    
    return container;
  }

  /**
   * Sección descriptiva del MIDI
   */
  _createMIDIDescriptionSection() {
    const section = document.createElement('div');
    section.className = 'settings-section';
    
    if (!midiAccess.supported) {
      section.innerHTML = `
        <p class="settings-section__description settings-section__description--warning">
          ${t('midi.notSupported')}
        </p>
      `;
      return section;
    }
    
    section.innerHTML = `
      <p class="settings-section__description">
        ${t('settings.midi.description')}
      </p>
    `;
    return section;
  }

  /**
   * Sección de dispositivos MIDI detectados
   */
  _createMIDIDevicesSection() {
    const section = document.createElement('div');
    section.className = 'settings-section';
    
    const title = document.createElement('h3');
    title.className = 'settings-section__title';
    title.textContent = t('settings.midi.devices');
    section.appendChild(title);
    
    const devicesList = document.createElement('div');
    devicesList.className = 'midi-devices-list';
    devicesList.id = 'midi-devices-list';
    section.appendChild(devicesList);
    
    this._updateMIDIDevicesList(devicesList);
    
    // Auto-actualizar al conectar/desconectar dispositivos
    document.addEventListener('midi:statusChanged', () => {
      const list = document.getElementById('midi-devices-list');
      if (list) this._updateMIDIDevicesList(list);
    });
    
    return section;
  }

  /**
   * Actualiza la lista de dispositivos MIDI en la UI.
   */
  _updateMIDIDevicesList(container) {
    const inputs = midiAccess.getInputs();
    
    if (inputs.length === 0) {
      container.innerHTML = `<div class="settings-row"><span class="settings-row__label settings-row__label--dimmed">${t('settings.midi.noDevices')}</span></div>`;
      return;
    }
    
    container.innerHTML = '';
    inputs.forEach(device => {
      const row = document.createElement('div');
      row.className = 'settings-row';
      
      const nameEl = document.createElement('span');
      nameEl.className = 'settings-row__label';
      nameEl.textContent = device.name;
      
      const stateEl = document.createElement('span');
      stateEl.className = `midi-device-state midi-device-state--${device.state}`;
      stateEl.textContent = device.state === 'connected' ? '●' : '○';
      stateEl.title = device.state;
      
      row.appendChild(stateEl);
      row.appendChild(nameEl);
      
      if (device.manufacturer) {
        const mfgEl = document.createElement('span');
        mfgEl.className = 'settings-row__label settings-row__label--dimmed';
        mfgEl.textContent = device.manufacturer;
        mfgEl.style.marginLeft = 'auto';
        row.appendChild(mfgEl);
      }
      
      container.appendChild(row);
    });
  }

  /**
   * Sección de tabla de mappings MIDI activos
   */
  _createMIDIMappingsSection() {
    const section = document.createElement('div');
    section.className = 'settings-section';
    
    const title = document.createElement('h3');
    title.className = 'settings-section__title';
    title.textContent = t('settings.midi.mappings');
    section.appendChild(title);
    
    const table = document.createElement('div');
    table.className = 'midi-mappings-table';
    table.id = 'midi-mappings-table';
    section.appendChild(table);
    
    this._updateMIDIMappingsTable(table);
    
    // Auto-actualizar cuando cambian los mappings
    document.addEventListener('midi:mappingChanged', () => {
      const tbl = document.getElementById('midi-mappings-table');
      if (tbl) this._updateMIDIMappingsTable(tbl);
    });
    document.addEventListener('midi:learnComplete', () => {
      const tbl = document.getElementById('midi-mappings-table');
      if (tbl) this._updateMIDIMappingsTable(tbl);
    });
    
    return section;
  }

  /**
   * Actualiza la tabla de mappings MIDI.
   */
  _updateMIDIMappingsTable(container) {
    const mappings = midiLearnManager.getAllMappings();
    
    if (mappings.length === 0) {
      container.innerHTML = `<div class="settings-row"><span class="settings-row__label settings-row__label--dimmed">${t('settings.midi.noMappings')}</span></div>`;
      return;
    }
    
    container.innerHTML = '';
    
    mappings.forEach(mapping => {
      const row = document.createElement('div');
      row.className = 'settings-row midi-mapping-row';
      
      // Origen MIDI
      const sourceEl = document.createElement('span');
      sourceEl.className = 'midi-mapping__source';
      sourceEl.textContent = midiLearnManager._formatMIDISource(mapping);
      
      // Flecha
      const arrowEl = document.createElement('span');
      arrowEl.className = 'midi-mapping__arrow';
      arrowEl.textContent = '→';
      
      // Destino (control del synth)
      const targetEl = document.createElement('span');
      targetEl.className = 'midi-mapping__target';
      targetEl.textContent = mapping.target.label || mapping.target.moduleId;
      
      // Dispositivo
      const deviceEl = document.createElement('span');
      deviceEl.className = 'midi-mapping__device settings-row__label--dimmed';
      deviceEl.textContent = mapping.deviceName;
      
      // Botón eliminar
      const deleteBtn = document.createElement('button');
      deleteBtn.className = 'midi-mapping__delete';
      deleteBtn.textContent = '✕';
      deleteBtn.title = t('settings.midi.removeMapping');
      deleteBtn.addEventListener('click', () => {
        midiLearnManager.removeMappingByKey(mapping.midiKey);
      });
      
      row.appendChild(sourceEl);
      row.appendChild(arrowEl);
      row.appendChild(targetEl);
      row.appendChild(deviceEl);
      row.appendChild(deleteBtn);
      container.appendChild(row);
    });
  }

  /**
   * Sección de acciones MIDI (exportar, importar, borrar)
   */
  _createMIDIActionsSection() {
    const section = document.createElement('div');
    section.className = 'settings-section';
    
    const row = document.createElement('div');
    row.className = 'settings-row';
    row.style.gap = '8px';
    row.style.flexWrap = 'wrap';
    
    // Exportar
    const exportBtn = document.createElement('button');
    exportBtn.className = 'settings-btn';
    exportBtn.textContent = t('settings.midi.export');
    exportBtn.addEventListener('click', () => {
      midiLearnManager.downloadMappings();
      showToast(t('settings.midi.exported'));
    });
    
    // Importar
    const importBtn = document.createElement('button');
    importBtn.className = 'settings-btn';
    importBtn.textContent = t('settings.midi.import');
    importBtn.addEventListener('click', async () => {
      const result = await midiLearnManager.uploadMappings();
      if (result.success) {
        showToast(t('settings.midi.imported', { count: result.count }));
      } else {
        showToast(result.error || 'Error', 'error');
      }
    });
    
    // Borrar todos
    const clearBtn = document.createElement('button');
    clearBtn.className = 'settings-btn settings-btn--danger';
    clearBtn.textContent = t('settings.midi.clearAll');
    clearBtn.addEventListener('click', () => {
      if (midiLearnManager.mappingCount === 0) return;
      const dialog = new ConfirmDialog({
        message: t('settings.midi.clearConfirm'),
        onConfirm: () => {
          midiLearnManager.clearAllMappings();
          showToast(t('settings.midi.cleared'));
        }
      });
      dialog.show();
    });
    
    row.appendChild(exportBtn);
    row.appendChild(importBtn);
    row.appendChild(clearBtn);
    section.appendChild(row);
    
    return section;
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // PESTAÑA: ACERCA DE
  // ═══════════════════════════════════════════════════════════════════════════
  
  /**
   * Crea el contenido de la pestaña Acerca de
   */
  _createAboutTabContent() {
    const container = document.createElement('div');
    container.className = 'settings-tab-content';
    container.dataset.tab = 'about';
    
    // Descripción del proyecto
    container.appendChild(this._createAboutDescriptionSection());
    
    // Escribir al autor, sin cuenta de GitHub ni de Telegram
    if (CORREO) container.appendChild(this._createAboutFeedbackSection(CORREO));
    
    // Información del proyecto (versión, autor, licencia)
    container.appendChild(this._createAboutInfoSection());
    
    // Enlaces
    container.appendChild(this._createAboutLinksSection());
    
    // Créditos
    container.appendChild(this._createAboutCreditsSection());
    
    // Financiación pública
    container.appendChild(this._createAboutFundingSection());
    
    return container;
  }
  
  /**
   * Crea la sección de descripción del proyecto
   */
  _createAboutDescriptionSection() {
    const section = document.createElement('div');
    section.className = 'settings-section';
    
    const title = document.createElement('h3');
    title.className = 'settings-section__title';
    title.textContent = 'SynthiGME-web';
    
    const desc = document.createElement('p');
    desc.className = 'settings-section__description settings-about__description';
    desc.textContent = t('settings.about.description');
    this.aboutDescElement = desc;
    
    section.appendChild(title);
    section.appendChild(desc);
    
    return section;
  }
  
  /**
   * Crea la sección para escribir un correo. La dirección va a la vista: en un ordenador sin
   * programa de correo, el enlace no abre nada y hay que poder copiarla.
   */
  _createAboutFeedbackSection(correo) {
    this._correo = correo;
    const section = document.createElement('div');
    section.className = 'settings-section';
    
    this.aboutFeedbackTitleElement = document.createElement('h3');
    this.aboutFeedbackTitleElement.className = 'settings-section__title';
    
    this.aboutFeedbackDescElement = document.createElement('p');
    this.aboutFeedbackDescElement.className = 'settings-section__description';
    
    this.aboutFeedbackLinkElement = document.createElement('a');
    this.aboutFeedbackLinkElement.className = 'settings-button settings-about__correo';
    
    const direccion = document.createElement('p');
    direccion.className = 'settings-about__direccion';
    direccion.textContent = correo;
    
    section.append(this.aboutFeedbackTitleElement, this.aboutFeedbackDescElement,
      this.aboutFeedbackLinkElement, direccion);
    this._pintarCorreo();
    return section;
  }
  
  /** Textos de la sección del correo, y el mensaje ya empezado con la versión y el navegador */
  _pintarCorreo() {
    if (!this.aboutFeedbackLinkElement) return;
    this.aboutFeedbackTitleElement.textContent = t('settings.about.feedback');
    this.aboutFeedbackDescElement.textContent = t('settings.about.feedback.description');
    this.aboutFeedbackLinkElement.textContent = t('settings.about.feedback.button');
    const cuerpo = `\r\n\r\n---\r\nSynthiGME-web ${window.__synthBuildVersion || ''}\r\n${navigator.userAgent}`;
    this.aboutFeedbackLinkElement.href =
      `mailto:${this._correo}?subject=${encodeURIComponent('SynthiGME-web')}&body=${encodeURIComponent(cuerpo)}`;
  }
  
  /**
   * Crea la sección de información del proyecto
   */
  _createAboutInfoSection() {
    const section = document.createElement('div');
    section.className = 'settings-section';
    
    const title = document.createElement('h3');
    title.className = 'settings-section__title';
    title.textContent = t('settings.about.info');
    this.aboutInfoTitleElement = title;
    
    const infoList = document.createElement('dl');
    infoList.className = 'settings-about__info-list';
    
    // Versión
    const versionDt = document.createElement('dt');
    versionDt.textContent = t('settings.about.version');
    this.aboutVersionLabelElement = versionDt;
    const versionDd = document.createElement('dd');
    versionDd.textContent = window.__synthBuildVersion || '0.0.1';
    infoList.appendChild(versionDt);
    infoList.appendChild(versionDd);
    
    // Autor
    const authorDt = document.createElement('dt');
    authorDt.textContent = t('settings.about.author');
    this.aboutAuthorLabelElement = authorDt;
    const authorDd = document.createElement('dd');
    authorDd.textContent = 'Carlos Arturo Guerra Parra';
    infoList.appendChild(authorDt);
    infoList.appendChild(authorDd);
    
    // Licencia
    const licenseDt = document.createElement('dt');
    licenseDt.textContent = t('settings.about.license');
    this.aboutLicenseLabelElement = licenseDt;
    const licenseDd = document.createElement('dd');
    licenseDd.textContent = 'GNU GPL v3';
    infoList.appendChild(licenseDt);
    infoList.appendChild(licenseDd);
    
    section.appendChild(title);
    section.appendChild(infoList);
    
    return section;
  }
  
  /**
   * Crea la sección de enlaces
   */
  _createAboutLinksSection() {
    const section = document.createElement('div');
    section.className = 'settings-section';
    
    const title = document.createElement('h3');
    title.className = 'settings-section__title';
    title.textContent = t('settings.about.links');
    this.aboutLinksTitleElement = title;
    
    const linksList = document.createElement('ul');
    linksList.className = 'settings-about__links-list';
    
    // Repositorio GitHub
    const repoLi = document.createElement('li');
    const repoLink = document.createElement('a');
    repoLink.href = 'https://github.com/mesjetiu/SynthiGME-web';
    repoLink.target = '_blank';
    repoLink.rel = 'noopener noreferrer';
    repoLink.textContent = t('settings.about.repository');
    this.aboutRepoLinkElement = repoLink;
    repoLi.appendChild(repoLink);
    linksList.appendChild(repoLi);
    
    // Reportar problema / Contacto (GitHub Issues)
    const issuesLi = document.createElement('li');
    const issuesLink = document.createElement('a');
    issuesLink.href = 'https://github.com/mesjetiu/SynthiGME-web/issues';
    issuesLink.target = '_blank';
    issuesLink.rel = 'noopener noreferrer';
    issuesLink.textContent = t('settings.about.issues');
    this.aboutIssuesLinkElement = issuesLink;
    issuesLi.appendChild(issuesLink);
    linksList.appendChild(issuesLi);
    
    // Grupo Telegram
    const telegramLi = document.createElement('li');
    const telegramLink = document.createElement('a');
    telegramLink.href = 'https://t.me/synthigme';
    telegramLink.target = '_blank';
    telegramLink.rel = 'noopener noreferrer';
    telegramLink.textContent = t('settings.about.telegram');
    this.aboutTelegramLinkElement = telegramLink;
    telegramLi.appendChild(telegramLink);
    linksList.appendChild(telegramLi);
    
    // Fuzzy Gab
    const fuzzyLi = document.createElement('li');
    const fuzzyLink = document.createElement('a');
    fuzzyLink.href = 'https://fuzzygab.uclm.es/';
    fuzzyLink.target = '_blank';
    fuzzyLink.rel = 'noopener noreferrer';
    fuzzyLink.textContent = 'Fuzzy Gab';
    fuzzyLi.appendChild(fuzzyLink);
    linksList.appendChild(fuzzyLi);
    
    // Proyecto original (SuperCollider)
    const originalLi = document.createElement('li');
    const originalLink = document.createElement('a');
    originalLink.href = 'https://github.com/mesjetiu/SynthiGME';
    originalLink.target = '_blank';
    originalLink.rel = 'noopener noreferrer';
    originalLink.textContent = t('settings.about.originalProject');
    this.aboutOriginalLinkElement = originalLink;
    originalLi.appendChild(originalLink);
    linksList.appendChild(originalLi);
    
    section.appendChild(title);
    section.appendChild(linksList);
    
    return section;
  }
  
  /**
   * Crea la sección de créditos
   */
  _createAboutCreditsSection() {
    const section = document.createElement('div');
    section.className = 'settings-section';
    
    const title = document.createElement('h3');
    title.className = 'settings-section__title';
    title.textContent = t('settings.about.credits');
    this.aboutCreditsTitleElement = title;
    
    const creditsList = document.createElement('ul');
    creditsList.className = 'settings-about__credits-list';
    
    // Desarrollo e interfaz
    const devLi = document.createElement('li');
    const devLabel = document.createElement('span');
    devLabel.className = 'settings-about__credit-label';
    devLabel.textContent = t('settings.about.credits.development');
    this.aboutDevelopmentLabelElement = devLabel;
    const devValue = document.createElement('span');
    devValue.textContent = 'Carlos Arturo Guerra Parra (Fuzzy Gab)';
    devLi.appendChild(devLabel);
    devLi.appendChild(devValue);
    creditsList.appendChild(devLi);
    
    // Iconos de la app: Sylvia Molina Muro
    const iconsLi = document.createElement('li');
    const iconsLabel = document.createElement('span');
    iconsLabel.className = 'settings-about__credit-label';
    iconsLabel.textContent = t('settings.about.credits.appIcons');
    this.aboutAppIconsLabelElement = iconsLabel;
    const iconsValue = document.createElement('span');
    iconsValue.textContent = 'Sylvia Molina Muro (Fuzzy Gab)';
    iconsLi.appendChild(iconsLabel);
    iconsLi.appendChild(iconsValue);
    creditsList.appendChild(iconsLi);
    
    // Iconos de UI: Tabler Icons
    const tablerLi = document.createElement('li');
    const tablerLabel = document.createElement('span');
    tablerLabel.className = 'settings-about__credit-label';
    tablerLabel.textContent = t('settings.about.credits.uiIcons');
    this.aboutUiIconsLabelElement = tablerLabel;
    const tablerLink = document.createElement('a');
    tablerLink.href = 'https://tabler.io/icons';
    tablerLink.target = '_blank';
    tablerLink.rel = 'noopener noreferrer';
    tablerLink.textContent = 'Tabler Icons (MIT)';
    tablerLi.appendChild(tablerLabel);
    tablerLi.appendChild(tablerLink);
    creditsList.appendChild(tablerLi);
    
    // Inspiración: EMS Synthi 100
    const inspirationLi = document.createElement('li');
    const inspirationLabel = document.createElement('span');
    inspirationLabel.className = 'settings-about__credit-label';
    inspirationLabel.textContent = t('settings.about.credits.inspiration');
    this.aboutInspirationLabelElement = inspirationLabel;
    const inspirationValue = document.createElement('span');
    inspirationValue.textContent = 'EMS Synthi 100 – Gabinete de Música Electroacústica de Cuenca';
    inspirationLi.appendChild(inspirationLabel);
    inspirationLi.appendChild(inspirationValue);
    creditsList.appendChild(inspirationLi);
    
    section.appendChild(title);
    section.appendChild(creditsList);
    
    return section;
  }
  
  /**
   * Crea la sección de financiación pública
   */
  _createAboutFundingSection() {
    const section = document.createElement('div');
    section.className = 'settings-section';
    
    const title = document.createElement('h3');
    title.className = 'settings-section__title';
    title.textContent = t('settings.about.funding');
    this.aboutFundingTitleElement = title;
    
    const desc = document.createElement('p');
    desc.className = 'settings-section__description';
    desc.textContent = t('settings.about.funding.description');
    this.aboutFundingDescElement = desc;
    
    const logosContainer = document.createElement('div');
    logosContainer.className = 'settings-about__funding-logos';
    
    const fundingImg = document.createElement('img');
    fundingImg.src = './assets/icons/funding/funding-logos.jpg';
    fundingImg.alt = 'Cofinanciado por la Unión Europea, Ministerio de Hacienda y Función Pública, Fondos Europeos, Castilla-La Mancha';
    fundingImg.className = 'settings-about__funding-img';
    
    const uclmImg = document.createElement('img');
    uclmImg.src = './assets/icons/funding/uclm-fuzzygab.jpg';
    uclmImg.alt = 'Universidad de Castilla-La Mancha (UCLM) – Fuzzy Gab';
    uclmImg.className = 'settings-about__funding-img';
    
    logosContainer.appendChild(fundingImg);
    logosContainer.appendChild(uclmImg);
    
    section.appendChild(title);
    section.appendChild(desc);
    section.appendChild(logosContainer);
    
    return section;
  }
  
  /**
   * Crea la sección de selección de idioma
   */
  _createLanguageSection() {
    const section = document.createElement('div');
    section.className = 'settings-section';
    
    this.languageTitleElement = document.createElement('h3');
    this.languageTitleElement.className = 'settings-section__title';
    this.languageTitleElement.textContent = t('settings.language');
    
    const selectWrapper = document.createElement('div');
    selectWrapper.className = 'settings-select-wrapper';
    
    this.languageSelect = document.createElement('select');
    this.languageSelect.className = 'settings-select';
    this.languageSelect.id = 'languageSelect';
    
    // Opciones de idioma
    const locales = getSupportedLocales();
    const currentLocale = getLocale();
    
    locales.forEach(lang => {
      const option = document.createElement('option');
      option.value = lang;
      option.textContent = t(`settings.language.${lang}`);
      option.selected = lang === currentLocale;
      this.languageSelect.appendChild(option);
    });
    
    this.languageSelect.addEventListener('change', async () => {
      const newLang = this.languageSelect.value;
      await setLocale(newLang);
    });
    
    selectWrapper.appendChild(this.languageSelect);
    section.appendChild(this.languageTitleElement);
    section.appendChild(selectWrapper);
    
    return section;
  }
  
  /**
   * Crea la sección de escala de renderizado
   * Usa dropdown + checkbox "recordar" en lugar de botones
   */
  _createResolutionSection() {
    const section = document.createElement('div');
    section.className = 'settings-section';
    
    this.resolutionTitleElement = document.createElement('h3');
    this.resolutionTitleElement.className = 'settings-section__title';
    this.resolutionTitleElement.textContent = t('settings.scale');
    
    this.resolutionDescElement = document.createElement('p');
    this.resolutionDescElement.className = 'settings-section__description';
    this.resolutionDescElement.textContent = t('settings.scale.description');
    
    // Fila con dropdown de escala
    const scaleRow = document.createElement('div');
    scaleRow.className = 'settings-row settings-row--select';
    
    this.resolutionSelectLabelElement = document.createElement('label');
    this.resolutionSelectLabelElement.className = 'settings-row__label';
    this.resolutionSelectLabelElement.textContent = t('settings.scale.current');
    this.resolutionSelectLabelElement.setAttribute('for', 'resolutionSelect');
    
    this.resolutionSelect = document.createElement('select');
    this.resolutionSelect.id = 'resolutionSelect';
    this.resolutionSelect.className = 'settings-select';
    
    this.resolutionFactors.forEach(factor => {
      const option = document.createElement('option');
      option.value = factor;
      option.textContent = `${factor}×`;
      if (factor === this.currentResolution) {
        option.selected = true;
      }
      this.resolutionSelect.appendChild(option);
    });
    
    this.resolutionSelect.addEventListener('change', () => {
      const factor = parseFloat(this.resolutionSelect.value);
      this._setResolution(factor);
    });
    
    scaleRow.appendChild(this.resolutionSelectLabelElement);
    scaleRow.appendChild(this.resolutionSelect);
    
    // Checkbox "Recordar para próximos reinicios"
    const rememberRow = document.createElement('div');
    rememberRow.className = 'settings-row settings-row--checkbox';
    
    this.rememberResolutionCheckbox = document.createElement('input');
    this.rememberResolutionCheckbox.type = 'checkbox';
    this.rememberResolutionCheckbox.id = 'rememberResolutionCheckbox';
    this.rememberResolutionCheckbox.className = 'settings-checkbox';
    this.rememberResolutionCheckbox.checked = this.rememberResolution;
    
    this.rememberResolutionLabelElement = document.createElement('label');
    this.rememberResolutionLabelElement.className = 'settings-checkbox-label';
    this.rememberResolutionLabelElement.setAttribute('for', 'rememberResolutionCheckbox');
    this.rememberResolutionLabelElement.textContent = t('settings.scale.remember');
    
    this.rememberResolutionCheckbox.addEventListener('change', () => {
      this.rememberResolution = this.rememberResolutionCheckbox.checked;
      localStorage.setItem(STORAGE_KEYS.REMEMBER_RESOLUTION, String(this.rememberResolution));
      // Si se activa "recordar", guardar la escala actual
      if (this.rememberResolution) {
        localStorage.setItem(STORAGE_KEYS.RESOLUTION, String(this.currentResolution));
      }
    });
    
    rememberRow.appendChild(this.rememberResolutionCheckbox);
    rememberRow.appendChild(this.rememberResolutionLabelElement);
    
    section.appendChild(this.resolutionTitleElement);
    section.appendChild(this.resolutionDescElement);
    section.appendChild(scaleRow);
    section.appendChild(rememberRow);
    
    return section;
  }
  
  /**
   * Crea la sección de visualización de pines inactivos
   * @returns {HTMLElement}
   */
  _createInactivePinsSection() {
    const section = document.createElement('div');
    section.className = 'settings-section';
    
    this.inactivePinsTitleElement = document.createElement('h3');
    this.inactivePinsTitleElement.className = 'settings-section__title';
    this.inactivePinsTitleElement.textContent = t('settings.display.inactivePins');
    section.appendChild(this.inactivePinsTitleElement);
    
    this.inactivePinsDescElement = document.createElement('p');
    this.inactivePinsDescElement.className = 'settings-section__description';
    this.inactivePinsDescElement.textContent = t('settings.display.inactivePins.description');
    section.appendChild(this.inactivePinsDescElement);
    
    // ─────────────────────────────────────────────────────────────────────
    // Checkbox para mostrar/ocultar pines inactivos
    // ─────────────────────────────────────────────────────────────────────
    const row = document.createElement('div');
    row.className = 'settings-row settings-row--checkbox';
    
    this.inactivePinsCheckbox = document.createElement('input');
    this.inactivePinsCheckbox.type = 'checkbox';
    this.inactivePinsCheckbox.id = 'inactivePinsCheckbox';
    this.inactivePinsCheckbox.className = 'settings-checkbox';
    
    // Cargar preferencia guardada (por defecto false = atenuados)
    const savedPref = localStorage.getItem(STORAGE_KEYS.SHOW_INACTIVE_PINS);
    this.showInactivePins = savedPref === 'true';
    this.inactivePinsCheckbox.checked = this.showInactivePins;
    
    this.inactivePinsLabelElement = document.createElement('label');
    this.inactivePinsLabelElement.className = 'settings-checkbox-label';
    this.inactivePinsLabelElement.htmlFor = 'inactivePinsCheckbox';
    this.inactivePinsLabelElement.textContent = t('settings.display.inactivePins.show');
    
    this.inactivePinsCheckbox.addEventListener('change', () => {
      this._setShowInactivePins(this.inactivePinsCheckbox.checked);
    });
    
    row.appendChild(this.inactivePinsCheckbox);
    row.appendChild(this.inactivePinsLabelElement);
    section.appendChild(row);
    
    return section;
  }
  
  /**
   * Establece si se muestran los pines inactivos
   * @param {boolean} show
   */
  _setShowInactivePins(show) {
    this.showInactivePins = show;
    localStorage.setItem(STORAGE_KEYS.SHOW_INACTIVE_PINS, String(show));
    
    // Notificar mediante evento para actualizar en caliente
    document.dispatchEvent(new CustomEvent('synth:showInactivePinsChange', { 
      detail: { show } 
    }));
  }
  
  /**
   * Obtiene si se muestran los pines inactivos
   * @returns {boolean}
   */
  getShowInactivePins() {
    return this.showInactivePins;
  }
  
  /**
   * Crea la sección de rasterización adaptativa (nitidez de zoom)
   * @returns {HTMLElement}
   */
  _createSharpRasterizeSection() {
    const section = document.createElement('div');
    section.className = 'settings-section';
    
    this.sharpRasterizeTitleElement = document.createElement('h3');
    this.sharpRasterizeTitleElement.className = 'settings-section__title';
    this.sharpRasterizeTitleElement.textContent = t('settings.display.sharpRasterize');
    section.appendChild(this.sharpRasterizeTitleElement);
    
    this.sharpRasterizeDescElement = document.createElement('p');
    this.sharpRasterizeDescElement.className = 'settings-section__description';
    this.sharpRasterizeDescElement.textContent = t('settings.display.sharpRasterize.description');
    section.appendChild(this.sharpRasterizeDescElement);
    
    // ─────────────────────────────────────────────────────────────────────
    // Checkbox para activar/desactivar rasterización adaptativa
    // ─────────────────────────────────────────────────────────────────────
    const row = document.createElement('div');
    row.className = 'settings-row settings-row--checkbox';
    
    this.sharpRasterizeCheckbox = document.createElement('input');
    this.sharpRasterizeCheckbox.type = 'checkbox';
    this.sharpRasterizeCheckbox.id = 'sharpRasterizeCheckbox';
    this.sharpRasterizeCheckbox.className = 'settings-checkbox';
    
    // Por defecto desactivado — el usuario activa si desea nitidez tras zoom
    const savedPref = localStorage.getItem(STORAGE_KEYS.SHARP_RASTERIZE_ENABLED);
    this.sharpRasterizeEnabled = savedPref === 'true';
    this.sharpRasterizeCheckbox.checked = this.sharpRasterizeEnabled;
    
    this.sharpRasterizeLabelElement = document.createElement('label');
    this.sharpRasterizeLabelElement.className = 'settings-checkbox-label';
    this.sharpRasterizeLabelElement.htmlFor = 'sharpRasterizeCheckbox';
    this.sharpRasterizeLabelElement.textContent = t('settings.display.sharpRasterize.enable');
    
    this.sharpRasterizeCheckbox.addEventListener('change', () => {
      this._setSharpRasterize(this.sharpRasterizeCheckbox.checked);
    });
    
    row.appendChild(this.sharpRasterizeCheckbox);
    row.appendChild(this.sharpRasterizeLabelElement);
    section.appendChild(row);
    
    return section;
  }
  
  /**
   * Establece si la rasterización adaptativa está activa
   * @param {boolean} enabled
   */
  _setSharpRasterize(enabled) {
    this.sharpRasterizeEnabled = enabled;
    localStorage.setItem(STORAGE_KEYS.SHARP_RASTERIZE_ENABLED, String(enabled));
    
    document.dispatchEvent(new CustomEvent('synth:sharpRasterizeChange', { 
      detail: { enabled } 
    }));
  }
  
  /**
   * Crea la sección de formato del display del secuenciador (decimal / hex)
   * @returns {HTMLElement}
   */
  _createSeqDisplayFormatSection() {
    const section = document.createElement('div');
    section.className = 'settings-section';
    
    this.seqDisplayFormatTitleElement = document.createElement('h3');
    this.seqDisplayFormatTitleElement.className = 'settings-section__title';
    this.seqDisplayFormatTitleElement.textContent = t('settings.display.seqDisplayFormat');
    section.appendChild(this.seqDisplayFormatTitleElement);
    
    this.seqDisplayFormatDescElement = document.createElement('p');
    this.seqDisplayFormatDescElement.className = 'settings-section__description';
    this.seqDisplayFormatDescElement.textContent = t('settings.display.seqDisplayFormat.description');
    section.appendChild(this.seqDisplayFormatDescElement);
    
    const row = document.createElement('div');
    row.className = 'settings-row settings-row--radio';
    
    const savedFormat = localStorage.getItem(STORAGE_KEYS.SEQUENCER_DISPLAY_FORMAT) || 'decimal';
    
    for (const fmt of ['decimal', 'hex']) {
      const label = document.createElement('label');
      label.className = 'settings-radio-label';
      
      const radio = document.createElement('input');
      radio.type = 'radio';
      radio.name = 'seqDisplayFormat';
      radio.value = fmt;
      radio.className = 'settings-radio';
      radio.checked = savedFormat === fmt;
      
      radio.addEventListener('change', () => {
        if (radio.checked) this._setSeqDisplayFormat(fmt);
      });
      
      const span = document.createElement('span');
      span.textContent = t(`settings.display.seqDisplayFormat.${fmt}`);
      
      label.appendChild(radio);
      label.appendChild(span);
      row.appendChild(label);
    }
    
    section.appendChild(row);
    return section;
  }
  
  /**
   * Establece el formato del display del secuenciador
   * @param {'decimal'|'hex'} format
   */
  _setSeqDisplayFormat(format) {
    localStorage.setItem(STORAGE_KEYS.SEQUENCER_DISPLAY_FORMAT, format);
    document.dispatchEvent(new CustomEvent('synth:seqDisplayFormatChange', {
      detail: { format }
    }));
  }
  
  /**
   * Crea la sección de interacción táctil (multitouch, pan con un dedo)
   * @returns {HTMLElement}
   */
  _createTouchInteractionSection() {
    const section = document.createElement('div');
    section.className = 'settings-section';
    
    this.touchInteractionTitleElement = document.createElement('h3');
    this.touchInteractionTitleElement.className = 'settings-section__title';
    this.touchInteractionTitleElement.textContent = t('settings.display.touchInteraction');
    section.appendChild(this.touchInteractionTitleElement);
    
    this.touchInteractionDescElement = document.createElement('p');
    this.touchInteractionDescElement.className = 'settings-section__description';
    this.touchInteractionDescElement.textContent = t('settings.display.touchInteraction.description');
    section.appendChild(this.touchInteractionDescElement);
    
    // ─────────────────────────────────────────────────────────────────────
    // Checkbox: Pan con un dedo (activado por defecto)
    // ─────────────────────────────────────────────────────────────────────
    const panRow = document.createElement('div');
    panRow.className = 'settings-row settings-row--checkbox';
    
    this.singleFingerPanCheckbox = document.createElement('input');
    this.singleFingerPanCheckbox.type = 'checkbox';
    this.singleFingerPanCheckbox.id = 'singleFingerPanCheckbox';
    this.singleFingerPanCheckbox.className = 'settings-checkbox';
    
    const savedPan = localStorage.getItem(STORAGE_KEYS.SINGLE_FINGER_PAN);
    this.singleFingerPanEnabled = savedPan !== 'false'; // true por defecto
    this.singleFingerPanCheckbox.checked = this.singleFingerPanEnabled;
    
    this.singleFingerPanLabelElement = document.createElement('label');
    this.singleFingerPanLabelElement.className = 'settings-checkbox-label';
    this.singleFingerPanLabelElement.htmlFor = 'singleFingerPanCheckbox';
    this.singleFingerPanLabelElement.textContent = t('settings.display.touchInteraction.singleFingerPan');
    
    this.singleFingerPanCheckbox.addEventListener('change', () => {
      this._setSingleFingerPan(this.singleFingerPanCheckbox.checked);
    });
    
    panRow.appendChild(this.singleFingerPanCheckbox);
    panRow.appendChild(this.singleFingerPanLabelElement);
    section.appendChild(panRow);
    
    // Descripción del pan con un dedo
    const panDesc = document.createElement('p');
    panDesc.className = 'settings-section__description settings-section__description--sub';
    panDesc.textContent = t('settings.display.touchInteraction.singleFingerPan.description');
    section.appendChild(panDesc);
    
    // ─────────────────────────────────────────────────────────────────────
    // Checkbox: Multitouch en controles (desactivado por defecto)
    // ─────────────────────────────────────────────────────────────────────
    const mtRow = document.createElement('div');
    mtRow.className = 'settings-row settings-row--checkbox';
    
    this.multitouchControlsCheckbox = document.createElement('input');
    this.multitouchControlsCheckbox.type = 'checkbox';
    this.multitouchControlsCheckbox.id = 'multitouchControlsCheckbox';
    this.multitouchControlsCheckbox.className = 'settings-checkbox';
    
    const savedMt = localStorage.getItem(STORAGE_KEYS.MULTITOUCH_CONTROLS);
    this.multitouchControlsEnabled = savedMt === 'true'; // false por defecto
    this.multitouchControlsCheckbox.checked = this.multitouchControlsEnabled;
    
    this.multitouchControlsLabelElement = document.createElement('label');
    this.multitouchControlsLabelElement.className = 'settings-checkbox-label';
    this.multitouchControlsLabelElement.htmlFor = 'multitouchControlsCheckbox';
    this.multitouchControlsLabelElement.textContent = t('settings.display.touchInteraction.multitouch');
    
    this.multitouchControlsCheckbox.addEventListener('change', () => {
      this._setMultitouchControls(this.multitouchControlsCheckbox.checked);
    });
    
    mtRow.appendChild(this.multitouchControlsCheckbox);
    mtRow.appendChild(this.multitouchControlsLabelElement);
    section.appendChild(mtRow);
    
    // Descripción del multitouch
    const mtDesc = document.createElement('p');
    mtDesc.className = 'settings-section__description settings-section__description--sub';
    mtDesc.textContent = t('settings.display.touchInteraction.multitouch.description');
    section.appendChild(mtDesc);
    
    return section;
  }
  
  /**
   * Establece si el pan con un dedo está activo
   * @param {boolean} enabled
   */
  _setSingleFingerPan(enabled) {
    this.singleFingerPanEnabled = enabled;
    localStorage.setItem(STORAGE_KEYS.SINGLE_FINGER_PAN, String(enabled));
    
    document.dispatchEvent(new CustomEvent('synth:singleFingerPanChange', { 
      detail: { enabled } 
    }));
  }
  
  /**
   * Establece si el multitouch de controles está activo
   * @param {boolean} enabled
   */
  _setMultitouchControls(enabled) {
    this.multitouchControlsEnabled = enabled;
    localStorage.setItem(STORAGE_KEYS.MULTITOUCH_CONTROLS, String(enabled));
    
    document.dispatchEvent(new CustomEvent('synth:multitouchControlsChange', { 
      detail: { enabled } 
    }));
  }
  
  /**
   * Crea la sección de disposición visual (paneles flotantes + vista del canvas)
   * @returns {HTMLElement}
   */
  _createPipSection() {
    const section = document.createElement('div');
    section.className = 'settings-section';
    
    this.pipTitleElement = document.createElement('h3');
    this.pipTitleElement.className = 'settings-section__title';
    this.pipTitleElement.textContent = t('settings.display.pip');
    section.appendChild(this.pipTitleElement);
    
    this.pipDescElement = document.createElement('p');
    this.pipDescElement.className = 'settings-section__description';
    this.pipDescElement.textContent = t('settings.display.pip.description');
    section.appendChild(this.pipDescElement);
    
    // ─────────────────────────────────────────────────────────────────────
    // Checkbox para recordar disposición visual entre sesiones
    // (paneles flotantes + posición del canvas)
    // ─────────────────────────────────────────────────────────────────────
    const row = document.createElement('div');
    row.className = 'settings-row settings-row--checkbox';
    
    this.pipRememberCheckbox = document.createElement('input');
    this.pipRememberCheckbox.type = 'checkbox';
    this.pipRememberCheckbox.id = 'pipRememberCheckbox';
    this.pipRememberCheckbox.className = 'settings-checkbox';
    
    // Cargar preferencia guardada (por defecto false = no recordar)
    const savedPref = localStorage.getItem(STORAGE_KEYS.REMEMBER_VISUAL_LAYOUT);
    this.rememberPips = savedPref === 'true';
    this.pipRememberCheckbox.checked = this.rememberPips;
    
    this.pipRememberLabelElement = document.createElement('label');
    this.pipRememberLabelElement.className = 'settings-checkbox-label';
    this.pipRememberLabelElement.htmlFor = 'pipRememberCheckbox';
    this.pipRememberLabelElement.textContent = t('settings.display.pip.remember');
    
    this.pipRememberCheckbox.addEventListener('change', () => {
      this._setRememberPips(this.pipRememberCheckbox.checked);
    });
    
    row.appendChild(this.pipRememberCheckbox);
    row.appendChild(this.pipRememberLabelElement);
    section.appendChild(row);
    
    return section;
  }
  
  /**
   * Establece si se recuerda la disposición visual entre sesiones
   * (paneles flotantes + posición del canvas)
   * @param {boolean} remember
   */
  _setRememberPips(remember) {
    this.rememberPips = remember;
    localStorage.setItem(STORAGE_KEYS.REMEMBER_VISUAL_LAYOUT, String(remember));
    document.dispatchEvent(new CustomEvent('synth:settingChanged', {
      detail: { key: 'rememberVisualLayout', value: remember }
    }));
    
    // Si se desactiva, limpiar estado guardado de ambos
    if (!remember) {
      localStorage.removeItem(STORAGE_KEYS.PIP_STATE);
      localStorage.removeItem(STORAGE_KEYS.VIEWPORT_STATE);
      localStorage.removeItem(STORAGE_KEYS.KEYBOARD_STATE);
    }
  }

  /**
   * Crea la sección de información de parámetros (tooltips)
   * @returns {HTMLElement}
   */
  _createParamInfoSection() {
    const section = document.createElement('div');
    section.className = 'settings-section';
    
    this.paramInfoTitleElement = document.createElement('h3');
    this.paramInfoTitleElement.className = 'settings-section__title';
    this.paramInfoTitleElement.textContent = t('settings.display.paramInfo');
    section.appendChild(this.paramInfoTitleElement);
    
    this.paramInfoDescElement = document.createElement('p');
    this.paramInfoDescElement.className = 'settings-section__description';
    this.paramInfoDescElement.textContent = t('settings.display.paramInfo.description');
    section.appendChild(this.paramInfoDescElement);
    
    // ─────────────────────────────────────────────────────────────────────
    // Checkbox para mostrar valores de voltaje
    // ─────────────────────────────────────────────────────────────────────
    const voltageRow = document.createElement('div');
    voltageRow.className = 'settings-row settings-row--checkbox';
    
    this.tooltipVoltageCheckbox = document.createElement('input');
    this.tooltipVoltageCheckbox.type = 'checkbox';
    this.tooltipVoltageCheckbox.id = 'tooltipVoltageCheckbox';
    this.tooltipVoltageCheckbox.className = 'settings-checkbox';
    
    // Cargar preferencia guardada (por defecto true)
    const savedVoltage = localStorage.getItem(STORAGE_KEYS.TOOLTIP_SHOW_VOLTAGE);
    this.showTooltipVoltage = savedVoltage !== 'false';
    this.tooltipVoltageCheckbox.checked = this.showTooltipVoltage;
    
    this.tooltipVoltageLabelElement = document.createElement('label');
    this.tooltipVoltageLabelElement.className = 'settings-checkbox-label';
    this.tooltipVoltageLabelElement.htmlFor = 'tooltipVoltageCheckbox';
    this.tooltipVoltageLabelElement.textContent = t('settings.display.paramInfo.voltage');
    
    this.tooltipVoltageCheckbox.addEventListener('change', () => {
      this.showTooltipVoltage = this.tooltipVoltageCheckbox.checked;
      localStorage.setItem(STORAGE_KEYS.TOOLTIP_SHOW_VOLTAGE, String(this.showTooltipVoltage));
      document.dispatchEvent(new CustomEvent('synth:settingChanged', {
        detail: { key: 'tooltipShowVoltage', value: this.showTooltipVoltage }
      }));
    });
    
    voltageRow.appendChild(this.tooltipVoltageCheckbox);
    voltageRow.appendChild(this.tooltipVoltageLabelElement);
    section.appendChild(voltageRow);
    
    // ─────────────────────────────────────────────────────────────────────
    // Checkbox para mostrar valores de audio
    // ─────────────────────────────────────────────────────────────────────
    const audioRow = document.createElement('div');
    audioRow.className = 'settings-row settings-row--checkbox';
    
    this.tooltipAudioCheckbox = document.createElement('input');
    this.tooltipAudioCheckbox.type = 'checkbox';
    this.tooltipAudioCheckbox.id = 'tooltipAudioCheckbox';
    this.tooltipAudioCheckbox.className = 'settings-checkbox';
    
    // Cargar preferencia guardada (por defecto true)
    const savedAudio = localStorage.getItem(STORAGE_KEYS.TOOLTIP_SHOW_AUDIO_VALUES);
    this.showTooltipAudio = savedAudio !== 'false';
    this.tooltipAudioCheckbox.checked = this.showTooltipAudio;
    
    this.tooltipAudioLabelElement = document.createElement('label');
    this.tooltipAudioLabelElement.className = 'settings-checkbox-label';
    this.tooltipAudioLabelElement.htmlFor = 'tooltipAudioCheckbox';
    this.tooltipAudioLabelElement.textContent = t('settings.display.paramInfo.audio');
    
    this.tooltipAudioCheckbox.addEventListener('change', () => {
      this.showTooltipAudio = this.tooltipAudioCheckbox.checked;
      localStorage.setItem(STORAGE_KEYS.TOOLTIP_SHOW_AUDIO_VALUES, String(this.showTooltipAudio));
      document.dispatchEvent(new CustomEvent('synth:settingChanged', {
        detail: { key: 'tooltipShowAudioValues', value: this.showTooltipAudio }
      }));
    });
    
    audioRow.appendChild(this.tooltipAudioCheckbox);
    audioRow.appendChild(this.tooltipAudioLabelElement);
    section.appendChild(audioRow);
    
    return section;
  }
  
  /**
   * Crea la sección de efecto glow (halo brillante en controles).
   * Permite elegir entre presets de intensidad o desactivar.
   * @returns {HTMLElement}
   */
  _createGlowSection() {
    const section = document.createElement('div');
    section.className = 'settings-section';
    
    this.glowTitleElement = document.createElement('h3');
    this.glowTitleElement.className = 'settings-section__title';
    this.glowTitleElement.textContent = t('settings.display.glow');
    section.appendChild(this.glowTitleElement);
    
    this.glowDescElement = document.createElement('p');
    this.glowDescElement.className = 'settings-section__description';
    this.glowDescElement.textContent = t('settings.display.glow.description');
    section.appendChild(this.glowDescElement);
    
    // ─────────────────────────────────────────────────────────────────────
    // Selector de preset de glow (radio buttons)
    // ─────────────────────────────────────────────────────────────────────
    const currentPreset = getGlowPreset();
    const presets = getGlowPresetIds();
    
    this._glowRadios = {};
    
    for (const presetId of presets) {
      const row = document.createElement('div');
      row.className = 'settings-row settings-row--checkbox';
      
      const radio = document.createElement('input');
      radio.type = 'radio';
      radio.name = 'glowPreset';
      radio.id = `glowPreset-${presetId}`;
      radio.value = presetId;
      radio.className = 'settings-checkbox';
      radio.checked = presetId === currentPreset;
      
      const label = document.createElement('label');
      label.className = 'settings-checkbox-label';
      label.htmlFor = `glowPreset-${presetId}`;
      label.textContent = t(`settings.display.glow.${presetId}`);
      
      radio.addEventListener('change', () => {
        if (radio.checked) {
          setGlowPreset(presetId);
        }
      });
      
      this._glowRadios[presetId] = radio;
      
      row.appendChild(radio);
      row.appendChild(label);
      section.appendChild(row);
    }
    
    return section;
  }
  
  /**
   * Crea la sección de resaltado de flujo de señal.
   * Permite activar/desactivar el modo sin tecla modificadora.
   * @returns {HTMLElement}
   */
  _createSignalFlowSection() {
    const section = document.createElement('div');
    section.className = 'settings-section';
    
    this.signalFlowTitleElement = document.createElement('h3');
    this.signalFlowTitleElement.className = 'settings-section__title';
    this.signalFlowTitleElement.textContent = t('settings.signalFlow');
    section.appendChild(this.signalFlowTitleElement);
    
    this.signalFlowDescElement = document.createElement('p');
    this.signalFlowDescElement.className = 'settings-section__description';
    this.signalFlowDescElement.textContent = t('settings.signalFlow.description');
    section.appendChild(this.signalFlowDescElement);
    
    // ─────────────────────────────────────────────────────────────────────
    // Checkbox: activar/desactivar flujo de señal
    // ─────────────────────────────────────────────────────────────────────
    const enabledRow = document.createElement('div');
    enabledRow.className = 'settings-row settings-row--checkbox';
    
    this.signalFlowEnabledCheckbox = document.createElement('input');
    this.signalFlowEnabledCheckbox.type = 'checkbox';
    this.signalFlowEnabledCheckbox.id = 'signalFlowEnabled';
    this.signalFlowEnabledCheckbox.className = 'settings-checkbox';
    
    const savedEnabled = localStorage.getItem(STORAGE_KEYS.SIGNAL_FLOW_ENABLED);
    this.signalFlowEnabledCheckbox.checked = savedEnabled !== 'false'; // true por defecto
    
    const enabledLabel = document.createElement('label');
    enabledLabel.className = 'settings-checkbox-label';
    enabledLabel.htmlFor = 'signalFlowEnabled';
    enabledLabel.textContent = t('settings.signalFlow.enabled');
    
    this.signalFlowEnabledCheckbox.addEventListener('change', () => {
      const enabled = this.signalFlowEnabledCheckbox.checked;
      localStorage.setItem(STORAGE_KEYS.SIGNAL_FLOW_ENABLED, String(enabled));
      // Habilitar/deshabilitar la opción subordinada
      this.signalFlowNoModifierCheckbox.disabled = !enabled;
      document.dispatchEvent(new CustomEvent('synth:signalFlowEnabledChanged', {
        detail: { enabled }
      }));
    });
    
    enabledRow.appendChild(this.signalFlowEnabledCheckbox);
    enabledRow.appendChild(enabledLabel);
    section.appendChild(enabledRow);
    
    // ─────────────────────────────────────────────────────────────────────
    // Checkbox: activar sin tecla modificadora (subordinado, indentado)
    // ─────────────────────────────────────────────────────────────────────
    const noModifierRow = document.createElement('div');
    noModifierRow.className = 'settings-row settings-row--checkbox settings-row--indent';
    
    this.signalFlowNoModifierCheckbox = document.createElement('input');
    this.signalFlowNoModifierCheckbox.type = 'checkbox';
    this.signalFlowNoModifierCheckbox.id = 'signalFlowNoModifier';
    this.signalFlowNoModifierCheckbox.className = 'settings-checkbox';
    
    // Por defecto: sin modificador (tanto en desktop como móvil)
    const savedRequireModifier = localStorage.getItem(STORAGE_KEYS.SIGNAL_FLOW_REQUIRE_MODIFIER);
    const requireModifier = savedRequireModifier === 'true'; // false por defecto
    this.signalFlowNoModifierCheckbox.checked = !requireModifier;
    
    // Deshabilitado si el flujo de señal está desactivado
    this.signalFlowNoModifierCheckbox.disabled = !this.signalFlowEnabledCheckbox.checked;
    
    const noModifierLabel = document.createElement('label');
    noModifierLabel.className = 'settings-checkbox-label';
    noModifierLabel.htmlFor = 'signalFlowNoModifier';
    noModifierLabel.textContent = t('settings.signalFlow.noModifier');
    
    this.signalFlowNoModifierCheckbox.addEventListener('change', () => {
      const noModifier = this.signalFlowNoModifierCheckbox.checked;
      localStorage.setItem(STORAGE_KEYS.SIGNAL_FLOW_REQUIRE_MODIFIER, String(!noModifier));
      document.dispatchEvent(new CustomEvent('synth:signalFlowModeChanged', {
        detail: { requireModifier: !noModifier }
      }));
    });
    
    noModifierRow.appendChild(this.signalFlowNoModifierCheckbox);
    noModifierRow.appendChild(noModifierLabel);
    section.appendChild(noModifierRow);
    
    return section;
  }
  
  /**
   * Crea la sección de respuesta de faders de salida.
   * Permite elegir entre respuesta logarítmica (auténtica) o lineal (más fácil).
   * @returns {HTMLElement}
   */
  _createFaderResponseSection() {
    const section = document.createElement('div');
    section.className = 'settings-section';
    
    this.faderResponseTitleElement = document.createElement('h3');
    this.faderResponseTitleElement.className = 'settings-section__title';
    this.faderResponseTitleElement.textContent = t('settings.display.faderResponse');
    section.appendChild(this.faderResponseTitleElement);
    
    this.faderResponseDescElement = document.createElement('p');
    this.faderResponseDescElement.className = 'settings-section__description';
    this.faderResponseDescElement.textContent = t('settings.display.faderResponse.description');
    section.appendChild(this.faderResponseDescElement);
    
    // ─────────────────────────────────────────────────────────────────────
    // Checkbox para respuesta lineal de faders
    // ─────────────────────────────────────────────────────────────────────
    const linearRow = document.createElement('div');
    linearRow.className = 'settings-row settings-row--checkbox';
    
    this.faderLinearCheckbox = document.createElement('input');
    this.faderLinearCheckbox.type = 'checkbox';
    this.faderLinearCheckbox.id = 'faderLinearCheckbox';
    this.faderLinearCheckbox.className = 'settings-checkbox';
    
    // Cargar preferencia guardada (por defecto true = lineal activado)
    const savedLinear = localStorage.getItem(STORAGE_KEYS.FADER_LINEAR_RESPONSE);
    this.faderLinearResponse = savedLinear === null ? true : savedLinear === 'true';
    this.faderLinearCheckbox.checked = this.faderLinearResponse;
    
    this.faderLinearLabelElement = document.createElement('label');
    this.faderLinearLabelElement.className = 'settings-checkbox-label';
    this.faderLinearLabelElement.htmlFor = 'faderLinearCheckbox';
    this.faderLinearLabelElement.textContent = t('settings.display.faderResponse.linear');
    
    this.faderLinearCheckbox.addEventListener('change', () => {
      this.faderLinearResponse = this.faderLinearCheckbox.checked;
      localStorage.setItem(STORAGE_KEYS.FADER_LINEAR_RESPONSE, String(this.faderLinearResponse));
      // Notificar cambio para que los OutputChannels actualicen su comportamiento
      document.dispatchEvent(new CustomEvent('synth:faderResponseChanged', {
        detail: { linear: this.faderLinearResponse }
      }));
    });
    
    linearRow.appendChild(this.faderLinearCheckbox);
    linearRow.appendChild(this.faderLinearLabelElement);
    section.appendChild(linearRow);
    
    return section;
  }
  
  /**
   * Crea la sección de estilo visual de knobs (SVG auténtico vs CSS simplificado).
   * @returns {HTMLElement}
   */
  _createKnobStyleSection() {
    const section = document.createElement('div');
    section.className = 'settings-section';
    
    this.knobStyleTitleElement = document.createElement('h3');
    this.knobStyleTitleElement.className = 'settings-section__title';
    this.knobStyleTitleElement.textContent = t('settings.display.knobStyle');
    section.appendChild(this.knobStyleTitleElement);
    
    this.knobStyleDescElement = document.createElement('p');
    this.knobStyleDescElement.className = 'settings-section__description';
    this.knobStyleDescElement.textContent = t('settings.display.knobStyle.description');
    section.appendChild(this.knobStyleDescElement);
    
    // Radio buttons: SVG (default) vs CSS
    const savedStyle = localStorage.getItem(STORAGE_KEYS.KNOB_STYLE) || 'svg';
    
    const createRadio = (value, labelKey) => {
      const row = document.createElement('div');
      row.className = 'settings-row settings-row--checkbox';
      
      const radio = document.createElement('input');
      radio.type = 'radio';
      radio.name = 'knobStyle';
      radio.id = `knobStyle-${value}`;
      radio.value = value;
      radio.className = 'settings-checkbox';
      radio.checked = savedStyle === value;
      
      const label = document.createElement('label');
      label.className = 'settings-checkbox-label';
      label.htmlFor = `knobStyle-${value}`;
      label.textContent = t(labelKey);
      
      radio.addEventListener('change', () => {
        if (radio.checked) {
          localStorage.setItem(STORAGE_KEYS.KNOB_STYLE, value);
          this._applyKnobStyle(value);
        }
      });
      
      row.appendChild(radio);
      row.appendChild(label);
      return row;
    };
    
    section.appendChild(createRadio('svg', 'settings.display.knobStyle.svg'));
    section.appendChild(createRadio('css', 'settings.display.knobStyle.css'));
    
    // Aplicar estilo guardado al cargar
    this._applyKnobStyle(savedStyle);
    
    return section;
  }
  
  /**
   * Aplica el estilo visual de knobs (SVG auténtico o CSS simplificado).
   * @param {'svg'|'css'} style
   */
  _applyKnobStyle(style) {
    if (style === 'css') {
      document.body.classList.add('knob-style-css');
    } else {
      document.body.classList.remove('knob-style-css');
    }
  }
  
  /**
   * Crea la sección de modo de renderizado (auto / calidad / rendimiento).
   * En modo auto, detecta la GPU y aplica optimizaciones automaticamente.
   * @returns {HTMLElement}
   */
  /**
   * Vista general: el Synthi entero con su mueble (por defecto) o los paneles
   * en plano, como antes; y la inclinación del pupitre en la vista de mueble.
   * @returns {HTMLElement}
   */
  _createVistaGeneralSection() {
    const section = document.createElement('div');
    section.className = 'settings-section';

    this.vistaGeneralTitleElement = document.createElement('h3');
    this.vistaGeneralTitleElement.className = 'settings-section__title';
    this.vistaGeneralTitleElement.textContent = t('settings.display.vistaGeneral');
    section.appendChild(this.vistaGeneralTitleElement);

    this.vistaGeneralDescElement = document.createElement('p');
    this.vistaGeneralDescElement.className = 'settings-section__description';
    this.vistaGeneralDescElement.textContent = t('settings.display.vistaGeneral.description');
    section.appendChild(this.vistaGeneralDescElement);

    // Modo de trabajo: ventanas (PiP) o la vista general con zoom
    // (design/zoom-general/ESTUDIO.md). La inclinación y la luz valen en los
    // dos modos (en el zoom, con todo a la vista, el mueble lleva su
    // perspectiva): solo se esconden en la vista plana.
    this.modoTrabajoTitleElement = document.createElement('h4');
    this.modoTrabajoTitleElement.className = 'settings-row__label';
    this.modoTrabajoTitleElement.textContent = t('settings.display.modoTrabajo');
    section.appendChild(this.modoTrabajoTitleElement);
    this.modoTrabajoDescElement = document.createElement('p');
    this.modoTrabajoDescElement.className = 'settings-section__description';
    this.modoTrabajoDescElement.textContent = t('settings.display.modoTrabajo.description');
    section.appendChild(this.modoTrabajoDescElement);
    this.modoTrabajoLabels = {};
    const sinPerspectiva = () => getVistaGeneral() !== 'mueble';
    const actualizarFilas = () => {
      inclinacionRow.hidden = sinPerspectiva();
      luzRow.hidden = sinPerspectiva();
    };
    for (const valor of MODOS_TRABAJO) {
      const row = document.createElement('div');
      row.className = 'settings-row settings-row--checkbox';
      const radio = document.createElement('input');
      radio.type = 'radio';
      radio.name = 'modoTrabajo';
      radio.id = `modoTrabajo-${valor}`;
      radio.value = valor;
      radio.className = 'settings-checkbox';
      radio.checked = getModoTrabajo() === valor;
      radio.addEventListener('change', () => {
        if (!radio.checked) return;
        setModoTrabajo(valor);
        actualizarFilas();
      });
      const label = document.createElement('label');
      label.className = 'settings-checkbox-label';
      label.htmlFor = radio.id;
      label.textContent = t(`settings.display.modoTrabajo.${valor}`);
      this.modoTrabajoLabels[valor] = label;
      row.append(radio, label);
      section.appendChild(row);
    }

    this.vistaGeneralLabels = {};
    const vista = getVistaGeneral();
    for (const valor of ['mueble', 'plana']) {
      const row = document.createElement('div');
      row.className = 'settings-row settings-row--checkbox';
      const radio = document.createElement('input');
      radio.type = 'radio';
      radio.name = 'vistaGeneral';
      radio.id = `vistaGeneral-${valor}`;
      radio.value = valor;
      radio.className = 'settings-checkbox';
      radio.checked = vista === valor;
      radio.addEventListener('change', () => {
        if (!radio.checked) return;
        setVistaGeneral(valor);
        actualizarFilas();
      });
      const label = document.createElement('label');
      label.className = 'settings-checkbox-label';
      label.htmlFor = radio.id;
      label.textContent = t(`settings.display.vistaGeneral.${valor}`);
      this.vistaGeneralLabels[valor] = label;
      row.append(radio, label);
      section.appendChild(row);
    }

    // Inclinación del pupitre: se aplica al soltar, para no recolocar el
    // mueble en cada paso del deslizador.
    const { min, max, porDefecto } = PROPORCIONES_MUEBLE.inclinacion;
    const inclinacionRow = document.createElement('div');
    inclinacionRow.className = 'settings-row settings-row--rango';
    inclinacionRow.hidden = sinPerspectiva();
    this.inclinacionLabel = document.createElement('label');
    this.inclinacionLabel.htmlFor = 'inclinacionPupitre';
    this.inclinacionLabel.className = 'settings-row__label';
    this.inclinacionLabel.textContent = t('settings.display.inclinacionPupitre');
    const rango = document.createElement('input');
    rango.type = 'range';
    rango.id = 'inclinacionPupitre';
    rango.min = String(min);
    rango.max = String(max);
    rango.step = '1';
    rango.value = String(getInclinacionPupitre());
    const valor = document.createElement('output');
    valor.htmlFor = rango.id;
    valor.className = 'settings-row__valor';
    valor.textContent = `${rango.value}°`;
    rango.addEventListener('input', () => { valor.textContent = `${rango.value}°`; });
    rango.addEventListener('change', () => {
      const g = setInclinacionPupitre(Number(rango.value));
      rango.value = String(g);
      valor.textContent = `${g}°`;
    });
    // La de por defecto, siempre a la vista: de dónde sale, en
    // module_research/mueble/estudio.md, «La inclinación ideal»
    this.inclinacionPorDefecto = document.createElement('span');
    this.inclinacionPorDefecto.className = 'settings-row__defecto';
    this.inclinacionPorDefecto.textContent = t('settings.display.porDefecto', { valor: `${porDefecto}°` });
    inclinacionRow.append(this.inclinacionLabel, rango, valor, this.inclinacionPorDefecto);
    section.appendChild(inclinacionRow);

    // Luz del armario frente al pupitre: se ve mientras se mueve (solo cambia un velo)
    const luz = PROPORCIONES_MUEBLE.luzArmario;
    const luzRow = document.createElement('div');
    luzRow.className = 'settings-row settings-row--rango';
    luzRow.hidden = sinPerspectiva();
    this.luzArmarioLabel = document.createElement('label');
    this.luzArmarioLabel.htmlFor = 'luzArmario';
    this.luzArmarioLabel.className = 'settings-row__label';
    this.luzArmarioLabel.textContent = t('settings.display.luzArmario');
    const rangoLuz = document.createElement('input');
    rangoLuz.type = 'range';
    rangoLuz.id = 'luzArmario';
    rangoLuz.min = String(luz.min);
    rangoLuz.max = String(luz.max);
    rangoLuz.step = '1';
    rangoLuz.value = String(getLuzArmario());
    const valorLuz = document.createElement('output');
    valorLuz.htmlFor = rangoLuz.id;
    valorLuz.className = 'settings-row__valor';
    valorLuz.textContent = `${rangoLuz.value} %`;
    rangoLuz.addEventListener('input', () => {
      const l = setLuzArmario(Number(rangoLuz.value));
      valorLuz.textContent = `${l} %`;
    });
    luzRow.append(this.luzArmarioLabel, rangoLuz, valorLuz);
    section.appendChild(luzRow);

    return section;
  }

  /**
   * Crea la sección de optimizaciones de rendimiento.
   * Agrupa todas las optimizaciones: dormancy, filter bypass, etc.
   * @returns {HTMLElement}
   */
  _createOptimizationsSection() {
    const section = document.createElement('div');
    section.className = 'settings-section';
    
    // ─────────────────────────────────────────────────────────────────────
    // Título y descripción de la sección principal
    // ─────────────────────────────────────────────────────────────────────
    this.optimizationsTitleElement = document.createElement('h3');
    this.optimizationsTitleElement.className = 'settings-section__title';
    this.optimizationsTitleElement.textContent = t('settings.optimizations');
    section.appendChild(this.optimizationsTitleElement);
    
    this.optimizationsDescElement = document.createElement('p');
    this.optimizationsDescElement.className = 'settings-section__description';
    this.optimizationsDescElement.textContent = t('settings.optimizations.description');
    section.appendChild(this.optimizationsDescElement);
    
    // ─────────────────────────────────────────────────────────────────────
    // Checkbox global de debug (afecta a todas las optimizaciones)
    // ─────────────────────────────────────────────────────────────────────
    const debugGlobalRow = document.createElement('div');
    debugGlobalRow.className = 'settings-row settings-row--checkbox';
    
    this.optimizationsDebugCheckbox = document.createElement('input');
    this.optimizationsDebugCheckbox.type = 'checkbox';
    this.optimizationsDebugCheckbox.id = 'optimizationsDebugCheckbox';
    this.optimizationsDebugCheckbox.className = 'settings-checkbox';
    this.optimizationsDebugCheckbox.checked = this.optimizationsDebug;
    
    this.optimizationsDebugLabelElement = document.createElement('label');
    this.optimizationsDebugLabelElement.className = 'settings-checkbox-label';
    this.optimizationsDebugLabelElement.htmlFor = 'optimizationsDebugCheckbox';
    this.optimizationsDebugLabelElement.textContent = t('settings.optimizations.debugGlobal');
    
    this.optimizationsDebugCheckbox.addEventListener('change', () => {
      this._setOptimizationsDebug(this.optimizationsDebugCheckbox.checked);
    });
    
    debugGlobalRow.appendChild(this.optimizationsDebugCheckbox);
    debugGlobalRow.appendChild(this.optimizationsDebugLabelElement);
    section.appendChild(debugGlobalRow);
    
    // ─────────────────────────────────────────────────────────────────────
    // Subsección: Dormancy
    // ─────────────────────────────────────────────────────────────────────
    section.appendChild(this._createDormancySubsection());
    
    // ─────────────────────────────────────────────────────────────────────
    // Subsección: Filter Bypass
    // ─────────────────────────────────────────────────────────────────────
    section.appendChild(this._createFilterBypassSubsection());
    
    // ─────────────────────────────────────────────────────────────────────
    // Subsección: Latency Mode - MOVIDO A Audio Settings Modal
    // ─────────────────────────────────────────────────────────────────────
    // section.appendChild(this._createLatencyModeSubsection());
    
    return section;
  }
  
  /**
   * Crea la subsección de dormancy dentro de optimizaciones.
   * @returns {HTMLElement}
   */
  _createDormancySubsection() {
    const subsection = document.createElement('div');
    subsection.className = 'settings-subsection';
    
    // Título de subsección
    this.dormancyTitleElement = document.createElement('h4');
    this.dormancyTitleElement.className = 'settings-subsection__title';
    this.dormancyTitleElement.textContent = t('settings.dormancy');
    subsection.appendChild(this.dormancyTitleElement);
    
    // Descripción
    this.dormancyDescElement = document.createElement('p');
    this.dormancyDescElement.className = 'settings-subsection__description';
    this.dormancyDescElement.textContent = t('settings.dormancy.description');
    subsection.appendChild(this.dormancyDescElement);
    
    // Checkbox: enabled
    const enabledRow = document.createElement('div');
    enabledRow.className = 'settings-row settings-row--checkbox';
    
    this.dormancyEnabledCheckbox = document.createElement('input');
    this.dormancyEnabledCheckbox.type = 'checkbox';
    this.dormancyEnabledCheckbox.id = 'dormancyEnabledCheckbox';
    this.dormancyEnabledCheckbox.className = 'settings-checkbox';
    this.dormancyEnabledCheckbox.checked = this.dormancyEnabled;
    
    this.dormancyEnabledLabelElement = document.createElement('label');
    this.dormancyEnabledLabelElement.className = 'settings-checkbox-label';
    this.dormancyEnabledLabelElement.htmlFor = 'dormancyEnabledCheckbox';
    this.dormancyEnabledLabelElement.textContent = t('settings.dormancy.enabled');
    
    this.dormancyEnabledCheckbox.addEventListener('change', () => {
      this._setDormancyEnabled(this.dormancyEnabledCheckbox.checked);
    });
    
    enabledRow.appendChild(this.dormancyEnabledCheckbox);
    enabledRow.appendChild(this.dormancyEnabledLabelElement);
    subsection.appendChild(enabledRow);
    
    // Checkbox: debug individual (indentado)
    const debugRow = document.createElement('div');
    debugRow.className = 'settings-row settings-row--checkbox settings-row--indent';
    
    this.dormancyDebugCheckbox = document.createElement('input');
    this.dormancyDebugCheckbox.type = 'checkbox';
    this.dormancyDebugCheckbox.id = 'dormancyDebugCheckbox';
    this.dormancyDebugCheckbox.className = 'settings-checkbox';
    this.dormancyDebugCheckbox.checked = this.dormancyDebug;
    
    this.dormancyDebugLabelElement = document.createElement('label');
    this.dormancyDebugLabelElement.className = 'settings-checkbox-label';
    this.dormancyDebugLabelElement.htmlFor = 'dormancyDebugCheckbox';
    this.dormancyDebugLabelElement.textContent = t('settings.dormancy.debug');
    
    this.dormancyDebugCheckbox.addEventListener('change', () => {
      this._setDormancyDebug(this.dormancyDebugCheckbox.checked);
    });
    
    debugRow.appendChild(this.dormancyDebugCheckbox);
    debugRow.appendChild(this.dormancyDebugLabelElement);
    subsection.appendChild(debugRow);
    
    return subsection;
  }
  
  /**
   * Crea la subsección de filter bypass dentro de optimizaciones.
   * @returns {HTMLElement}
   */
  _createFilterBypassSubsection() {
    const subsection = document.createElement('div');
    subsection.className = 'settings-subsection';
    
    // Título de subsección
    this.filterBypassTitleElement = document.createElement('h4');
    this.filterBypassTitleElement.className = 'settings-subsection__title';
    this.filterBypassTitleElement.textContent = t('settings.filterBypass');
    subsection.appendChild(this.filterBypassTitleElement);
    
    // Descripción
    this.filterBypassDescElement = document.createElement('p');
    this.filterBypassDescElement.className = 'settings-subsection__description';
    this.filterBypassDescElement.textContent = t('settings.filterBypass.description');
    subsection.appendChild(this.filterBypassDescElement);
    
    // Checkbox: enabled
    const enabledRow = document.createElement('div');
    enabledRow.className = 'settings-row settings-row--checkbox';
    
    this.filterBypassEnabledCheckbox = document.createElement('input');
    this.filterBypassEnabledCheckbox.type = 'checkbox';
    this.filterBypassEnabledCheckbox.id = 'filterBypassEnabledCheckbox';
    this.filterBypassEnabledCheckbox.className = 'settings-checkbox';
    this.filterBypassEnabledCheckbox.checked = this.filterBypassEnabled;
    
    this.filterBypassEnabledLabelElement = document.createElement('label');
    this.filterBypassEnabledLabelElement.className = 'settings-checkbox-label';
    this.filterBypassEnabledLabelElement.htmlFor = 'filterBypassEnabledCheckbox';
    this.filterBypassEnabledLabelElement.textContent = t('settings.filterBypass.enabled');
    
    this.filterBypassEnabledCheckbox.addEventListener('change', () => {
      this._setFilterBypassEnabled(this.filterBypassEnabledCheckbox.checked);
    });
    
    enabledRow.appendChild(this.filterBypassEnabledCheckbox);
    enabledRow.appendChild(this.filterBypassEnabledLabelElement);
    subsection.appendChild(enabledRow);
    
    // Checkbox: debug individual (indentado)
    const debugRow = document.createElement('div');
    debugRow.className = 'settings-row settings-row--checkbox settings-row--indent';
    
    this.filterBypassDebugCheckbox = document.createElement('input');
    this.filterBypassDebugCheckbox.type = 'checkbox';
    this.filterBypassDebugCheckbox.id = 'filterBypassDebugCheckbox';
    this.filterBypassDebugCheckbox.className = 'settings-checkbox';
    this.filterBypassDebugCheckbox.checked = this.filterBypassDebug;
    
    this.filterBypassDebugLabelElement = document.createElement('label');
    this.filterBypassDebugLabelElement.className = 'settings-checkbox-label';
    this.filterBypassDebugLabelElement.htmlFor = 'filterBypassDebugCheckbox';
    this.filterBypassDebugLabelElement.textContent = t('settings.filterBypass.debug');
    
    this.filterBypassDebugCheckbox.addEventListener('change', () => {
      this._setFilterBypassDebug(this.filterBypassDebugCheckbox.checked);
    });
    
    debugRow.appendChild(this.filterBypassDebugCheckbox);
    debugRow.appendChild(this.filterBypassDebugLabelElement);
    subsection.appendChild(debugRow);
    
    return subsection;
  }
  
  /**
   * Crea la subsección de latency mode dentro de optimizaciones.
   * @returns {HTMLElement}
   */
  _createLatencyModeSubsection() {
    const subsection = document.createElement('div');
    subsection.className = 'settings-subsection';
    
    // Título de subsección
    this.latencyModeTitleElement = document.createElement('h4');
    this.latencyModeTitleElement.className = 'settings-subsection__title';
    this.latencyModeTitleElement.textContent = t('settings.latencyMode');
    subsection.appendChild(this.latencyModeTitleElement);
    
    // Descripción
    this.latencyModeDescElement = document.createElement('p');
    this.latencyModeDescElement.className = 'settings-subsection__description';
    this.latencyModeDescElement.textContent = t('settings.latencyMode.description');
    subsection.appendChild(this.latencyModeDescElement);
    
    // Selector de modo
    const selectRow = document.createElement('div');
    selectRow.className = 'settings-row';
    
    const selectWrapper = document.createElement('div');
    selectWrapper.className = 'settings-select-wrapper';
    
    this.latencyModeSelect = document.createElement('select');
    this.latencyModeSelect.className = 'settings-select';
    this.latencyModeSelect.id = 'latencyModeSelect';
    
    // Opciones de latencia (de menor a mayor)
    const latencyOptions = [
      { value: 'interactive', label: 'settings.latencyMode.interactive' },
      { value: 'balanced', label: 'settings.latencyMode.balanced' },
      { value: 'playback', label: 'settings.latencyMode.playback' },
      { value: '0.1', label: 'settings.latencyMode.safe' },
      { value: '0.2', label: 'settings.latencyMode.maximum' }
    ];
    
    latencyOptions.forEach(opt => {
      const option = document.createElement('option');
      option.value = opt.value;
      option.textContent = t(opt.label);
      this.latencyModeSelect.appendChild(option);
    });
    
    // Establecer valor actual
    this.latencyModeSelect.value = this.latencyMode;
    
    this.latencyModeSelect.addEventListener('change', () => {
      this._setLatencyMode(this.latencyModeSelect.value);
    });
    
    selectWrapper.appendChild(this.latencyModeSelect);
    selectRow.appendChild(selectWrapper);
    subsection.appendChild(selectRow);
    
    return subsection;
  }
  
  /**
   * Establece el modo de latencia.
   * Muestra mensaje informando que el cambio se aplicará al reiniciar.
   * @param {string} mode - 'interactive', 'balanced', 'playback', etc.
   */
  _setLatencyMode(mode) {
    const oldMode = this.latencyMode;
    if (mode === oldMode) return;
    
    this.latencyMode = mode;
    localStorage.setItem(STORAGE_KEYS.LATENCY_MODE, mode);
    
    // Mostrar toast informativo - el cambio se aplicará al reiniciar la app
    showToast(t('settings.latencyMode.restartRequired'), 3000);
  }
  
  /**
   * Establece el debug global de optimizaciones
   * @param {boolean} enabled
   */
  _setOptimizationsDebug(enabled) {
    this.optimizationsDebug = enabled;
    localStorage.setItem(STORAGE_KEYS.OPTIMIZATIONS_DEBUG, String(enabled));
    
    // Notificar mediante evento
    document.dispatchEvent(new CustomEvent('synth:optimizationsDebugChange', { 
      detail: { enabled } 
    }));
  }
  
  /**
   * Establece si el sistema de dormancy está habilitado
   * @param {boolean} enabled
   */
  _setDormancyEnabled(enabled) {
    this.dormancyEnabled = enabled;
    localStorage.setItem(STORAGE_KEYS.DORMANCY_ENABLED, String(enabled));
    
    // Notificar mediante evento
    document.dispatchEvent(new CustomEvent('synth:dormancyEnabledChange', { 
      detail: { enabled } 
    }));
  }
  
  /**
   * Establece si se muestran los indicadores de debug de dormancy
   * @param {boolean} enabled
   */
  _setDormancyDebug(enabled) {
    this.dormancyDebug = enabled;
    localStorage.setItem(STORAGE_KEYS.DORMANCY_DEBUG, String(enabled));
    
    // Notificar mediante evento
    document.dispatchEvent(new CustomEvent('synth:dormancyDebugChange', { 
      detail: { enabled } 
    }));
  }
  
  /**
   * Establece si el bypass de filtros está habilitado
   * @param {boolean} enabled
   */
  _setFilterBypassEnabled(enabled) {
    this.filterBypassEnabled = enabled;
    localStorage.setItem(STORAGE_KEYS.FILTER_BYPASS_ENABLED, String(enabled));
    
    // Notificar mediante evento
    document.dispatchEvent(new CustomEvent('synth:filterBypassEnabledChange', { 
      detail: { enabled } 
    }));
  }
  
  /**
   * Establece si se muestran los indicadores de debug de filter bypass
   * @param {boolean} enabled
   */
  _setFilterBypassDebug(enabled) {
    this.filterBypassDebug = enabled;
    localStorage.setItem(STORAGE_KEYS.FILTER_BYPASS_DEBUG, String(enabled));
    
    // Notificar mediante evento
    document.dispatchEvent(new CustomEvent('synth:filterBypassDebugChange', { 
      detail: { enabled } 
    }));
  }
  
  // ─────────────────────────────────────────────────────────────────────────
  // EMULACIÓN DE VOLTAJES
  // ─────────────────────────────────────────────────────────────────────────
  
  /**
   * Crea la sección de emulación de voltajes.
   * Permite configurar soft clipping, tolerancia de pines y deriva térmica.
   * @returns {HTMLElement}
   */
  _createVoltageEmulationSection() {
    const section = document.createElement('div');
    section.className = 'settings-section';
    
    // Título
    this.voltageEmulationTitleElement = document.createElement('h3');
    this.voltageEmulationTitleElement.className = 'settings-section__title';
    this.voltageEmulationTitleElement.textContent = t('settings.voltageEmulation');
    section.appendChild(this.voltageEmulationTitleElement);
    
    // Descripción
    this.voltageEmulationDescElement = document.createElement('p');
    this.voltageEmulationDescElement.className = 'settings-section__description';
    this.voltageEmulationDescElement.textContent = t('settings.voltageEmulation.description');
    section.appendChild(this.voltageEmulationDescElement);
    
    // ─────────────────────────────────────────────────────────────────────
    // Checkbox: Soft Clipping
    // ─────────────────────────────────────────────────────────────────────
    const softClipRow = document.createElement('div');
    softClipRow.className = 'settings-row settings-row--checkbox';
    
    this.voltageSoftClipCheckbox = document.createElement('input');
    this.voltageSoftClipCheckbox.type = 'checkbox';
    this.voltageSoftClipCheckbox.id = 'voltageSoftClipCheckbox';
    this.voltageSoftClipCheckbox.className = 'settings-checkbox';
    this.voltageSoftClipCheckbox.checked = this.voltageSoftClipEnabled;
    
    this.voltageSoftClipLabelElement = document.createElement('label');
    this.voltageSoftClipLabelElement.className = 'settings-checkbox-label';
    this.voltageSoftClipLabelElement.htmlFor = 'voltageSoftClipCheckbox';
    this.voltageSoftClipLabelElement.textContent = t('settings.voltageEmulation.softClip');
    
    this.voltageSoftClipCheckbox.addEventListener('change', () => {
      this._setVoltageSoftClipEnabled(this.voltageSoftClipCheckbox.checked);
    });
    
    softClipRow.appendChild(this.voltageSoftClipCheckbox);
    softClipRow.appendChild(this.voltageSoftClipLabelElement);
    section.appendChild(softClipRow);
    
    // Descripción de soft clip (indentada)
    const softClipDesc = document.createElement('p');
    softClipDesc.className = 'settings-row--indent settings-checkbox-description';
    softClipDesc.textContent = t('settings.voltageEmulation.softClip.description');
    this.voltageSoftClipDescElement = softClipDesc;
    section.appendChild(softClipDesc);
    
    // ─────────────────────────────────────────────────────────────────────
    // Checkbox: Pin Tolerance
    // ─────────────────────────────────────────────────────────────────────
    const pinToleranceRow = document.createElement('div');
    pinToleranceRow.className = 'settings-row settings-row--checkbox';
    
    this.voltagePinToleranceCheckbox = document.createElement('input');
    this.voltagePinToleranceCheckbox.type = 'checkbox';
    this.voltagePinToleranceCheckbox.id = 'voltagePinToleranceCheckbox';
    this.voltagePinToleranceCheckbox.className = 'settings-checkbox';
    this.voltagePinToleranceCheckbox.checked = this.voltagePinToleranceEnabled;
    
    this.voltagePinToleranceLabelElement = document.createElement('label');
    this.voltagePinToleranceLabelElement.className = 'settings-checkbox-label';
    this.voltagePinToleranceLabelElement.htmlFor = 'voltagePinToleranceCheckbox';
    this.voltagePinToleranceLabelElement.textContent = t('settings.voltageEmulation.pinTolerance');
    
    this.voltagePinToleranceCheckbox.addEventListener('change', () => {
      this._setVoltagePinToleranceEnabled(this.voltagePinToleranceCheckbox.checked);
    });
    
    pinToleranceRow.appendChild(this.voltagePinToleranceCheckbox);
    pinToleranceRow.appendChild(this.voltagePinToleranceLabelElement);
    section.appendChild(pinToleranceRow);
    
    // Descripción de pin tolerance (indentada)
    const pinToleranceDesc = document.createElement('p');
    pinToleranceDesc.className = 'settings-row--indent settings-checkbox-description';
    pinToleranceDesc.textContent = t('settings.voltageEmulation.pinTolerance.description');
    this.voltagePinToleranceDescElement = pinToleranceDesc;
    section.appendChild(pinToleranceDesc);
    
    // ─────────────────────────────────────────────────────────────────────
    // Checkbox: Thermal Drift
    // ─────────────────────────────────────────────────────────────────────
    const thermalDriftRow = document.createElement('div');
    thermalDriftRow.className = 'settings-row settings-row--checkbox';
    
    this.voltageThermalDriftCheckbox = document.createElement('input');
    this.voltageThermalDriftCheckbox.type = 'checkbox';
    this.voltageThermalDriftCheckbox.id = 'voltageThermalDriftCheckbox';
    this.voltageThermalDriftCheckbox.className = 'settings-checkbox';
    this.voltageThermalDriftCheckbox.checked = this.voltageThermalDriftEnabled;
    
    this.voltageThermalDriftLabelElement = document.createElement('label');
    this.voltageThermalDriftLabelElement.className = 'settings-checkbox-label';
    this.voltageThermalDriftLabelElement.htmlFor = 'voltageThermalDriftCheckbox';
    this.voltageThermalDriftLabelElement.textContent = t('settings.voltageEmulation.thermalDrift');
    
    this.voltageThermalDriftCheckbox.addEventListener('change', () => {
      this._setVoltageThermalDriftEnabled(this.voltageThermalDriftCheckbox.checked);
    });
    
    thermalDriftRow.appendChild(this.voltageThermalDriftCheckbox);
    thermalDriftRow.appendChild(this.voltageThermalDriftLabelElement);
    section.appendChild(thermalDriftRow);
    
    // Descripción de thermal drift (indentada)
    const thermalDriftDesc = document.createElement('p');
    thermalDriftDesc.className = 'settings-row--indent settings-checkbox-description';
    thermalDriftDesc.textContent = t('settings.voltageEmulation.thermalDrift.description');
    this.voltageThermalDriftDescElement = thermalDriftDesc;
    section.appendChild(thermalDriftDesc);
    
    return section;
  }
  
  /**
   * Establece si el soft clipping de voltajes está habilitado
   * @param {boolean} enabled
   */
  _setVoltageSoftClipEnabled(enabled) {
    this.voltageSoftClipEnabled = enabled;
    localStorage.setItem(STORAGE_KEYS.VOLTAGE_SOFT_CLIP_ENABLED, String(enabled));
    
    // Notificar mediante evento
    document.dispatchEvent(new CustomEvent('synth:voltageSoftClipChange', { 
      detail: { enabled } 
    }));
  }
  
  /**
   * Establece si la tolerancia de pines está habilitada
   * @param {boolean} enabled
   */
  _setVoltagePinToleranceEnabled(enabled) {
    this.voltagePinToleranceEnabled = enabled;
    localStorage.setItem(STORAGE_KEYS.VOLTAGE_PIN_TOLERANCE_ENABLED, String(enabled));
    
    // Notificar mediante evento
    document.dispatchEvent(new CustomEvent('synth:voltagePinToleranceChange', { 
      detail: { enabled } 
    }));
  }
  
  /**
   * Establece si la deriva térmica está habilitada
   * @param {boolean} enabled
   */
  _setVoltageThermalDriftEnabled(enabled) {
    this.voltageThermalDriftEnabled = enabled;
    localStorage.setItem(STORAGE_KEYS.VOLTAGE_THERMAL_DRIFT_ENABLED, String(enabled));
    
    // Notificar mediante evento
    document.dispatchEvent(new CustomEvent('synth:voltageThermalDriftChange', { 
      detail: { enabled } 
    }));
  }

  /**
   * Crea la sección de actualizaciones
   */
  _createUpdatesSection() {
    const section = document.createElement('div');
    section.className = 'settings-section';
    
    this.updatesTitleElement = document.createElement('h3');
    this.updatesTitleElement.className = 'settings-section__title';
    this.updatesTitleElement.textContent = t('settings.updates');
    
    // Versión actual
    const versionRow = document.createElement('div');
    versionRow.className = 'settings-version-row';
    
    this.versionLabelElement = document.createElement('span');
    this.versionLabelElement.className = 'settings-version-label';
    this.versionLabelElement.textContent = t('settings.updates.version');
    
    const versionValue = document.createElement('span');
    versionValue.className = 'settings-version-value';
    versionValue.textContent = window.__synthBuildVersion || '-';
    
    versionRow.appendChild(this.versionLabelElement);
    versionRow.appendChild(versionValue);
    
    // Botón de buscar actualizaciones
    this.updateCheckBtn = document.createElement('button');
    this.updateCheckBtn.type = 'button';
    this.updateCheckBtn.className = 'settings-update-btn';
    this.updateCheckBtn.textContent = t('settings.updates.check');
    this.updateCheckBtn.addEventListener('click', () => this._handleCheckUpdate());
    
    // Estado
    this.updateStatusElement = document.createElement('div');
    this.updateStatusElement.className = 'settings-update-status';
    
    // Si ya hay una actualización pendiente, mostrar el botón de instalar
    if (hasWaitingUpdate()) {
      this._showUpdateAvailable();
    }
    
    section.appendChild(this.updatesTitleElement);
    section.appendChild(versionRow);
    section.appendChild(this.updateCheckBtn);
    section.appendChild(this.updateStatusElement);
    
    return section;
  }
  
  /**
   * Crea la sección de telemetría anónima
   */
  _createTelemetrySection() {
    const section = document.createElement('div');
    section.className = 'settings-section';
    
    // Título
    this.telemetryTitleElement = document.createElement('h3');
    this.telemetryTitleElement.className = 'settings-section__title';
    this.telemetryTitleElement.textContent = t('settings.telemetry');
    section.appendChild(this.telemetryTitleElement);
    
    // Descripción
    this.telemetryDescElement = document.createElement('p');
    this.telemetryDescElement.className = 'settings-section__description';
    this.telemetryDescElement.textContent = t('settings.telemetry.description');
    section.appendChild(this.telemetryDescElement);
    
    // Checkbox
    const row = document.createElement('div');
    row.className = 'settings-row settings-row--checkbox';
    
    this.telemetryEnabledCheckbox = document.createElement('input');
    this.telemetryEnabledCheckbox.type = 'checkbox';
    this.telemetryEnabledCheckbox.id = 'telemetryEnabledCheckbox';
    this.telemetryEnabledCheckbox.className = 'settings-checkbox';
    this.telemetryEnabledCheckbox.checked = localStorage.getItem(STORAGE_KEYS.TELEMETRY_ENABLED) === 'true';
    
    this.telemetryEnabledLabelElement = document.createElement('label');
    this.telemetryEnabledLabelElement.className = 'settings-checkbox-label';
    this.telemetryEnabledLabelElement.htmlFor = 'telemetryEnabledCheckbox';
    this.telemetryEnabledLabelElement.textContent = t('settings.telemetry.label');
    
    this.telemetryEnabledCheckbox.addEventListener('change', () => {
      const enabled = this.telemetryEnabledCheckbox.checked;
      telemetrySetEnabled(enabled);
      document.dispatchEvent(new CustomEvent('synth:telemetryEnabledChange', {
        detail: { enabled }
      }));
    });
    
    row.appendChild(this.telemetryEnabledCheckbox);
    row.appendChild(this.telemetryEnabledLabelElement);
    section.appendChild(row);
    
    return section;
  }
  
  /**
   * Crea la sección de confirmación de reinicio del sintetizador.
   * Permite al usuario desactivar la pregunta de confirmación al reiniciar.
   */
  _createConfirmResetSection() {
    const section = document.createElement('div');
    section.className = 'settings-section';
    
    const row = document.createElement('div');
    row.className = 'settings-row settings-row--checkbox';
    
    this.confirmResetCheckbox = document.createElement('input');
    this.confirmResetCheckbox.type = 'checkbox';
    this.confirmResetCheckbox.id = 'confirmResetCheckbox';
    this.confirmResetCheckbox.className = 'settings-checkbox';
    // Marcado = pedir confirmación (por defecto true si no existe la clave)
    this.confirmResetCheckbox.checked = localStorage.getItem(STORAGE_KEYS.CONFIRM_SYNTH_RESET) !== 'false';
    
    this.confirmResetLabelElement = document.createElement('label');
    this.confirmResetLabelElement.className = 'settings-checkbox-label';
    this.confirmResetLabelElement.htmlFor = 'confirmResetCheckbox';
    this.confirmResetLabelElement.textContent = t('settings.synth.confirmReset');
    
    this.confirmResetCheckbox.addEventListener('change', () => {
      if (this.confirmResetCheckbox.checked) {
        // Re-habilitar confirmación: eliminar la clave (default = confirmar)
        localStorage.removeItem(STORAGE_KEYS.CONFIRM_SYNTH_RESET);
      } else {
        // Deshabilitar confirmación
        localStorage.setItem(STORAGE_KEYS.CONFIRM_SYNTH_RESET, 'false');
      }
    });
    
    row.appendChild(this.confirmResetCheckbox);
    row.appendChild(this.confirmResetLabelElement);
    section.appendChild(row);
    
    return section;
  }
  
  _createResetSection() {
    const section = document.createElement('div');
    section.className = 'settings-section settings-section--danger';
    
    this.resetTitleElement = document.createElement('h3');
    this.resetTitleElement.className = 'settings-section__title';
    this.resetTitleElement.textContent = t('settings.reset');
    
    this.resetDescElement = document.createElement('p');
    this.resetDescElement.className = 'settings-section__description';
    this.resetDescElement.textContent = t('settings.reset.description');
    
    this.resetBtn = document.createElement('button');
    this.resetBtn.type = 'button';
    this.resetBtn.className = 'settings-reset-btn settings-reset-btn--danger';
    this.resetBtn.textContent = t('settings.reset.button');
    this.resetBtn.addEventListener('click', () => this._handleReset());
    
    section.appendChild(this.resetTitleElement);
    section.appendChild(this.resetDescElement);
    section.appendChild(this.resetBtn);
    
    return section;
  }
  
  /**
   * Maneja la restauración de ajustes por defecto
   * Elimina todas las preferencias de localStorage y recarga la página
   */
  async _handleReset() {
    const result = await ConfirmDialog.show({
      title: t('settings.reset.confirm'),
      confirmText: t('common.yes'),
      cancelText: t('common.no')
    });
    
    if (!result.confirmed) return;
    
    // Eliminar todas las claves synthigme-* de localStorage
    const keysToRemove = [];
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key && key.startsWith(STORAGE_PREFIX)) {
        keysToRemove.push(key);
      }
    }
    keysToRemove.forEach(key => localStorage.removeItem(key));
    
    // Recargar para aplicar valores por defecto
    window.location.reload();
  }
  
  /**
   * Crea la sección de autoguardado
   */
  _createAutoSaveSection() {
    const section = document.createElement('div');
    section.className = 'settings-section';
    
    this.autoSaveTitleElement = document.createElement('h3');
    this.autoSaveTitleElement.className = 'settings-section__title';
    this.autoSaveTitleElement.textContent = t('settings.autosave');
    section.appendChild(this.autoSaveTitleElement);
    
    this.autoSaveDescElement = document.createElement('p');
    this.autoSaveDescElement.className = 'settings-section__description';
    this.autoSaveDescElement.textContent = t('settings.autosave.description');
    section.appendChild(this.autoSaveDescElement);
    
    // ─────────────────────────────────────────────────────────────────────
    // Intervalo de autoguardado
    // ─────────────────────────────────────────────────────────────────────
    const intervalRow = document.createElement('div');
    intervalRow.className = 'settings-row';
    
    this.intervalLabelElement = document.createElement('label');
    this.intervalLabelElement.className = 'settings-row__label';
    this.intervalLabelElement.textContent = t('settings.autosave.interval');
    
    const intervalSelectWrapper = document.createElement('div');
    intervalSelectWrapper.className = 'settings-select-wrapper';
    
    this.intervalSelect = document.createElement('select');
    this.intervalSelect.className = 'settings-select';
    this.intervalSelect.id = 'autoSaveInterval';
    
    const intervalOptions = ['off', '30s', '1m', '5m', '10m'];
    intervalOptions.forEach(key => {
      const option = document.createElement('option');
      option.value = key;
      option.textContent = t(`settings.autosave.interval.${key}`);
      option.selected = key === this.autoSaveInterval;
      this.intervalSelect.appendChild(option);
    });
    
    this.intervalSelect.addEventListener('change', () => {
      this._setAutoSaveInterval(this.intervalSelect.value);
    });
    
    intervalSelectWrapper.appendChild(this.intervalSelect);
    intervalRow.appendChild(this.intervalLabelElement);
    intervalRow.appendChild(intervalSelectWrapper);
    section.appendChild(intervalRow);
    
    // ─────────────────────────────────────────────────────────────────────
    // Guardar al salir
    // ─────────────────────────────────────────────────────────────────────
    const exitRow = document.createElement('div');
    exitRow.className = 'settings-row settings-row--checkbox';
    
    this.saveOnExitCheckbox = document.createElement('input');
    this.saveOnExitCheckbox.type = 'checkbox';
    this.saveOnExitCheckbox.id = 'saveOnExitCheckbox';
    this.saveOnExitCheckbox.className = 'settings-checkbox';
    this.saveOnExitCheckbox.checked = this.saveOnExit;
    
    this.saveOnExitLabelElement = document.createElement('label');
    this.saveOnExitLabelElement.className = 'settings-checkbox-label';
    this.saveOnExitLabelElement.htmlFor = 'saveOnExitCheckbox';
    this.saveOnExitLabelElement.textContent = t('settings.autosave.onExit');
    
    this.saveOnExitCheckbox.addEventListener('change', () => {
      this._setSaveOnExit(this.saveOnExitCheckbox.checked);
    });
    
    exitRow.appendChild(this.saveOnExitCheckbox);
    exitRow.appendChild(this.saveOnExitLabelElement);
    section.appendChild(exitRow);
    
    // ─────────────────────────────────────────────────────────────────────
    // Restaurar al iniciar
    // ─────────────────────────────────────────────────────────────────────
    const restoreRow = document.createElement('div');
    restoreRow.className = 'settings-row settings-row--checkbox';
    
    this.restoreOnStartCheckbox = document.createElement('input');
    this.restoreOnStartCheckbox.type = 'checkbox';
    this.restoreOnStartCheckbox.id = 'restoreOnStartCheckbox';
    this.restoreOnStartCheckbox.className = 'settings-checkbox';
    this.restoreOnStartCheckbox.checked = this.restoreOnStart;
    
    this.restoreOnStartLabelElement = document.createElement('label');
    this.restoreOnStartLabelElement.className = 'settings-checkbox-label';
    this.restoreOnStartLabelElement.htmlFor = 'restoreOnStartCheckbox';
    this.restoreOnStartLabelElement.textContent = t('settings.autosave.restoreOnStart');
    
    this.restoreOnStartCheckbox.addEventListener('change', () => {
      this._setRestoreOnStart(this.restoreOnStartCheckbox.checked);
      // Mostrar/ocultar opción de preguntar según si está activo "restaurar al iniciar"
      this._updateAskBeforeRestoreVisibility();
    });
    
    restoreRow.appendChild(this.restoreOnStartCheckbox);
    restoreRow.appendChild(this.restoreOnStartLabelElement);
    section.appendChild(restoreRow);
    
    // ─────────────────────────────────────────────────────────────────────
    // Preguntar antes de restaurar (sub-opción de "Restaurar al iniciar")
    // ─────────────────────────────────────────────────────────────────────
    this.askBeforeRestoreRow = document.createElement('div');
    this.askBeforeRestoreRow.className = 'settings-row settings-row--checkbox settings-row--indent';
    
    this.askBeforeRestoreCheckbox = document.createElement('input');
    this.askBeforeRestoreCheckbox.type = 'checkbox';
    this.askBeforeRestoreCheckbox.id = 'askBeforeRestoreCheckbox';
    this.askBeforeRestoreCheckbox.className = 'settings-checkbox';
    this.askBeforeRestoreCheckbox.checked = this.askBeforeRestore;
    
    this.askBeforeRestoreLabelElement = document.createElement('label');
    this.askBeforeRestoreLabelElement.className = 'settings-checkbox-label';
    this.askBeforeRestoreLabelElement.htmlFor = 'askBeforeRestoreCheckbox';
    this.askBeforeRestoreLabelElement.textContent = t('settings.autosave.askBeforeRestore');
    
    this.askBeforeRestoreCheckbox.addEventListener('change', () => {
      this._setAskBeforeRestore(this.askBeforeRestoreCheckbox.checked);
    });
    
    this.askBeforeRestoreRow.appendChild(this.askBeforeRestoreCheckbox);
    this.askBeforeRestoreRow.appendChild(this.askBeforeRestoreLabelElement);
    section.appendChild(this.askBeforeRestoreRow);
    
    // Mostrar/ocultar según estado inicial
    this._updateAskBeforeRestoreVisibility();
    
    return section;
  }
  
  /**
   * Crea la sección de Wake Lock (mantener pantalla encendida)
   * @returns {HTMLElement}
   */
  _createWakeLockSection() {
    const section = document.createElement('div');
    section.className = 'settings-section';
    
    this.wakeLockTitleElement = document.createElement('h3');
    this.wakeLockTitleElement.className = 'settings-section__title';
    this.wakeLockTitleElement.textContent = t('settings.wakelock');
    section.appendChild(this.wakeLockTitleElement);
    
    this.wakeLockDescElement = document.createElement('p');
    this.wakeLockDescElement.className = 'settings-section__description';
    
    const isSupported = WakeLockManager.isSupported();
    this.wakeLockDescElement.textContent = isSupported 
      ? t('settings.wakelock.description')
      : t('settings.wakelock.unsupported');
    section.appendChild(this.wakeLockDescElement);
    
    // ─────────────────────────────────────────────────────────────────────
    // Checkbox para habilitar/deshabilitar wake lock
    // ─────────────────────────────────────────────────────────────────────
    const row = document.createElement('div');
    row.className = 'settings-row settings-row--checkbox';
    
    this.wakeLockCheckbox = document.createElement('input');
    this.wakeLockCheckbox.type = 'checkbox';
    this.wakeLockCheckbox.id = 'wakeLockCheckbox';
    this.wakeLockCheckbox.className = 'settings-checkbox';
    
    // Cargar preferencia guardada (por defecto true)
    const savedPref = localStorage.getItem(STORAGE_KEYS.WAKE_LOCK_ENABLED);
    this.wakeLockEnabled = savedPref === null ? true : savedPref === 'true';
    this.wakeLockCheckbox.checked = this.wakeLockEnabled;
    
    // Deshabilitar si no está soportado
    if (!isSupported) {
      this.wakeLockCheckbox.disabled = true;
      row.classList.add('settings-row--disabled');
    }
    
    this.wakeLockLabelElement = document.createElement('label');
    this.wakeLockLabelElement.className = 'settings-checkbox-label';
    this.wakeLockLabelElement.htmlFor = 'wakeLockCheckbox';
    this.wakeLockLabelElement.textContent = t('settings.wakelock');
    
    this.wakeLockCheckbox.addEventListener('change', () => {
      this._setWakeLockEnabled(this.wakeLockCheckbox.checked);
    });
    
    row.appendChild(this.wakeLockCheckbox);
    row.appendChild(this.wakeLockLabelElement);
    section.appendChild(row);
    
    return section;
  }
  
  /**
   * Establece si el wake lock está habilitado
   * @param {boolean} enabled
   */
  _setWakeLockEnabled(enabled) {
    this.wakeLockEnabled = enabled;
    localStorage.setItem(STORAGE_KEYS.WAKE_LOCK_ENABLED, String(enabled));
    
    // Notificar al callback si existe
    if (this.onWakeLockChange) {
      this.onWakeLockChange(enabled);
    }
  }
  
  /**
   * Obtiene si el wake lock está habilitado
   * @returns {boolean}
   */
  getWakeLockEnabled() {
    return this.wakeLockEnabled;
  }
  
  /**
   * Crea la sección de atajos de teclado personalizables
   * @returns {HTMLElement}
   */
  _createShortcutsSection() {
    const section = document.createElement('div');
    section.className = 'settings-section';
    
    // Título
    this.shortcutsTitleElement = document.createElement('h3');
    this.shortcutsTitleElement.className = 'settings-section__title';
    this.shortcutsTitleElement.textContent = t('settings.shortcuts');
    section.appendChild(this.shortcutsTitleElement);
    
    // Descripción
    this.shortcutsDescElement = document.createElement('p');
    this.shortcutsDescElement.className = 'settings-section__description';
    this.shortcutsDescElement.textContent = t('settings.shortcuts.description');
    section.appendChild(this.shortcutsDescElement);

    // Nota fija sobre modificadores de knobs
    const knobsNote = document.createElement('p');
    knobsNote.className = 'settings-section__description settings-section__note';
    knobsNote.textContent = t('settings.shortcuts.knobModifiers');
    section.appendChild(knobsNote);
    
    // Lista de atajos
    const list = document.createElement('div');
    list.className = 'settings-shortcuts-list';
    
    const actionIds = keyboardShortcuts.getActionIds();
    this.shortcutInputs = {};
    
    actionIds.forEach(actionId => {
      const row = this._createShortcutRow(actionId);
      list.appendChild(row);
    });
    
    section.appendChild(list);
    
    // Botón de restaurar valores por defecto
    const resetRow = document.createElement('div');
    resetRow.className = 'settings-row';
    resetRow.style.marginTop = '12px';
    
    this.resetShortcutsButton = document.createElement('button');
    this.resetShortcutsButton.className = 'settings-shortcuts-reset';
    this.resetShortcutsButton.textContent = t('settings.shortcuts.resetDefaults');
    this.resetShortcutsButton.addEventListener('click', () => {
      keyboardShortcuts.resetToDefaults();
      this._updateAllShortcutInputs();
    });
    
    resetRow.appendChild(this.resetShortcutsButton);
    section.appendChild(resetRow);
    
    return section;
  }
  
  /**
   * Crea una fila para un atajo de teclado
   * @param {string} actionId
   * @returns {HTMLElement}
   */
  _createShortcutRow(actionId) {
    const row = document.createElement('div');
    row.className = 'settings-shortcut-row';
    
    // Etiqueta del atajo
    const label = document.createElement('span');
    label.className = 'settings-shortcut-label';
    label.textContent = t(`settings.shortcuts.${actionId}`);
    label.dataset.i18n = `settings.shortcuts.${actionId}`;
    
    // Caso especial: showPanelHints y signalFlow usan un selector en lugar de captura
    if (actionId === 'showPanelHints') {
      return this._createShowPanelHintsRow(row, label, actionId);
    }
    if (actionId === 'signalFlow') {
      return this._createSignalFlowRow(row, label, actionId);
    }
    
    // Contenedor del input y botón
    const inputWrapper = document.createElement('div');
    inputWrapper.className = 'settings-shortcut-input-wrapper';
    
    // Input para capturar tecla
    const input = document.createElement('input');
    input.type = 'text';
    input.className = 'settings-shortcut-input';
    input.readOnly = true;
    input.dataset.actionId = actionId;
    
    const binding = keyboardShortcuts.get(actionId);
    input.value = binding ? keyboardShortcuts.formatBinding(binding) : t('settings.shortcuts.none');
    if (!binding) {
      input.classList.add('empty');
    }
    
    // Guardar referencia para actualizaciones
    this.shortcutInputs[actionId] = input;
    
    // Estado de conflicto
    const conflictSpan = document.createElement('span');
    conflictSpan.className = 'settings-shortcut-conflict';
    conflictSpan.style.display = 'none';
    
    // Click para capturar
    input.addEventListener('click', () => {
      this._startShortcutCapture(input, actionId, conflictSpan);
    });
    
    // Botón para limpiar
    const clearButton = document.createElement('button');
    clearButton.type = 'button';
    clearButton.className = 'settings-shortcut-clear';
    clearButton.innerHTML = '×';
    clearButton.title = 'Clear';
    clearButton.addEventListener('click', (e) => {
      e.stopPropagation();
      keyboardShortcuts.clear(actionId);
      input.value = t('settings.shortcuts.none');
      input.classList.add('empty');
      input.classList.remove('conflict');
      conflictSpan.style.display = 'none';
    });
    
    inputWrapper.appendChild(input);
    inputWrapper.appendChild(clearButton);
    
    row.appendChild(label);
    row.appendChild(inputWrapper);
    row.appendChild(conflictSpan);
    
    return row;
  }

  /**
   * Crea una fila especial para showPanelHints con selector Alt/Ctrl
   * @param {HTMLElement} row
   * @param {HTMLElement} label
   * @param {string} actionId
   * @returns {HTMLElement}
   */
  _createShowPanelHintsRow(row, label, actionId) {
    const inputWrapper = document.createElement('div');
    inputWrapper.className = 'settings-shortcut-input-wrapper';
    
    // Selector para elegir Alt o Ctrl
    const select = document.createElement('select');
    select.className = 'settings-shortcut-input settings-shortcut-select';
    select.dataset.actionId = actionId;
    
    const optionAlt = document.createElement('option');
    optionAlt.value = 'Alt';
    optionAlt.textContent = 'Alt';
    
    const optionCtrl = document.createElement('option');
    optionCtrl.value = 'Control';
    optionCtrl.textContent = 'Ctrl';
    
    select.appendChild(optionAlt);
    select.appendChild(optionCtrl);
    
    // Establecer valor actual
    const binding = keyboardShortcuts.get(actionId);
    select.value = binding?.key || 'Alt';
    
    // Guardar referencia para actualizaciones
    this.shortcutInputs[actionId] = select;
    
    // Listener de cambio
    select.addEventListener('change', () => {
      keyboardShortcuts.set(actionId, { 
        key: select.value, 
        shift: false, 
        ctrl: false, 
        alt: false 
      });
    });
    
    inputWrapper.appendChild(select);
    
    row.appendChild(label);
    row.appendChild(inputWrapper);
    
    return row;
  }
  
  /**
   * Crea una fila especial para signalFlow con selector Alt/Ctrl
   * @param {HTMLElement} row
   * @param {HTMLElement} label
   * @param {string} actionId
   * @returns {HTMLElement}
   */
  _createSignalFlowRow(row, label, actionId) {
    const inputWrapper = document.createElement('div');
    inputWrapper.className = 'settings-shortcut-input-wrapper';
    
    // Selector para elegir Alt o Ctrl
    const select = document.createElement('select');
    select.className = 'settings-shortcut-input settings-shortcut-select';
    select.dataset.actionId = actionId;
    
    const optionCtrl = document.createElement('option');
    optionCtrl.value = 'Control';
    optionCtrl.textContent = 'Ctrl';
    
    const optionAlt = document.createElement('option');
    optionAlt.value = 'Alt';
    optionAlt.textContent = 'Alt';
    
    select.appendChild(optionCtrl);
    select.appendChild(optionAlt);
    
    // Establecer valor actual
    const binding = keyboardShortcuts.get(actionId);
    select.value = binding?.key || 'Control';
    
    // Guardar referencia para actualizaciones
    this.shortcutInputs[actionId] = select;
    
    // Listener de cambio
    select.addEventListener('change', () => {
      keyboardShortcuts.set(actionId, { 
        key: select.value, 
        shift: false, 
        ctrl: false, 
        alt: false 
      });
      // Notificar al signal flow highlighter del cambio
      document.dispatchEvent(new CustomEvent('synth:signalFlowKeyChanged', {
        detail: { key: select.value }
      }));
    });
    
    inputWrapper.appendChild(select);
    
    row.appendChild(label);
    row.appendChild(inputWrapper);
    
    return row;
  }
  
  /**
   * Inicia la captura de un nuevo atajo de teclado
   * @param {HTMLInputElement} input
   * @param {string} actionId
   * @param {HTMLElement} conflictSpan
   */
  _startShortcutCapture(input, actionId, conflictSpan) {
    // Cancelar cualquier captura anterior
    if (this._activeShortcutCapture) {
      this._cancelShortcutCapture();
    }
    
    input.classList.add('recording');
    input.value = t('settings.shortcuts.press');
    conflictSpan.style.display = 'none';
    
    this._activeShortcutCapture = {
      input,
      actionId,
      conflictSpan,
      handler: (e) => {
        // Ignorar solo modificadores solos
        if (['Shift', 'Control', 'Alt', 'Meta'].includes(e.key)) {
          return;
        }
        
        e.preventDefault();
        e.stopPropagation();
        
        const key = e.key.toUpperCase();
        
        // Verificar teclas reservadas
        if (keyboardShortcuts.isReservedKey(key)) {
          input.value = t('settings.shortcuts.reserved');
          input.classList.add('conflict');
          setTimeout(() => {
            this._cancelShortcutCapture();
            const binding = keyboardShortcuts.get(actionId);
            input.value = binding ? keyboardShortcuts.formatBinding(binding) : t('settings.shortcuts.none');
            input.classList.remove('conflict');
            if (!binding) input.classList.add('empty');
          }, 1500);
          return;
        }
        
        const newBinding = {
          key,
          shift: e.shiftKey,
          ctrl: e.ctrlKey,
          alt: e.altKey
        };
        
        // Intentar establecer
        const result = keyboardShortcuts.set(actionId, newBinding);
        
        if (result.conflict) {
          // Hay conflicto
          input.classList.add('conflict');
          conflictSpan.textContent = t('settings.shortcuts.conflict').replace('{action}', t(`settings.shortcuts.${result.conflict}`));
          conflictSpan.style.display = 'inline';
          input.value = keyboardShortcuts.formatBinding(newBinding);
          
          // Revertir tras un momento
          setTimeout(() => {
            const binding = keyboardShortcuts.get(actionId);
            input.value = binding ? keyboardShortcuts.formatBinding(binding) : t('settings.shortcuts.none');
            input.classList.remove('conflict');
            conflictSpan.style.display = 'none';
            if (!binding) input.classList.add('empty');
          }, 2000);
        } else {
          // Éxito
          input.value = keyboardShortcuts.formatBinding(newBinding);
          input.classList.remove('empty');
        }
        
        this._endShortcutCapture();
      }
    };
    
    // Añadir listener global
    document.addEventListener('keydown', this._activeShortcutCapture.handler, true);
    
    // Cancelar si se hace click fuera
    this._activeShortcutCapture.blurHandler = () => {
      this._cancelShortcutCapture();
    };
    input.addEventListener('blur', this._activeShortcutCapture.blurHandler);
  }
  
  /**
   * Termina la captura de atajo
   */
  _endShortcutCapture() {
    if (!this._activeShortcutCapture) return;
    
    const { input, handler, blurHandler } = this._activeShortcutCapture;
    input.classList.remove('recording');
    document.removeEventListener('keydown', handler, true);
    input.removeEventListener('blur', blurHandler);
    this._activeShortcutCapture = null;
  }
  
  /**
   * Cancela la captura y restaura el valor anterior
   */
  _cancelShortcutCapture() {
    if (!this._activeShortcutCapture) return;
    
    const { input, actionId } = this._activeShortcutCapture;
    const binding = keyboardShortcuts.get(actionId);
    input.value = binding ? keyboardShortcuts.formatBinding(binding) : t('settings.shortcuts.none');
    if (!binding) input.classList.add('empty');
    
    this._endShortcutCapture();
  }
  
  /**
   * Actualiza todos los inputs de atajos con los valores actuales
   */
  _updateAllShortcutInputs() {
    if (!this.shortcutInputs) return;
    
    for (const [actionId, input] of Object.entries(this.shortcutInputs)) {
      const binding = keyboardShortcuts.get(actionId);
      
      // Caso especial: showPanelHints usa un selector
      if (actionId === 'showPanelHints' && input.tagName === 'SELECT') {
        input.value = binding?.key || 'Alt';
        continue;
      }
      
      input.value = binding ? keyboardShortcuts.formatBinding(binding) : t('settings.shortcuts.none');
      input.classList.remove('conflict');
      if (binding) {
        input.classList.remove('empty');
      } else {
        input.classList.add('empty');
      }
      
      // También ocultar mensajes de conflicto
      const conflictSpan = input.closest('.settings-shortcut-row')?.querySelector('.settings-shortcut-conflict');
      if (conflictSpan) {
        conflictSpan.style.display = 'none';
      }
    }
  }
  
  /**
   * Cambia el intervalo de autoguardado
   * @param {string} intervalKey
   */
  _setAutoSaveInterval(intervalKey) {
    if (!AUTOSAVE_INTERVALS.hasOwnProperty(intervalKey)) return;
    
    this.autoSaveInterval = intervalKey;
    localStorage.setItem(STORAGE_KEYS.AUTOSAVE_INTERVAL, intervalKey);
    
    if (this.onAutoSaveIntervalChange) {
      this.onAutoSaveIntervalChange(AUTOSAVE_INTERVALS[intervalKey], intervalKey);
    }
  }
  
  /**
   * Cambia la opción de guardar al salir
   * @param {boolean} enabled
   */
  _setSaveOnExit(enabled) {
    this.saveOnExit = enabled;
    localStorage.setItem(STORAGE_KEYS.SAVE_ON_EXIT, String(enabled));
    
    if (this.onSaveOnExitChange) {
      this.onSaveOnExitChange(enabled);
    }
  }
  
  /**
   * Cambia la opción de restaurar al inicio
   * @param {boolean} enabled
   */
  _setRestoreOnStart(enabled) {
    this.restoreOnStart = enabled;
    localStorage.setItem(STORAGE_KEYS.RESTORE_ON_START, String(enabled));
    
    if (this.onRestoreOnStartChange) {
      this.onRestoreOnStartChange(enabled);
    }
  }
  
  /**
   * Cambia la opción de preguntar antes de restaurar
   * @param {boolean} enabled
   */
  _setAskBeforeRestore(enabled) {
    this.askBeforeRestore = enabled;
    localStorage.setItem(STORAGE_KEYS.ASK_BEFORE_RESTORE, String(enabled));
    
    // Limpiar elección recordada cuando se activa "preguntar"
    if (enabled) {
      ConfirmDialog.clearRememberedChoice('restore-last-session');
    }
  }
  
  /**
   * Actualiza la visibilidad de la opción "preguntar antes de restaurar"
   */
  _updateAskBeforeRestoreVisibility() {
    if (this.askBeforeRestoreRow) {
      this.askBeforeRestoreRow.style.display = this.restoreOnStart ? 'flex' : 'none';
    }
  }
  
  /**
   * Establece externamente si preguntar antes de restaurar.
   * Útil cuando el usuario marca "no volver a preguntar" en el diálogo.
   * @param {boolean} enabled
   */
  setAskBeforeRestore(enabled) {
    this.askBeforeRestore = enabled;
    localStorage.setItem(STORAGE_KEYS.ASK_BEFORE_RESTORE, String(enabled));
    
    // Actualizar checkbox si existe
    if (this.askBeforeRestoreCheckbox) {
      this.askBeforeRestoreCheckbox.checked = enabled;
    }
  }
  
  /**
   * Indica si debe preguntar antes de restaurar
   * @returns {boolean}
   */
  getAskBeforeRestore() {
    return this.askBeforeRestore;
  }
  
  /**
   * Obtiene el intervalo de autoguardado en ms
   * @returns {number}
   */
  getAutoSaveIntervalMs() {
    return AUTOSAVE_INTERVALS[this.autoSaveInterval] || 0;
  }
  
  /**
   * Indica si debe guardar al salir
   * @returns {boolean}
   */
  getSaveOnExit() {
    return this.saveOnExit;
  }
  
  /**
   * Indica si debe restaurar al inicio
   * @returns {boolean}
   */
  getRestoreOnStart() {
    return this.restoreOnStart;
  }
  
  /**
   * Muestra el estado "actualización disponible" (pendiente de instalar)
   */
  _showUpdateAvailable() {
    this.updateCheckBtn.textContent = t('settings.updates.installAndReload');
    this.updateCheckBtn.classList.add('settings-update-btn--available');
    this.updateStatusElement.textContent = t('settings.updates.pendingInstall');
    this.updateStatusElement.className = 'settings-update-status settings-update-status--available';
    this._isUpdateAvailable = true;
  }
  
  /**
   * Maneja el clic en el botón de actualizaciones.
   * En Electron: abre la página de releases en GitHub.
   * En web (PWA): busca actualizaciones del Service Worker.
   */
  async _handleCheckUpdate() {
    const isElectron = typeof window.oscAPI !== 'undefined';
    
    // En Electron, abrir directamente la página de releases
    if (isElectron) {
      window.open('https://github.com/mesjetiu/SynthiGME-web/releases', '_blank');
      return;
    }
    
    // Si ya hay actualización disponible, instalar y recargar
    if (this._isUpdateAvailable || hasWaitingUpdate()) {
      this.updateCheckBtn.disabled = true;
      this.updateCheckBtn.textContent = t('settings.updates.installing');
      applyUpdate();
      return;
    }
    
    // Buscar actualizaciones
    this.updateCheckBtn.disabled = true;
    this.updateCheckBtn.textContent = t('settings.updates.checking');
    this.updateStatusElement.textContent = '';
    this.updateStatusElement.className = 'settings-update-status';
    
    try {
      const result = await checkForUpdates();
      
      if (result.error) {
        this.updateStatusElement.textContent = t('settings.updates.error');
        this.updateStatusElement.className = 'settings-update-status settings-update-status--error';
      } else if (result.found) {
        this._showUpdateAvailable();
      } else {
        this.updateStatusElement.textContent = t('settings.updates.upToDate');
        this.updateStatusElement.className = 'settings-update-status settings-update-status--ok';
      }
    } catch (err) {
      this.updateStatusElement.textContent = t('settings.updates.error');
      this.updateStatusElement.className = 'settings-update-status settings-update-status--error';
    }
    
    this.updateCheckBtn.disabled = false;
    if (!this._isUpdateAvailable) {
      this.updateCheckBtn.textContent = t('settings.updates.check');
    }
  }
  
  /**
   * Cambia la escala de renderizado
   * @param {number} factor
   */
  _setResolution(factor) {
    if (factor === this.currentResolution) return;
    
    this.currentResolution = factor;
    
    // Guardar en localStorage si "recordar" está activo
    if (this.rememberResolution) {
      localStorage.setItem(STORAGE_KEYS.RESOLUTION, factor);
    }
    
    // Actualizar dropdown si existe
    if (this.resolutionSelect) {
      this.resolutionSelect.value = String(factor);
    }
    
    // Notificar
    if (this.onResolutionChange) {
      this.onResolutionChange(factor);
    }
    
    // Notificar al sistema de navegación
    if (typeof window.__synthSetResolutionFactor === 'function') {
      window.__synthSetResolutionFactor(factor);
    }
    
    // Mostrar toast de feedback (con warning si es móvil y factor > threshold)
    if (this.isMobile && factor > this.mobileWarningThreshold) {
      showToast(t('toast.resolution.mobileWarning', { factor }), { level: 'warning' });
    } else {
      showToast(t('toast.resolution', { factor }));
    }
  }
  
  /**
   * Actualiza los textos del modal (para cambio de idioma en caliente)
   */
  _updateTexts() {
    if (this.titleElement) {
      this.titleElement.textContent = t('settings.title');
    }
    
    if (this.languageTitleElement) {
      this.languageTitleElement.textContent = t('settings.language');
    }
    
    if (this.resolutionTitleElement) {
      this.resolutionTitleElement.textContent = t('settings.scale');
    }
    
    if (this.resolutionDescElement) {
      this.resolutionDescElement.textContent = t('settings.scale.description');
    }
    
    // Actualizar sección de actualizaciones
    if (this.updatesTitleElement) {
      this.updatesTitleElement.textContent = t('settings.updates');
    }
    
    if (this.versionLabelElement) {
      this.versionLabelElement.textContent = t('settings.updates.version');
    }
    
    if (this.updateCheckBtn && !this.updateCheckBtn.disabled) {
      if (this._isUpdateAvailable) {
        this.updateCheckBtn.textContent = t('settings.updates.install');
      } else {
        this.updateCheckBtn.textContent = t('settings.updates.check');
      }
    }
    
    if (this.updateStatusElement) {
      const statusClass = this.updateStatusElement.className;
      if (statusClass.includes('--available')) {
        this.updateStatusElement.textContent = t('settings.updates.available');
      } else if (statusClass.includes('--ok')) {
        this.updateStatusElement.textContent = t('settings.updates.upToDate');
      } else if (statusClass.includes('--error')) {
        this.updateStatusElement.textContent = t('settings.updates.error');
      }
    }
    
    // Actualizar opciones de idioma
    if (this.languageSelect) {
      const options = this.languageSelect.querySelectorAll('option');
      options.forEach(opt => {
        opt.textContent = t(`settings.language.${opt.value}`);
      });
    }
    
    // Actualizar sección de autoguardado
    if (this.autoSaveTitleElement) {
      this.autoSaveTitleElement.textContent = t('settings.autosave');
    }
    
    if (this.autoSaveDescElement) {
      this.autoSaveDescElement.textContent = t('settings.autosave.description');
    }
    
    if (this.intervalLabelElement) {
      this.intervalLabelElement.textContent = t('settings.autosave.interval');
    }
    
    if (this.intervalSelect) {
      const options = this.intervalSelect.querySelectorAll('option');
      options.forEach(opt => {
        opt.textContent = t(`settings.autosave.interval.${opt.value}`);
      });
    }
    
    if (this.saveOnExitLabelElement) {
      this.saveOnExitLabelElement.textContent = t('settings.autosave.onExit');
    }
    
    if (this.restoreOnStartLabelElement) {
      this.restoreOnStartLabelElement.textContent = t('settings.autosave.restoreOnStart');
    }
    
    if (this.askBeforeRestoreLabelElement) {
      this.askBeforeRestoreLabelElement.textContent = t('settings.autosave.askBeforeRestore');
    }
    
    // Actualizar sección de wake lock
    if (this.wakeLockTitleElement) {
      this.wakeLockTitleElement.textContent = t('settings.wakelock');
    }
    
    if (this.wakeLockDescElement) {
      const isSupported = WakeLockManager.isSupported();
      this.wakeLockDescElement.textContent = isSupported 
        ? t('settings.wakelock.description')
        : t('settings.wakelock.unsupported');
    }
    
    if (this.wakeLockLabelElement) {
      this.wakeLockLabelElement.textContent = t('settings.wakelock');
    }
    
    // Actualizar sección de telemetría
    if (this.telemetryTitleElement) {
      this.telemetryTitleElement.textContent = t('settings.telemetry');
    }
    if (this.telemetryDescElement) {
      this.telemetryDescElement.textContent = t('settings.telemetry.description');
    }
    if (this.telemetryEnabledLabelElement) {
      this.telemetryEnabledLabelElement.textContent = t('settings.telemetry.label');
    }
    
    // Actualizar sección de confirmación de reinicio
    if (this.confirmResetLabelElement) {
      this.confirmResetLabelElement.textContent = t('settings.synth.confirmReset');
    }
    
    // Actualizar sección de reset
    if (this.resetTitleElement) {
      this.resetTitleElement.textContent = t('settings.reset');
    }
    
    if (this.resetDescElement) {
      this.resetDescElement.textContent = t('settings.reset.description');
    }
    
    if (this.resetBtn) {
      this.resetBtn.textContent = t('settings.reset.button');
    }
    
    // Actualizar sección de grabación
    if (this.recordingTitleElement) {
      this.recordingTitleElement.textContent = t('settings.recording');
    }
    
    if (this.recordingDescElement) {
      this.recordingDescElement.textContent = t('settings.recording.description');
    }
    
    if (this.recordingSettingsBtn) {
      this.recordingSettingsBtn.textContent = t('settings.recording.configure');
    }
    
    // Actualizar aria-label del botón cerrar
    const closeBtn = this.modal?.querySelector('.settings-modal__close');
    if (closeBtn) {
      closeBtn.setAttribute('aria-label', t('settings.close'));
    }
    
    // Actualizar pestañas
    if (this.tabButtons) {
      if (this.tabButtons.general) this.tabButtons.general.textContent = t('settings.tab.general');
      if (this.tabButtons.interface) this.tabButtons.interface.textContent = t('settings.tab.interface');
      if (this.tabButtons.audio) this.tabButtons.audio.textContent = t('settings.tab.audio');
      if (this.tabButtons.advanced) this.tabButtons.advanced.textContent = t('settings.tab.advanced');
      if (this.tabButtons.about) this.tabButtons.about.textContent = t('settings.tab.about');
    }
    
    // Actualizar sección de pines inactivos
    if (this.inactivePinsTitleElement) {
      this.inactivePinsTitleElement.textContent = t('settings.display.inactivePins');
    }
    if (this.inactivePinsDescElement) {
      this.inactivePinsDescElement.textContent = t('settings.display.inactivePins.description');
    }
    if (this.inactivePinsLabelElement) {
      this.inactivePinsLabelElement.textContent = t('settings.display.inactivePins.show');
    }
    
    // Actualizar sección de rasterización adaptativa
    if (this.sharpRasterizeTitleElement) {
      this.sharpRasterizeTitleElement.textContent = t('settings.display.sharpRasterize');
    }
    if (this.sharpRasterizeDescElement) {
      this.sharpRasterizeDescElement.textContent = t('settings.display.sharpRasterize.description');
    }
    if (this.sharpRasterizeLabelElement) {
      this.sharpRasterizeLabelElement.textContent = t('settings.display.sharpRasterize.enable');
    }
    
    // Actualizar sección de formato del display del secuenciador
    if (this.seqDisplayFormatTitleElement) {
      this.seqDisplayFormatTitleElement.textContent = t('settings.display.seqDisplayFormat');
    }
    if (this.seqDisplayFormatDescElement) {
      this.seqDisplayFormatDescElement.textContent = t('settings.display.seqDisplayFormat.description');
    }
    
    // Actualizar sección de modo de renderizado
    if (this.vistaGeneralTitleElement) {
      this.vistaGeneralTitleElement.textContent = t('settings.display.vistaGeneral');
      this.vistaGeneralDescElement.textContent = t('settings.display.vistaGeneral.description');
      for (const [valor, label] of Object.entries(this.vistaGeneralLabels || {})) {
        label.textContent = t(`settings.display.vistaGeneral.${valor}`);
      }
      this.inclinacionLabel.textContent = t('settings.display.inclinacionPupitre');
      this.inclinacionPorDefecto.textContent = t('settings.display.porDefecto', { valor: `${PROPORCIONES_MUEBLE.inclinacion.porDefecto}°` });
      if (this.modoTrabajoTitleElement) {
        this.modoTrabajoTitleElement.textContent = t('settings.display.modoTrabajo');
        this.modoTrabajoDescElement.textContent = t('settings.display.modoTrabajo.description');
        for (const [valor, label] of Object.entries(this.modoTrabajoLabels || {})) {
          label.textContent = t(`settings.display.modoTrabajo.${valor}`);
        }
      }
      if (this.luzArmarioLabel) this.luzArmarioLabel.textContent = t('settings.display.luzArmario');
    }
    
    // Actualizar sección de paneles flotantes (PiP)
    if (this.pipTitleElement) {
      this.pipTitleElement.textContent = t('settings.display.pip');
    }
    if (this.pipDescElement) {
      this.pipDescElement.textContent = t('settings.display.pip.description');
    }
    if (this.pipRememberLabelElement) {
      this.pipRememberLabelElement.textContent = t('settings.display.pip.remember');
    }
    
    // Actualizar sección de información de parámetros
    if (this.paramInfoTitleElement) {
      this.paramInfoTitleElement.textContent = t('settings.display.paramInfo');
    }
    if (this.paramInfoDescElement) {
      this.paramInfoDescElement.textContent = t('settings.display.paramInfo.description');
    }
    if (this.tooltipVoltageLabelElement) {
      this.tooltipVoltageLabelElement.textContent = t('settings.display.paramInfo.voltage');
    }
    if (this.tooltipAudioLabelElement) {
      this.tooltipAudioLabelElement.textContent = t('settings.display.paramInfo.audio');
    }
    
    // Actualizar sección de efecto glow
    if (this.glowTitleElement) {
      this.glowTitleElement.textContent = t('settings.display.glow');
    }
    if (this.glowDescElement) {
      this.glowDescElement.textContent = t('settings.display.glow.description');
    }
    if (this._glowRadios) {
      for (const presetId of getGlowPresetIds()) {
        const label = this._glowRadios[presetId]?.parentElement?.querySelector('label');
        if (label) {
          label.textContent = t(`settings.display.glow.${presetId}`);
        }
      }
    }
    
    // Actualizar sección de respuesta de faders
    if (this.faderResponseTitleElement) {
      this.faderResponseTitleElement.textContent = t('settings.display.faderResponse');
    }
    if (this.faderResponseDescElement) {
      this.faderResponseDescElement.textContent = t('settings.display.faderResponse.description');
    }
    if (this.faderLinearLabelElement) {
      this.faderLinearLabelElement.textContent = t('settings.display.faderResponse.linear');
    }
    
    // Actualizar sección de estilo de knobs
    if (this.knobStyleTitleElement) {
      this.knobStyleTitleElement.textContent = t('settings.display.knobStyle');
    }
    if (this.knobStyleDescElement) {
      this.knobStyleDescElement.textContent = t('settings.display.knobStyle.description');
    }
    
    // Actualizar sección "Acerca de"
    if (this.aboutDescElement) {
      this.aboutDescElement.textContent = t('settings.about.description');
    }
    if (this.aboutInfoTitleElement) {
      this.aboutInfoTitleElement.textContent = t('settings.about.info');
    }
    if (this.aboutVersionLabelElement) {
      this.aboutVersionLabelElement.textContent = t('settings.about.version');
    }
    if (this.aboutAuthorLabelElement) {
      this.aboutAuthorLabelElement.textContent = t('settings.about.author');
    }
    if (this.aboutLicenseLabelElement) {
      this.aboutLicenseLabelElement.textContent = t('settings.about.license');
    }
    this._pintarCorreo();
    if (this.aboutLinksTitleElement) {
      this.aboutLinksTitleElement.textContent = t('settings.about.links');
    }
    if (this.aboutRepoLinkElement) {
      this.aboutRepoLinkElement.textContent = t('settings.about.repository');
    }
    if (this.aboutIssuesLinkElement) {
      this.aboutIssuesLinkElement.textContent = t('settings.about.issues');
    }
    if (this.aboutTelegramLinkElement) {
      this.aboutTelegramLinkElement.textContent = t('settings.about.telegram');
    }
    if (this.aboutOriginalLinkElement) {
      this.aboutOriginalLinkElement.textContent = t('settings.about.originalProject');
    }
    if (this.aboutCreditsTitleElement) {
      this.aboutCreditsTitleElement.textContent = t('settings.about.credits');
    }
    if (this.aboutAppIconsLabelElement) {
      this.aboutAppIconsLabelElement.textContent = t('settings.about.credits.appIcons');
    }
    if (this.aboutUiIconsLabelElement) {
      this.aboutUiIconsLabelElement.textContent = t('settings.about.credits.uiIcons');
    }
    if (this.aboutInspirationLabelElement) {
      this.aboutInspirationLabelElement.textContent = t('settings.about.credits.inspiration');
    }
    if (this.aboutFundingTitleElement) {
      this.aboutFundingTitleElement.textContent = t('settings.about.funding');
    }
    if (this.aboutFundingDescElement) {
      this.aboutFundingDescElement.textContent = t('settings.about.funding.description');
    }
    
    // Shortcuts section
    if (this.shortcutsTitleElement) {
      this.shortcutsTitleElement.textContent = t('settings.shortcuts');
    }
    if (this.shortcutsDescElement) {
      this.shortcutsDescElement.textContent = t('settings.shortcuts.description');
    }
    if (this.resetShortcutsButton) {
      this.resetShortcutsButton.textContent = t('settings.shortcuts.resetDefaults');
    }
    // Update shortcut row labels and empty placeholders
    if (this.shortcutInputs) {
      const rows = this.modal?.querySelectorAll('.settings-shortcut-row');
      rows?.forEach(row => {
        const label = row.querySelector('.settings-shortcut-label');
        if (label?.dataset.i18n) {
          label.textContent = t(label.dataset.i18n);
        }
        const input = row.querySelector('.settings-shortcut-input');
        if (input?.classList.contains('empty')) {
          input.value = t('settings.shortcuts.none');
        }
      });
    }
    
    // ─────────────────────────────────────────────────────────────────────
    // Actualizar sección de optimizaciones
    // ─────────────────────────────────────────────────────────────────────
    if (this.optimizationsTitleElement) {
      this.optimizationsTitleElement.textContent = t('settings.optimizations');
    }
    if (this.optimizationsDescElement) {
      this.optimizationsDescElement.textContent = t('settings.optimizations.description');
    }
    if (this.optimizationsDebugLabelElement) {
      this.optimizationsDebugLabelElement.textContent = t('settings.optimizations.debugGlobal');
    }
    
    // Subsección: Dormancy
    if (this.dormancyTitleElement) {
      this.dormancyTitleElement.textContent = t('settings.dormancy');
    }
    if (this.dormancyDescElement) {
      this.dormancyDescElement.textContent = t('settings.dormancy.description');
    }
    if (this.dormancyEnabledLabelElement) {
      this.dormancyEnabledLabelElement.textContent = t('settings.dormancy.enabled');
    }
    if (this.dormancyDebugLabelElement) {
      this.dormancyDebugLabelElement.textContent = t('settings.dormancy.debug');
    }
    
    // Subsección: Filter Bypass
    if (this.filterBypassTitleElement) {
      this.filterBypassTitleElement.textContent = t('settings.filterBypass');
    }
    if (this.filterBypassDescElement) {
      this.filterBypassDescElement.textContent = t('settings.filterBypass.description');
    }
    if (this.filterBypassEnabledLabelElement) {
      this.filterBypassEnabledLabelElement.textContent = t('settings.filterBypass.enabled');
    }
    if (this.filterBypassDebugLabelElement) {
      this.filterBypassDebugLabelElement.textContent = t('settings.filterBypass.debug');
    }
    
    // Subsección: Latency Mode
    if (this.latencyModeTitleElement) {
      this.latencyModeTitleElement.textContent = t('settings.latencyMode');
    }
    if (this.latencyModeDescElement) {
      this.latencyModeDescElement.textContent = t('settings.latencyMode.description');
    }
    if (this.latencyModeSelect) {
      const labelMap = {
        'interactive': 'settings.latencyMode.interactive',
        'balanced': 'settings.latencyMode.balanced',
        'playback': 'settings.latencyMode.playback',
        '0.1': 'settings.latencyMode.safe',
        '0.2': 'settings.latencyMode.maximum'
      };
      const options = this.latencyModeSelect.querySelectorAll('option');
      options.forEach(opt => {
        const label = labelMap[opt.value];
        if (label) opt.textContent = t(label);
      });
    }
  }
  
  /**
   * Limpieza
   */
  destroy() {
    if (this._unsubscribeLocale) this._unsubscribeLocale();
    if (this.overlay && this.overlay.parentNode) {
      this.overlay.parentNode.removeChild(this.overlay);
    }
  }
}
