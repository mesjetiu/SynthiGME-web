// Modal de configuración de audio del sistema
// Permite rutear las salidas lógicas del Synthi a las salidas físicas del sistema
// Soporta configuraciones multicanal (estéreo, 5.1, 7.1, etc.)

import { t, rotular, onLocaleChange } from '../i18n/index.js';
import { createLogger } from '../utils/logger.js';
import { latenciaElegida } from '../utils/audio.js';
import { esTarjetaNuestra, sinNativo, tomas } from '../multicanal.js';
import { STORAGE_KEYS, OUTPUT_CHANNELS, INPUT_CHANNELS, DEFAULT_PHYSICAL_CHANNELS } from '../utils/constants.js';

/** Envíos y retornos para equipo externo del panel 2 (cuatro y cuatro) */
const TREATMENT_DEVICE_COUNT = 4;

// De serie, en multicanal, van a sus tomas, que son las últimas: detrás de las cuatro mezclas y las
// ocho salidas, y de los ocho Input Amplifiers. El programa nativo no las tiene.
const ENVIO_A_SU_TOMA = (envio, toma) => toma === 12 + envio;
const RETORNO_A_SU_TOMA = (toma, retorno) => toma === 8 + retorno;

const log = createLogger('AudioSettingsModal');

/** Prebúferes de PipeWire (ms) y el nombre de cada uno */
const PREBUFFER_MULTICANAL = { 10: 'veryLow', 21: 'low', 42: 'normal', 85: 'high', 170: 'veryHigh' };

/**
 * Clase que maneja la ventana modal de configuración de audio del sistema.
 * Permite mapear N salidas lógicas a N salidas físicas de forma aditiva.
 * La matriz se reconstruye dinámicamente cuando cambia el número de canales.
 */
export class AudioSettingsModal {
  /**
   * @param {Object} options
   * @param {number} [options.outputCount=8] - Número de salidas lógicas del sintetizador
   * @param {number} [options.inputCount=8] - Número de entradas lógicas (reservado, no funcional aún)
   * @param {number} [options.physicalChannels=2] - Número inicial de canales físicos
   * @param {string[]} [options.channelLabels] - Etiquetas para los canales físicos
   * @param {Function} [options.onRoutingChange] - Callback cuando cambia el ruteo
   * @param {Function} [options.onOutputDeviceChange] - Callback cuando cambia dispositivo de salida
   * @param {Function} [options.onInputDeviceChange] - Callback cuando cambia dispositivo de entrada
   */
  constructor(options = {}) {
    const { 
      outputCount = OUTPUT_CHANNELS, 
      inputCount = INPUT_CHANNELS, 
      physicalChannels = DEFAULT_PHYSICAL_CHANNELS,
      physicalInputChannels = 2,
      channelLabels = ['L', 'R'],
      inputChannelLabels = ['Mic/L', 'R'],
      onRoutingChange,
      onInputRoutingChange,
      onInputMultichannelRoutingChange, // Puerto PipeWire → Input Amplifiers
      onOutputDeviceChange, 
      onInputDeviceChange,
      onMicrophoneGranted,
      onStereoBusRoutingChange,  // Callback para cambios en routing de stereo buses
      onTreatmentSendRoutingChange,   // Envío externo → canales físicos
      onTreatmentReturnRoutingChange, // Entrada del sistema → retorno externo
      onTreatmentReturnMultichannelRoutingChange // Puerto PipeWire → retorno externo
    } = options;
    
    this.outputCount = outputCount;
    this.inputCount = inputCount;  // 8 Input Amplifiers del Synthi
    
    // ─────────────────────────────────────────────────────────────────────────
    // CONFIGURACIÓN MULTICANAL
    // ─────────────────────────────────────────────────────────────────────────
    // physicalChannels: número de canales físicos del dispositivo actual
    // channelLabels: etiquetas descriptivas para cada canal (L, R, C, LFE, etc.)
    // ─────────────────────────────────────────────────────────────────────────
    this.physicalChannels = physicalChannels;
    this.channelLabels = channelLabels;
    
    // Canales de entrada del sistema (Mic/Line)
    this.physicalInputChannels = physicalInputChannels;
    this.inputChannelLabels = inputChannelLabels;
    
    this.onRoutingChange = onRoutingChange;
    this.onInputRoutingChange = onInputRoutingChange;
    this.onInputMultichannelRoutingChange = onInputMultichannelRoutingChange;
    this.onOutputDeviceChange = onOutputDeviceChange;
    this.onInputDeviceChange = onInputDeviceChange;
    this.onMicrophoneGranted = onMicrophoneGranted;
    this.onStereoBusRoutingChange = onStereoBusRoutingChange;
    this.onTreatmentSendRoutingChange = onTreatmentSendRoutingChange;
    this.onTreatmentReturnRoutingChange = onTreatmentReturnRoutingChange;
    this.onTreatmentReturnMultichannelRoutingChange = onTreatmentReturnMultichannelRoutingChange;
    
    // Stereo bus labels y conteo - van PRIMERO en la matriz
    this.stereoBusLabels = ['Pan1-4L', 'Pan1-4R', 'Pan5-8L', 'Pan5-8R'];
    this.stereoBusCount = this.stereoBusLabels.length; // 4
    this.totalOutputSources = this.stereoBusCount + this.outputCount; // 12
    
    // Modo de salida: 'stereo' (normal) o 'multichannel' (12 canales PipeWire)
    // IMPORTANTE: Inicializar ANTES de cargar stereo bus routing para usar la clave correcta
    this.outputMode = localStorage.getItem(STORAGE_KEYS.OUTPUT_MODE) || 'stereo';
    // El elegido en la sesión anterior: se nace en estéreo y restoreMultichannelIfSaved lo activa
    this.savedOutputMode = this.outputMode;
    this.multichannelAvailable = false;  // Se detecta en _checkMultichannelAvailability
    
    // Stereo bus routing: Pan 1-4 (A) y Pan 5-8 (B) a canales físicos
    // Por defecto depende del modo (estéreo vs multicanal)
    const loadedStereoBusRouting = this._loadStereoBusRouting();
    this.stereoBusRouting = loadedStereoBusRouting || this._getDefaultStereoBusRouting();

    // Envíos y retornos para equipo externo (panel 2, «Treatment Sends» y
    // «Treatment Returns»): el equipo externo son los canales físicos. En
    // estéreo nacen sin rutear: el envío no sale y el retorno queda en silencio.
    this.treatmentCount = TREATMENT_DEVICE_COUNT;
    this.treatmentSendLabels = Array.from({ length: this.treatmentCount }, (_, i) => `Send ${i + 1}`);
    this.treatmentReturnLabels = Array.from({ length: this.treatmentCount }, (_, i) => `Ret${i + 1}`);
    this.treatmentSendRouting = this._loadTreatmentSendRouting()
      || this._emptyRouting(this.treatmentCount, this.physicalChannels);
    
    // Callbacks para cambios de modo
    this.onOutputModeChange = options.onOutputModeChange;
    
    // Dispositivos seleccionados (solo relevante en modo estéreo)
    this.selectedOutputDevice = localStorage.getItem(STORAGE_KEYS.OUTPUT_DEVICE) || 'default';
    this.selectedInputDevice = localStorage.getItem(STORAGE_KEYS.INPUT_DEVICE) || 'default';
    // El rechazo del micrófono se recuerda sólo mientras la página está abierta, para no
    // entrar en bucle (Chrome móvil). Guardado, concederlo luego en el navegador no servía
    // de nada: no se volvía a pedir nunca.
    this._micDenegado = false;
    localStorage.removeItem(STORAGE_KEYS.MIC_PERMISSION_DENIED);
    this.availableOutputDevices = [];
    this.availableInputDevices = [];
    
    // Elementos de selectores
    this.outputDeviceSelect = null;
    this.inputDeviceSelect = null;
    this.outputModeRadios = null;  // Radios para estéreo/multicanal
    
    // Elemento para mostrar información de canales
    this.channelInfoElement = null;
    
    // Contenedor de la matriz (para reconstrucción dinámica)
    this.matrixContainer = null;
    
    // Estado de ruteo de SALIDA: cada salida lógica tiene un array de booleanos por canal físico
    // outputRouting[busIndex][channelIndex] = boolean
    // IMPORTANTE: NO cargar el ruteo aquí - se carga en updatePhysicalChannels cuando
    // sabemos el número real de canales. Esto evita el bug de guardar/cargar en claves incorrectas.
    this.outputRouting = null;
    this._routingInitialized = false;
    
    // Estado de ruteo de ENTRADA: cada entrada del sistema tiene un array de booleanos por Input Amplifier
    // inputRouting[systemInputIndex][synthChannelIndex] = boolean
    const loadedInputRouting = this._loadInputRouting();
    this.inputRouting = loadedInputRouting || this._getDefaultInputRouting();
    
    if (loadedInputRouting) {
      log.info(' Input routing loaded from localStorage:', this.inputRouting);
    } else {
      log.info(' Using default input routing (no saved data)');
    }
    
    // Estado de ruteo de ENTRADA MULTICANAL: tomas de PipeWire → 8 Input Amplifiers
    // inputMultichannelRouting[pipeWirePort][synthChannelIndex] = boolean
    this.inputMultichannelLabels = tomas().entradas;
    const loadedInputMcRouting = this._loadInputMultichannelRouting();
    this.inputMultichannelRouting = loadedInputMcRouting || this._getDefaultInputMultichannelRouting();

    // Entradas físicas → retornos externos: [entrada][retorno] = boolean
    this.treatmentReturnRouting = this._loadTreatmentRouting(
      STORAGE_KEYS.TREATMENT_RETURN_ROUTING, this.physicalInputChannels, this.treatmentCount
    ) || this._emptyRouting(this.physicalInputChannels, this.treatmentCount);
    this.treatmentReturnMultichannelRouting = this._loadTreatmentRouting(
      STORAGE_KEYS.TREATMENT_RETURN_ROUTING_MULTICHANNEL, this.inputMultichannelLabels.length, this.treatmentCount, RETORNO_A_SU_TOMA
    ) || this._defaultReturnMultichannelRouting();
    
    // Elementos DOM
    this.overlay = null;
    this.modal = null;
    this.isOpen = false;
    
    // Array de botones toggle para actualización dinámica
    this.outputToggleButtons = [];
    this.inputToggleButtons = [];
    
    // Contenedor de matriz de entrada
    this.inputMatrixContainer = null;
    
    // Referencias a elementos con texto traducible
    this._textElements = {};
    
    this._create();
    
    // Escuchar cambios de idioma para actualizar textos
    this._unsubscribeLocale = onLocaleChange(() => this._updateTexts());
  }

  /**
   * Devuelve el ruteo por defecto para Out 1-8.
   * - Estéreo: Todo OFF (el audio principal va por stereo buses Pan 1-4 / Pan 5-8)
   * - Multicanal: Diagonal para Out 1-8 → canales 5-12
   *   (Los canales 1-4 son para stereo buses Pan 1-4 L/R y Pan 5-8 L/R)
   */
  _getDefaultRouting() {
    const isMultichannel = this.outputMode === 'multichannel';
    
    return Array.from({ length: this.outputCount }, (_, busIdx) => 
      Array.from({ length: this.physicalChannels }, (_, chIdx) => {
        if (isMultichannel) {
          // Multicanal: cada bus Out 1-8 va a su canal correspondiente (diagonal)
          // Bus 0 (Out 1) → canal 4 (índice 4), Bus 1 (Out 2) → canal 5 (índice 5), etc.
          return chIdx === (busIdx + 4);
        } else {
          // Estéreo: todo OFF (el audio va por stereo buses)
          return false;
        }
      })
    );
  }

  /**
   * Obtiene la clave de storage según el modo de salida (estéreo vs multicanal).
   * Usa outputMode en lugar de physicalChannels para consistencia:
   * - Durante la inicialización, physicalChannels puede ser 2 aunque outputMode sea 'multichannel'
   * - Esto garantiza que cargamos/guardamos en la clave correcta
   * @returns {string}
   */
  _getRoutingStorageKey() {
    return this.outputMode === 'multichannel' 
      ? STORAGE_KEYS.AUDIO_ROUTING_MULTICHANNEL 
      : STORAGE_KEYS.AUDIO_ROUTING;
  }

  /**
   * Carga el ruteo desde localStorage.
   * Usa claves diferentes para estéreo y multicanal.
   * NO redimensiona el array - lo devuelve tal como está guardado.
   * El redimensionamiento ocurre en updatePhysicalChannels() cuando se conocen los canales reales.
   * 
   * @returns {boolean[][]|null} - Matriz de ruteo o null si no hay datos guardados
   */
  _loadRouting() {
    try {
      const storageKey = this._getRoutingStorageKey();
      const saved = localStorage.getItem(storageKey);
      if (!saved) {
        return null;
      }
      
      const parsed = JSON.parse(saved);
      if (!Array.isArray(parsed)) return null;
      
      // Cargar tal cual está guardado, sin redimensionar
      // El redimensionamiento ocurre después en updatePhysicalChannels()
      return Array.from({ length: this.outputCount }, (_, busIdx) => {
        const savedBus = parsed[busIdx];
        
        if (Array.isArray(savedBus)) {
          // Devolver el array tal cual (puede tener diferente tamaño que physicalChannels)
          return [...savedBus];
        } else if (savedBus && typeof savedBus.left === 'boolean') {
          // Formato legacy: {left, right} → convertir a array de 2 elementos
          return [savedBus.left, savedBus.right];
        }
        
        // Sin datos guardados para este bus, devolver array vacío
        // Se rellenará con defaults cuando se llame a updatePhysicalChannels
        return [];
      });
    } catch (e) {
      log.warn(' Error loading routing from localStorage:', e);
      return null;
    }
  }

  /**
   * Guarda una matriz de ruteo sin perder lo que ya hubiera de canales que el aparato de
   * ahora no tiene: si no, abrir la aplicación o desenchufar una interfaz de 8 canales
   * recortaba el ruteo a los 2 del altavoz, para siempre.
   * @param {string} clave
   * @param {boolean[][]} matriz
   * @private
   */
  _guardarMatriz(clave, matriz) {
    let guardada = null;
    try { guardada = JSON.parse(localStorage.getItem(clave)); } catch (e) { /* corrupta: se pisa */ }
    if (Array.isArray(guardada) && Array.isArray(matriz)) {
      matriz = Array.from({ length: Math.max(matriz.length, guardada.length) }, (_, i) => {
        const vieja = Array.isArray(guardada[i]) ? guardada[i] : [];
        return matriz[i] ? [...matriz[i], ...vieja.slice(matriz[i].length)] : vieja;
      });
    }
    localStorage.setItem(clave, JSON.stringify(matriz));
  }

  /**
   * Guarda el ruteo actual en localStorage.
   * Usa claves diferentes para estéreo y multicanal.
   */
  _saveRouting() {
    try {
      const storageKey = this._getRoutingStorageKey();
      this._guardarMatriz(storageKey, this.outputRouting);
    } catch (e) {
      log.warn('[AudioSettingsModal] Error saving routing to localStorage:', e);
    }
  }

  // ═════════════════════════════════════════════════════════════════════════════
  // STEREO BUSES: Pan 1-4 (A) y Pan 5-8 (B)
  // ═════════════════════════════════════════════════════════════════════════════
  // Dos buses estéreo que mezclan canales con panning:
  //   - Pan 1-4 (A): Mezcla Out 1-4 con sus pans respectivos
  //   - Pan 5-8 (B): Mezcla Out 5-8 con sus pans respectivos
  // Cada uno se puede rutear a cualquier par de canales físicos.
  // ═════════════════════════════════════════════════════════════════════════════

  /**
   * Obtiene la clave de storage para stereo bus routing según el modo.
   * @returns {string}
   */
  _getStereoBusRoutingStorageKey() {
    return this.outputMode === 'multichannel'
      ? STORAGE_KEYS.STEREO_BUS_ROUTING_MULTICHANNEL
      : STORAGE_KEYS.STEREO_BUS_ROUTING;
  }

  /**
   * Devuelve el routing por defecto de stereo buses según el modo.
   * Estructura: array de 4 filas (Pan1-4L, Pan1-4R, Pan5-8L, Pan5-8R)
   * Cada fila es un array de booleanos para cada canal físico.
   * - Estéreo: Pan1-4L→ch0, Pan1-4R→ch1, Pan5-8L→ch0, Pan5-8R→ch1
   * - Multicanal: Pan1-4L→ch0, Pan1-4R→ch1, Pan5-8L→ch2, Pan5-8R→ch3
   * @returns {boolean[][]}
   */
  _getDefaultStereoBusRouting() {
    const channelCount = this.physicalChannels || 2;
    
    if (this.outputMode === 'multichannel') {
      return [
        Array.from({ length: channelCount }, (_, i) => i === 0),  // Pan1-4L → ch0
        Array.from({ length: channelCount }, (_, i) => i === 1),  // Pan1-4R → ch1
        Array.from({ length: channelCount }, (_, i) => i === 2),  // Pan5-8L → ch2
        Array.from({ length: channelCount }, (_, i) => i === 3),  // Pan5-8R → ch3
      ];
    } else {
      return [
        Array.from({ length: channelCount }, (_, i) => i === 0),  // Pan1-4L → L
        Array.from({ length: channelCount }, (_, i) => i === 1),  // Pan1-4R → R
        Array.from({ length: channelCount }, (_, i) => i === 0),  // Pan5-8L → L
        Array.from({ length: channelCount }, (_, i) => i === 1),  // Pan5-8R → R
      ];
    }
  }

  /**
   * Carga el routing de stereo buses desde localStorage.
   * @returns {boolean[][]|null}
   */
  _loadStereoBusRouting() {
    try {
      const storageKey = this._getStereoBusRoutingStorageKey();
      const saved = localStorage.getItem(storageKey);
      if (!saved) return null;
      const parsed = JSON.parse(saved);
      
      if (!Array.isArray(parsed) || parsed.length !== 4) return null;
      
      // Adaptar al número actual de canales físicos
      const channelCount = this.physicalChannels || 2;
      return parsed.map(row => 
        Array.from({ length: channelCount }, (_, chIdx) => 
          Array.isArray(row) && row[chIdx] === true
        )
      );
    } catch (e) {
      log.warn(' Error loading stereo bus routing:', e);
      return null;
    }
  }

  /**
   * Guarda el routing de stereo buses en localStorage.
   */
  _saveStereoBusRouting() {
    try {
      const storageKey = this._getStereoBusRoutingStorageKey();
      this._guardarMatriz(storageKey, this.stereoBusRouting);
    } catch (e) {
      log.warn('[AudioSettingsModal] Error saving stereo bus routing:', e);
    }
  }

  /**
   * Aplica el routing de stereo buses al engine.
   * Debe llamarse al iniciar para sincronizar estado.
   * @param {Function} setStereoBusRouting - Función del engine para aplicar routing
   *   Firma: setStereoBusRouting(stereoBusIndex, channelGains[])
   */
  applyStereoBusRoutingToEngine(setStereoBusRouting) {
    if (!setStereoBusRouting) return;
    
    for (let rowIdx = 0; rowIdx < this.stereoBusCount; rowIdx++) {
      const routing = this.stereoBusRouting[rowIdx] || [];
      const channelGains = routing.map(active => active ? 1.0 : 0.0);
      setStereoBusRouting(rowIdx, channelGains);
    }
    log.info(' Stereo bus routing applied to engine:', this.stereoBusRouting);
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // ENVÍOS Y RETORNOS PARA EQUIPO EXTERNO (panel 2)
  // ═══════════════════════════════════════════════════════════════════════════
  // Envíos: 4 filas más en la matriz de salida (Send 1-4 → canales físicos),
  //   con su clave por modo (estéreo / multicanal), como los stereo buses.
  // Retornos: 4 columnas más (Ret1-4) en las matrices de entrada, estéreo y
  //   PipeWire. Todo apagado por defecto: un retorno sin ruteo, en silencio.
  // ═══════════════════════════════════════════════════════════════════════════

  /** Matriz de booleanos a false. */
  _emptyRouting(rows, cols) {
    return Array.from({ length: rows }, () => Array(cols).fill(false));
  }

  /**
   * Lee una matriz de booleanos de localStorage adaptada a rows × cols. Las tomas que entonces
   * no había nacen con lo que diga `porDefecto(fila, columna)`.
   * @returns {boolean[][]|null}
   */
  _loadTreatmentRouting(storageKey, rows, cols, porDefecto = () => false) {
    try {
      const saved = localStorage.getItem(storageKey);
      if (!saved) return null;
      const parsed = JSON.parse(saved);
      if (!Array.isArray(parsed)) return null;
      return Array.from({ length: rows }, (_, r) =>
        Array.from({ length: cols }, (_, c) => c < parsed[r]?.length ? parsed[r][c] === true : porDefecto(r, c))
      );
    } catch (e) {
      log.warn(' Error loading treatment routing:', e);
      return null;
    }
  }

  _saveTreatmentRouting(storageKey, routing) {
    try {
      this._guardarMatriz(storageKey, routing);
    } catch (e) {
      log.warn(' Error saving treatment routing:', e);
    }
  }

  /** Ajusta una matriz a rows × cols conservando lo que cabe. */
  _resizeTreatmentRouting(routing, rows, cols) {
    return Array.from({ length: rows }, (_, r) =>
      Array.from({ length: cols }, (_, c) => routing?.[r]?.[c] === true)
    );
  }

  _getTreatmentSendRoutingStorageKey() {
    return this.outputMode === 'multichannel'
      ? STORAGE_KEYS.TREATMENT_SEND_ROUTING_MULTICHANNEL
      : STORAGE_KEYS.TREATMENT_SEND_ROUTING;
  }

  _loadTreatmentSendRouting() {
    return this._loadTreatmentRouting(
      this._getTreatmentSendRoutingStorageKey(), this.treatmentCount, this.physicalChannels || 2, this._envioDeSerie()
    );
  }

  /** En multicanal, cada envío a su toma, si la tiene; en estéreo no salen. */
  _envioDeSerie() {
    return this.outputMode === 'multichannel' ? ENVIO_A_SU_TOMA : () => false;
  }

  _defaultTreatmentSendRouting(cols) {
    return this._emptyRouting(this.treatmentCount, cols).map((row, r) => row.map((_, c) => this._envioDeSerie()(r, c)));
  }

  /** Cada retorno, de su toma, si la tiene. */
  _defaultReturnMultichannelRouting() {
    return this._emptyRouting(this.inputMultichannelLabels.length, this.treatmentCount)
      .map((row, r) => row.map((_, c) => RETORNO_A_SU_TOMA(r, c)));
  }

  _saveTreatmentSendRouting() {
    this._saveTreatmentRouting(this._getTreatmentSendRoutingStorageKey(), this.treatmentSendRouting);
  }

  _saveTreatmentReturnRouting() {
    this._saveTreatmentRouting(STORAGE_KEYS.TREATMENT_RETURN_ROUTING, this.treatmentReturnRouting);
  }

  _saveTreatmentReturnMultichannelRouting() {
    this._saveTreatmentRouting(STORAGE_KEYS.TREATMENT_RETURN_ROUTING_MULTICHANNEL, this.treatmentReturnMultichannelRouting);
  }

  /** @returns {number[]} La fila como ganancias 0/1 */
  _routingGains(row) {
    return (row || []).map(active => active ? 1.0 : 0.0);
  }

  /**
   * Aplica el ruteo de los envíos al engine.
   * @param {Function} [applyFn] - applyFn(sendIndex, channelGains[]);
   *   por defecto, onTreatmentSendRoutingChange
   */
  applyTreatmentSendRoutingToEngine(applyFn = this.onTreatmentSendRoutingChange) {
    if (typeof applyFn !== 'function') return;
    this.treatmentSendRouting.forEach((row, i) => applyFn(i, this._routingGains(row)));
  }

  /** Aplica el ruteo entradas del sistema → retornos (llamar al conectar la entrada). */
  applyTreatmentReturnRoutingToEngine() {
    if (!this.onTreatmentReturnRoutingChange) return;
    this.treatmentReturnRouting.forEach((row, sysIdx) =>
      this.onTreatmentReturnRoutingChange(sysIdx, this._routingGains(row)));
  }

  /** Aplica el ruteo puertos PipeWire → retornos (llamar al activar la entrada multicanal). */
  applyTreatmentReturnMultichannelRoutingToEngine() {
    if (!this.onTreatmentReturnMultichannelRoutingChange) return;
    this.treatmentReturnMultichannelRouting.forEach((row, pwIdx) =>
      this.onTreatmentReturnMultichannelRoutingChange(pwIdx, this._routingGains(row)));
  }

  /**
   * ¿Llega algo al retorno `index` en el modo de entrada actual?
   * @param {number} index - 0 a 3
   * @param {boolean} [multichannel] - true: matriz PipeWire; false: la estéreo
   */
  isTreatmentReturnRouted(index, multichannel = false) {
    const routing = multichannel ? this.treatmentReturnMultichannelRouting : this.treatmentReturnRouting;
    return routing.some(row => row?.[index] === true);
  }

  /**
   * Botón de una celda de ruteo de envíos o retornos.
   * @param {boolean[][]} routing - Matriz de estado (se modifica al pulsar)
   * @param {number} row
   * @param {number} col
   * @param {string} title
   * @param {Function} onToggle - onToggle(row) tras cambiar el estado
   */
  _createTreatmentToggleButton(routing, row, col, title, onToggle) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'routing-matrix__toggle routing-matrix__toggle--treatment';
    const isActive = routing[row]?.[col] === true;
    btn.setAttribute('aria-pressed', String(isActive));
    btn.dataset.treatmentRow = row;
    btn.dataset.treatmentCol = col;
    btn.title = title;
    btn.classList.toggle('routing-matrix__toggle--active', isActive);
    btn.addEventListener('click', () => {
      // La matriz puede haberse rehecho (cambio de modo): leer la actual
      const current = onToggle.routing();
      if (!current[row]) current[row] = [];
      current[row][col] = !(current[row][col] === true);
      const active = current[row][col];
      btn.classList.toggle('routing-matrix__toggle--active', active);
      btn.setAttribute('aria-pressed', String(active));
      onToggle(row);
    });
    return btn;
  }

  /** Cabeceras Ret1-4 para las matrices de entrada. */
  _appendTreatmentReturnHeaders(matrixHeader) {
    this.treatmentReturnLabels.forEach((label, i) => {
      const headerCell = document.createElement('div');
      headerCell.className = 'routing-matrix__header-cell routing-matrix__header-cell--treatment';
      headerCell.textContent = label;
      headerCell.title = `Treatment Return ${i + 1}`;
      matrixHeader.appendChild(headerCell);
    });
  }

  /** Celdas Ret1-4 de una fila de entrada (estéreo o PipeWire). */
  _appendTreatmentReturnButtons(row, rowIdx, rowLabel, multichannel) {
    const onToggle = (r) => {
      if (multichannel) {
        this._saveTreatmentReturnMultichannelRouting();
        this.onTreatmentReturnMultichannelRoutingChange?.(r, this._routingGains(this.treatmentReturnMultichannelRouting[r]));
      } else {
        this._saveTreatmentReturnRouting();
        this.onTreatmentReturnRoutingChange?.(r, this._routingGains(this.treatmentReturnRouting[r]));
      }
    };
    onToggle.routing = () => multichannel ? this.treatmentReturnMultichannelRouting : this.treatmentReturnRouting;
    const buttons = [];
    for (let i = 0; i < this.treatmentCount; i++) {
      const btn = this._createTreatmentToggleButton(
        onToggle.routing(), rowIdx, i, `${rowLabel} → Treatment Return ${i + 1}`, onToggle
      );
      row.appendChild(btn);
      buttons.push(btn);
    }
    return buttons;
  }

  /** Restablece los envíos y avisa al engine. */
  resetTreatmentSendRouting() {
    this.treatmentSendRouting = this._defaultTreatmentSendRouting(this.physicalChannels);
    localStorage.removeItem(this._getTreatmentSendRoutingStorageKey());
    this._saveTreatmentSendRouting();
    this.applyTreatmentSendRoutingToEngine();
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // RUTEO DE ENTRADA (Sistema → Input Amplifiers del Synthi)
  // ═══════════════════════════════════════════════════════════════════════════

  /**
   * Devuelve el ruteo de entrada por defecto: sysIn1 → Ch1, sysIn2 → Ch2
   */
  _getDefaultInputRouting() {
    return Array.from({ length: this.physicalInputChannels }, (_, sysIdx) => 
      Array.from({ length: this.inputCount }, (_, chIdx) => {
        // Por defecto: entrada 0 → canal 0, entrada 1 → canal 1
        return sysIdx === chIdx;
      })
    );
  }

  /**
   * Carga el ruteo de entrada desde localStorage
   * @returns {boolean[][]|null}
   */
  _loadInputRouting() {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.INPUT_ROUTING);
      if (!saved) return null;
      
      const parsed = JSON.parse(saved);
      if (!Array.isArray(parsed)) return null;
      
      // Adaptar al número actual de entradas y canales
      return Array.from({ length: this.physicalInputChannels }, (_, sysIdx) => {
        const savedRow = parsed[sysIdx];
        if (!Array.isArray(savedRow)) {
          // Sin datos para esta entrada, usar default
          return Array.from({ length: this.inputCount }, (_, chIdx) => sysIdx === chIdx);
        }
        return Array.from({ length: this.inputCount }, (_, chIdx) => {
          return savedRow[chIdx] === true;
        });
      });
    } catch (e) {
      log.warn(' Error loading input routing:', e);
      return null;
    }
  }

  /**
   * Guarda el ruteo de entrada en localStorage
   */
  _saveInputRouting() {
    try {
      this._guardarMatriz(STORAGE_KEYS.INPUT_ROUTING, this.inputRouting);
      log.info(' Input routing saved to localStorage');
    } catch (e) {
      log.warn(' Error saving input routing:', e);
    }
  }

  /**
   * Actualiza el número de canales de entrada físicos y reconstruye la matriz.
   * @param {number} channelCount - Nuevo número de canales de entrada
   * @param {string[]} [labels] - Etiquetas para los canales
   */
  updatePhysicalInputChannels(channelCount, labels) {
    const oldCount = this.physicalInputChannels;
    this.physicalInputChannels = channelCount;
    this.inputChannelLabels = labels || this._generateDefaultInputLabels(channelCount);
    
    log.info(` Physical input channels changed: ${oldCount} → ${channelCount}`);
    
    // Reconstruir la matriz de ruteo de entrada para el nuevo número de canales
    // (si vuelven entradas que no estaban, con su ruteo guardado)
    if (channelCount > oldCount) {
      this.inputRouting = this._loadInputRouting() ?? this.inputRouting;
      this.treatmentReturnRouting = this._loadTreatmentRouting(
        STORAGE_KEYS.TREATMENT_RETURN_ROUTING, channelCount, this.treatmentCount
      ) ?? this.treatmentReturnRouting;
    }
    this.inputRouting = Array.from({ length: channelCount }, (_, sysIdx) => {
      if (sysIdx < this.inputRouting.length) {
        // Preservar fila existente
        return this.inputRouting[sysIdx];
      }
      // Nueva entrada: solo conectar a su canal correspondiente
      return Array.from({ length: this.inputCount }, (_, chIdx) => sysIdx === chIdx);
    });
    this.treatmentReturnRouting = this._resizeTreatmentRouting(this.treatmentReturnRouting, channelCount, this.treatmentCount);
    
    // Actualizar info de canales de entrada en la UI
    this._updateInputChannelInfo();
    
    // Reconstruir la matriz visual de entrada
    if (this.inputMatrixContainer) {
      this._buildInputMatrix();
    }
    
    // Guardar el nuevo estado
    this._saveInputRouting();
    this._saveTreatmentReturnRouting();
  }

  /**
   * Genera etiquetas por defecto para canales de entrada
   */
  _generateDefaultInputLabels(count) {
    if (count === 1) return ['Mono'];
    if (count === 2) return ['L', 'R'];
    return Array.from({ length: count }, (_, i) => `In ${i + 1}`);
  }

  /**
   * Actualiza la información de canales de entrada en la UI
   */
  _updateInputChannelInfo() {
    if (!this.inputChannelInfoElement) return;
    this.inputChannelInfoElement.textContent = this.physicalInputChannels === 1 ? t('audio.channel.mono') : 
      this.physicalInputChannels === 2 ? t('audio.channel.stereo') : `${this.physicalInputChannels}ch`;
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // RUTEO DE ENTRADA MULTICANAL (PipeWire → Input Amplifiers y retornos del Synthi)
  // ═══════════════════════════════════════════════════════════════════════════

  /**
   * Devuelve el ruteo de entrada multicanal por defecto: 1:1 diagonal
   * input_amp_1 → Ch1, input_amp_2 → Ch2, etc.
   */
  _getDefaultInputMultichannelRouting() {
    return this.inputMultichannelLabels.map((_, pwIdx) =>
      Array.from({ length: this.inputCount }, (_, chIdx) => pwIdx === chIdx)
    );
  }

  /**
   * Carga el ruteo de entrada multicanal desde localStorage
   * @returns {boolean[][]|null}
   */
  _loadInputMultichannelRouting() {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.INPUT_ROUTING_MULTICHANNEL);
      if (!saved) return null;
      
      const parsed = JSON.parse(saved);
      if (!Array.isArray(parsed)) return null;
      
      return this.inputMultichannelLabels.map((_, pwIdx) => {
        const savedRow = parsed[pwIdx];
        if (!Array.isArray(savedRow)) {
          return Array.from({ length: this.inputCount }, (_, chIdx) => pwIdx === chIdx);
        }
        return Array.from({ length: this.inputCount }, (_, chIdx) => {
          return savedRow[chIdx] === true;
        });
      });
    } catch (e) {
      log.warn(' Error loading input multichannel routing:', e);
      return null;
    }
  }

  /**
   * Guarda el ruteo de entrada multicanal en localStorage
   */
  _saveInputMultichannelRouting() {
    try {
      localStorage.setItem(STORAGE_KEYS.INPUT_ROUTING_MULTICHANNEL, JSON.stringify(this.inputMultichannelRouting));
      log.info(' Input multichannel routing saved to localStorage');
    } catch (e) {
      log.warn(' Error saving input multichannel routing:', e);
    }
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // FIN RUTEO DE ENTRADA
  // ═══════════════════════════════════════════════════════════════════════════

  /**
   * Actualiza el número de canales físicos y reconstruye la matriz.
   * Se llama cuando el engine detecta un cambio de dispositivo con diferente
   * número de canales.
   * 
   * Cuando cambia entre estéreo y multicanal, recarga el ruteo desde la clave
   * de localStorage correspondiente (son configuraciones independientes).
   * 
   * @param {number} channelCount - Nuevo número de canales físicos
   * @param {string[]} [labels] - Etiquetas para los canales
   * @param {boolean} [isMultichannel] - Si son las tomas del multicanal. No se deduce del número:
   *   hay tarjetas de dieciséis y más.
   */
  updatePhysicalChannels(channelCount, labels, isMultichannel = false) {
    const oldCount = this.physicalChannels;
    const wasMultichannel = this._tomasMulticanal;
    this._tomasMulticanal = isMultichannel;
    const newModeStr = isMultichannel ? 'multichannel' : 'stereo';
    
    // PRIMERA VEZ: Solo cargar el ruteo del modo correcto, no guardar nada
    if (!this._routingInitialized) {
      this.physicalChannels = channelCount;
      this.channelLabels = labels || this._generateDefaultLabels(channelCount);
      // El modo guardado no se toca: aún no se sabe qué aparato hay
      this.outputMode = newModeStr;
      
      // Cargar el ruteo guardado para este modo
      const loadedRouting = this._loadRouting();
      if (loadedRouting) {
        this.outputRouting = loadedRouting;
      } else {
        this.outputRouting = null;
      }
      
      // Cargar stereo bus routing del modo actual (physicalChannels ya actualizado)
      const loadedStereoBus = this._loadStereoBusRouting();
      if (loadedStereoBus) {
        this.stereoBusRouting = loadedStereoBus;
      }
      // Si no hay datos, usamos el valor ya inicializado en el constructor
      this.treatmentSendRouting = this._loadTreatmentSendRouting() || this.treatmentSendRouting;
      
      // Ajustar tamaño de arrays
      this._resizeRoutingArrays(channelCount);
      this._resizeStereoBusRoutingArrays(channelCount);
      this.treatmentSendRouting = this._resizeTreatmentRouting(this.treatmentSendRouting, this.treatmentCount, channelCount);
      
      this._routingInitialized = true;
      this._updateChannelInfo();
      // Reconstruir matriz si existe el contenedor
      if (this.matrixContainer) {
        this._rebuildMatrix();
      }
      // Guardar para persistir el routing (defaults o cargado)
      this._saveRouting();
      this._saveStereoBusRouting();
      this._saveTreatmentSendRouting();
      return;
    }
    
    // CAMBIO DE MODO: Guardar el ruteo actual, cargar el del nuevo modo
    const modeChanged = wasMultichannel !== isMultichannel;
    const oldModeStr = wasMultichannel ? 'multichannel' : 'stereo';
    
    if (modeChanged) {
      // Guardar ruteo actual en la clave del modo ANTERIOR
      this.outputMode = oldModeStr;
      this._saveRouting();
      this._saveStereoBusRouting();
      this._saveTreatmentSendRouting();
      
      // Limpiar el routing actual para NO mezclar datos entre modos
      this.outputRouting = null;
      
      // Cargar ruteo del modo NUEVO
      this.outputMode = newModeStr;
      localStorage.setItem(STORAGE_KEYS.OUTPUT_MODE, newModeStr);
      const loadedRouting = this._loadRouting();
      if (loadedRouting) {
        this.outputRouting = loadedRouting;
      }
      // Si no hay routing guardado, outputRouting sigue null y _resizeRoutingArrays creará defaults
      
    }
    
    // IMPORTANTE: Actualizar physicalChannels ANTES de cargar routing
    // para que _loadStereoBusRouting use el tamaño correcto
    this.physicalChannels = channelCount;
    this.channelLabels = labels || this._generateDefaultLabels(channelCount);
    
    // Cargar stereo bus routing del nuevo modo (si hubo cambio de modo)
    if (modeChanged) {
      const loadedStereoBus = this._loadStereoBusRouting();
      if (loadedStereoBus) {
        this.stereoBusRouting = loadedStereoBus;
      } else {
        this.stereoBusRouting = this._getDefaultStereoBusRouting();
      }
      this.treatmentSendRouting = this._loadTreatmentSendRouting()
        || this._defaultTreatmentSendRouting(channelCount);
    } else if (channelCount > oldCount) {
      // Vuelven canales que no estaban: con su ruteo guardado
      this.outputRouting = this._loadRouting() ?? this.outputRouting;
      this.stereoBusRouting = this._loadStereoBusRouting() ?? this.stereoBusRouting;
      this.treatmentSendRouting = this._loadTreatmentSendRouting() ?? this.treatmentSendRouting;
    }
    
    // Ajustar tamaño de arrays
    this._resizeRoutingArrays(channelCount);
    this._resizeStereoBusRoutingArrays(channelCount);
    this.treatmentSendRouting = this._resizeTreatmentRouting(this.treatmentSendRouting, this.treatmentCount, channelCount);
    
    this._updateChannelInfo();
    if (this.matrixContainer) {
      this._rebuildMatrix();
    }
    this._saveRouting();
    if (modeChanged) {
      this._saveStereoBusRouting();
      this._saveTreatmentSendRouting();
    }
  }
  
  /**
   * Ajusta el tamaño de los arrays de routing al número de canales
   * @private
   */
  _resizeRoutingArrays(channelCount) {
    const isMultichannel = this._tomasMulticanal;
    
    this.outputRouting = Array.from({ length: this.outputCount }, (_, busIdx) => {
      const existingBus = this.outputRouting?.[busIdx];
      
      if (existingBus && existingBus.length > 0) {
        return Array.from({ length: channelCount }, (_, chIdx) => {
          if (chIdx < existingBus.length) {
            return existingBus[chIdx] === true;
          }
          return false;
        });
      } else {
        // Default: diagonal para multicanal, todo OFF para estéreo
        // (en estéreo el audio va por stereo buses Pan 1-4 / Pan 5-8, no por Out 1-8)
        return Array.from({ length: channelCount }, (_, chIdx) => {
          if (isMultichannel) {
            return chIdx === (busIdx + 4);
          }
          return false;
        });
      }
    });
  }

  /**
   * Ajusta el tamaño de los arrays de stereo bus routing al número de canales
   * @private
   */
  _resizeStereoBusRoutingArrays(channelCount) {
    const isMultichannel = this._tomasMulticanal;
    
    this.stereoBusRouting = Array.from({ length: this.stereoBusCount }, (_, busIdx) => {
      const existingBus = this.stereoBusRouting?.[busIdx];
      
      if (existingBus && existingBus.length > 0) {
        return Array.from({ length: channelCount }, (_, chIdx) => {
          if (chIdx < existingBus.length) {
            return existingBus[chIdx] === true;
          }
          return false;
        });
      } else {
        // Default: diagonal para multicanal, L/R para estéreo
        return Array.from({ length: channelCount }, (_, chIdx) => {
          if (isMultichannel) {
            // Pan1-4L→ch0, Pan1-4R→ch1, Pan5-8L→ch2, Pan5-8R→ch3
            return chIdx === busIdx;
          }
          // Estéreo: buses L (0,2) → ch0, buses R (1,3) → ch1
          // Pan1-4L→L, Pan1-4R→R, Pan5-8L→L, Pan5-8R→R
          const targetCh = busIdx % 2; // 0→L, 1→R, 2→L, 3→R
          return chIdx === targetCh;
        });
      }
    });
  }

  /**
   * Genera etiquetas por defecto para los canales
   */
  _generateDefaultLabels(count) {
    const labelSets = {
      2: ['L', 'R'],
      4: ['FL', 'FR', 'RL', 'RR'],
      6: ['FL', 'FR', 'C', 'LFE', 'RL', 'RR'],
      8: ['FL', 'FR', 'C', 'LFE', 'RL', 'RR', 'SL', 'SR']
    };
    return labelSets[count] || Array.from({ length: count }, (_, i) => `Ch${i + 1}`);
  }

  /**
   * Actualiza el elemento de información de canales en la UI
   */
  _updateChannelInfo() {
    if (!this.channelInfoElement) return;
    
    const configName = this._getConfigurationName(this.physicalChannels);
    this.channelInfoElement.textContent = `${this.physicalChannels} (${configName})`;
    this.channelInfoElement.title = `${this.channelLabels.join(', ')}`;
  }

  /**
   * Obtiene el nombre de la configuración de canales
   */
  _getConfigurationName(count) {
    const names = {
      1: t('audio.channel.mono'),
      2: t('audio.channel.stereo'),
      4: t('audio.channel.quad'),
      6: t('audio.channel.surround')
    };
    return names[count] || `${count}ch`;
  }
  
  /**
   * Actualiza los textos del modal (para cambio de idioma en caliente)
   */
  _updateTexts() {
    // Lo puesto con rotular() lo cambia el propio i18n; aquí, lo que se compone
    this._updateChannelInfo();
    this._updateInputChannelInfo();
    this._ponerOpcionesMulticanal();
    if (this.availableOutputDevices?.length || this.availableInputDevices?.length) this._updateDeviceSelects();
  }

  /** Escribe las opciones del búfer multicanal en el idioma actual */
  _ponerOpcionesMulticanal() {
    for (const option of this.multichannelLatencySelect?.options ?? []) {
      const nivel = PREBUFFER_MULTICANAL[option.value];
      option.textContent = `~${option.value}ms (${t(`audio.latency.${nivel}`)})${nivel === 'normal' ? ' ✓' : ''}`;
    }
  }

  /**
   * Enumera los dispositivos de audio disponibles
   * @param {boolean} requestPermission - Si true, solicita permisos para ver nombres
   * @param {boolean} forceRetry - Si true, ignora el flag de permiso denegado (para reintentos manuales)
   */
  async _enumerateDevices(requestPermission = false, forceRetry = false) {
    try {
      // Solo pedir permisos si se solicita explícitamente
      // Esto evita diálogos repetidos en móvil
      if (requestPermission) {
        // Verificar si el permiso fue denegado previamente (evita bucle en Chrome móvil)
        const wasDenied = this._micDenegado;
        if (wasDenied && !forceRetry) {
          log.info(' Microphone permission was previously denied, skipping request');
          // Mostrar mensaje al usuario
          this._showPermissionDeniedMessage();
          return;
        }
        
        // NOTA: No usamos Permissions API para verificar estado porque en algunos
        // dispositivos Android (ej: Oppo/Xiaomi con Chrome) devuelve 'denied'
        // incorrectamente incluso cuando el usuario acaba de conceder permiso.
        // En su lugar, intentamos getUserMedia directamente.
        
        try {
          log.info(' Requesting microphone permission via getUserMedia...');
          const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
          stream.getTracks().forEach(t => t.stop());
          // Permiso concedido, limpiar flag
          this._micDenegado = false;
          this._hidePermissionDeniedMessage();
          log.info(' Microphone permission granted');
          this.onMicrophoneGranted?.();
        } catch (err) {
          // Guardar que el permiso fue denegado para evitar bucle
          log.warn(' getUserMedia error:', err.name, err.message);
          if (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError') {
            log.warn(' Microphone permission denied by user');
            this._micDenegado = true;
            this._showPermissionDeniedMessage();
          }
          // Continuar con IDs anónimos
        }
      }
      
      const devices = await navigator.mediaDevices.enumerateDevices();
      
      // Las tarjetas del Synthi son para el multicanal: aquí no pintan nada
      const ajenos = devices.filter(d => !esTarjetaNuestra(d.label));
      this.availableOutputDevices = ajenos.filter(d => d.kind === 'audiooutput');
      this.availableInputDevices = ajenos.filter(d => d.kind === 'audioinput');
      
      // En Electron + Linux: verificar si el multicanal nativo está disponible
      await this._checkMultichannelAvailability();
      
      // Verificar si tenemos etiquetas (indica permisos previos)
      this._hasMediaPermission = devices.some(d => d.label && d.label.length > 0);
      
      this._updateDeviceSelects();
    } catch (e) {
      log.warn(' Error enumerating devices:', e);
      this._showDeviceError();
    }
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // MULTICANAL (PipeWire) - SOLO ELECTRON + LINUX
  // ═══════════════════════════════════════════════════════════════════════════
  // Puertos de salida y de entrada independientes, ruteables en qpwgraph: con las
  // tarjetas de multicanal.js (16 y 12) o, si no se puede, con el addon nativo (12 y 8).
  // El multicanal es un MODO de operación, no un dispositivo.
  // ═══════════════════════════════════════════════════════════════════════════

  /**
   * Verifica si el audio multicanal está disponible.
   * Solo funciona en Electron + Linux con PipeWire.
   * Actualiza this.multichannelAvailable para habilitar/deshabilitar el toggle.
   */
  async _checkMultichannelAvailability() {
    // Resetear estado
    this.multichannelAvailable = false;
    
    // Con las tarjetas que pone la aplicación, sin programa nativo
    if (sinNativo()) {
      this.multichannelAvailable = true;
      this._updateOutputModeUI();
      return;
    }

    // Solo en Electron
    if (!window.multichannelAPI) {
      return;
    }
    
    try {
      const result = await window.multichannelAPI.checkAvailability();
      this.multichannelAvailable = result.available;
      
      if (result.available) {
        log.info(' 12-channel native audio available (Electron/PipeWire)');
      } else {
        log.info(' Multichannel not available:', result.reason);
      }
      
      // Actualizar UI del toggle de modo
      this._updateOutputModeUI();
    } catch (e) {
      log.warn(' Error checking multichannel availability:', e);
    }
  }

  /**
   * Verifica si el modo actual es multicanal.
   * @returns {boolean}
   */
  isMultichannelMode() {
    return this.outputMode === 'multichannel';
  }
  
  /**
   * Cambia el modo de salida.
   * @param {'stereo' | 'multichannel'} mode
   * @param {boolean} [notify=true] - Si es false, no llama al callback (para evitar bucles)
   */
  setOutputMode(mode, notify = true) {
    if (mode === this.outputMode) return;
    if (mode === 'multichannel' && !this.multichannelAvailable) return;
    
    this.outputMode = this.savedOutputMode = mode;
    localStorage.setItem(STORAGE_KEYS.OUTPUT_MODE, mode);
    
    log.info(` Output mode changed to: ${mode}`);
    
    // Actualizar UI
    this._updateOutputModeUI();
    this._updateDeviceSelectorVisibility();
    this._updateLatencyVisibility();
    this._updateInputSectionVisibility();
    
    // Notificar al callback (solo si notify=true para evitar bucles)
    if (notify && this.onOutputModeChange) {
      this.onOutputModeChange(mode);
    }
  }
  
  /**
   * Actualiza la UI del toggle de modo según disponibilidad.
   */
  _updateOutputModeUI() {
    if (!this.outputModeRadios) return;
    
    const multichannelRadio = this.outputModeRadios.querySelector('input[value="multichannel"]');
    const multichannelLabel = this.outputModeRadios.querySelector('.mode-multichannel-label');
    
    if (multichannelRadio) {
      multichannelRadio.disabled = !this.multichannelAvailable;
    }
    
    if (multichannelLabel) {
      if (this.multichannelAvailable) {
        multichannelLabel.classList.remove('disabled');
        multichannelLabel.removeAttribute('data-i18n-title');
        multichannelLabel.title = '';
      } else {
        multichannelLabel.classList.add('disabled');
        rotular(multichannelLabel, 'audio.mode.unavailable', 'title');
      }
    }
    
    // Sincronizar radio seleccionado
    const selectedRadio = this.outputModeRadios.querySelector(`input[value="${this.outputMode}"]`);
    if (selectedRadio) {
      selectedRadio.checked = true;
    }
  }
  
  /**
   * Muestra/oculta el selector de dispositivo según el modo.
   * En modo multicanal, el selector se deshabilita (ruteo externo en qpwgraph).
   */
  _updateDeviceSelectorVisibility() {
    if (!this.outputDeviceSelect) return;
    
    const isMultichannel = this.outputMode === 'multichannel';
    this.outputDeviceSelect.disabled = isMultichannel;
    
    // También el contenedor padre para estilizado
    const wrapper = this.outputDeviceSelect.closest('.audio-settings-device-selector');
    if (wrapper) {
      wrapper.classList.toggle('disabled', isMultichannel);
    }
  }

  /**
   * @deprecated Usar isMultichannelMode() en su lugar
   * Verifica si el dispositivo seleccionado es el multicanal nativo.
   * @returns {boolean}
   */
  isMultichannelDevice() {
    return this.outputMode === 'multichannel';
  }

  /**
   * Muestra un mensaje de error en los selectores de dispositivos
   */
  _showDeviceError() {
    if (this.outputDeviceSelect) {
      this.outputDeviceSelect.innerHTML = '';
      const opt = document.createElement('option');
      opt.value = 'default';
      rotular(opt, 'audio.device.error');
      this.outputDeviceSelect.appendChild(opt);
    }
    
    if (this.inputDeviceSelect) {
      this.inputDeviceSelect.innerHTML = '';
      const opt = document.createElement('option');
      opt.value = 'default';
      rotular(opt, 'audio.device.error');
      this.inputDeviceSelect.appendChild(opt);
    }
  }

  /**
   * Método público para refrescar la lista de dispositivos.
   * Útil para llamar desde contenido embebido o al cambiar de pestaña.
   * @param {boolean} requestPermission - Si true, solicita permisos para ver nombres
   * @param {boolean} forceRetry - Si true, ignora el flag de permiso denegado
   * @returns {Promise<void>}
   */
  refreshDevices(requestPermission = false, forceRetry = false) {
    return this._enumerateDevices(requestPermission, forceRetry);
  }

  /**
   * Muestra un mensaje indicando que el permiso de micrófono fue denegado.
   * Incluye instrucciones para habilitarlo manualmente y botón de reintento.
   */
  _showPermissionDeniedMessage() {
    // Evitar duplicados
    if (this._permissionDeniedBanner) return;
    
    const banner = document.createElement('div');
    banner.className = 'audio-settings-permission-denied';
    banner.innerHTML = `
      <div class="permission-denied-icon">⚠️</div>
      <div class="permission-denied-text">
        <strong>${t('audio.permission.denied.title') || 'Microphone access denied'}</strong>
        <p>${t('audio.permission.denied.message') || 'Enable microphone in browser settings to use audio input.'}</p>
      </div>
      <button class="permission-denied-retry">${t('audio.permission.retry') || 'Retry'}</button>
    `;
    
    const retryBtn = banner.querySelector('.permission-denied-retry');
    retryBtn.addEventListener('click', async () => {
      // Limpiar TODOS los flags relacionados ANTES de reintentar
      this._micDenegado = false;
      this._hidePermissionDeniedMessage();
      
      // Dar feedback visual
      retryBtn.textContent = '...';
      retryBtn.disabled = true;
      
      // Pequeño delay para asegurar que el sistema procese el cambio de permisos
      await new Promise(r => setTimeout(r, 300));
      
      // Intentar directamente getUserMedia (ignorando Permissions API que puede tener cache)
      try {
        log.info(' Retrying microphone permission request...');
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        // Si llegamos aquí, el permiso fue concedido
        stream.getTracks().forEach(track => track.stop());
        log.info(' Microphone permission granted on retry!');
        this.onMicrophoneGranted?.();
        // Ahora sí enumerar dispositivos para actualizar la lista
        await this._enumerateDevices(false);
      } catch (err) {
        log.warn(' Microphone permission still denied:', err.name, err.message);
        // Que no haya micrófono no es que se haya denegado
        if (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError') {
          this.markMicrophonePermissionDenied();
        }
      }
    });
    
    this._permissionDeniedBanner = banner;
    
    // Insertar después del selector de entrada si existe
    if (this.inputDeviceSelect?.parentElement) {
      this.inputDeviceSelect.parentElement.after(banner);
    }
  }

  /**
   * Oculta el mensaje de permiso denegado si está visible.
   */
  _hidePermissionDeniedMessage() {
    if (this._permissionDeniedBanner) {
      this._permissionDeniedBanner.remove();
      this._permissionDeniedBanner = null;
    }
  }

  /**
   * Verifica si el permiso de micrófono está denegado.
   * Útil para que otros módulos consulten antes de intentar getUserMedia.
   * @returns {boolean}
   */
  isMicrophonePermissionDenied() {
    return this._micDenegado;
  }

  /** Apunta el rechazo del micrófono y enseña cómo arreglarlo. */
  markMicrophonePermissionDenied() {
    this._micDenegado = true;
    this._showPermissionDeniedMessage();
  }

  /**
   * Elige otra salida sin que la haya tocado nadie (el navegador no deja cambiarla).
   */
  setSelectedOutputDevice(deviceId) {
    this.selectedOutputDevice = deviceId;
    localStorage.setItem(STORAGE_KEYS.OUTPUT_DEVICE, deviceId);
    this._updateDeviceSelects();
  }

  /**
   * Limpia el flag de permiso denegado.
   * Útil cuando el usuario concede permisos desde ajustes del sistema.
   */
  clearMicrophonePermissionDenied() {
    this._micDenegado = false;
    this._hidePermissionDeniedMessage();
  }

  /**
   * Actualiza los selectores con los dispositivos disponibles
   */
  _updateDeviceSelects() {
    if (this.outputDeviceSelect) {
      this.outputDeviceSelect.innerHTML = '';
      const defaultOpt = document.createElement('option');
      defaultOpt.value = 'default';
      rotular(defaultOpt, 'audio.device.default');
      this.outputDeviceSelect.appendChild(defaultOpt);
      
      this.availableOutputDevices.forEach(device => {
        const opt = document.createElement('option');
        opt.value = device.deviceId;
        opt.textContent = device.label || `${t('audio.device.system')} ${device.deviceId.slice(0, 8)}...`;
        if (device.deviceId === this.selectedOutputDevice) opt.selected = true;
        this.outputDeviceSelect.appendChild(opt);
      });
    }
    
    if (this.inputDeviceSelect) {
      this.inputDeviceSelect.innerHTML = '';
      const defaultOpt = document.createElement('option');
      defaultOpt.value = 'default';
      rotular(defaultOpt, 'audio.device.default');
      this.inputDeviceSelect.appendChild(defaultOpt);
      
      this.availableInputDevices.forEach(device => {
        const opt = document.createElement('option');
        opt.value = device.deviceId;
        opt.textContent = device.label || `${t('audio.device.system')} ${device.deviceId.slice(0, 8)}...`;
        if (device.deviceId === this.selectedInputDevice) opt.selected = true;
        this.inputDeviceSelect.appendChild(opt);
      });
    }
    
    // Mostrar/ocultar botón de permisos
    this._updatePermissionButton();
  }

  /**
   * Actualiza los botones de solicitar permisos
   */
  _updatePermissionButton() {
    // Botón de permisos de salida
    if (this.permissionBtn) {
      if (this._hasMediaPermission) {
        this.permissionBtn.style.display = 'none';
      } else {
        this.permissionBtn.style.display = 'inline-block';
      }
    }
    
    // Botón de permisos de entrada
    if (this.inputPermissionBtn) {
      if (this._hasMediaPermission) {
        this.inputPermissionBtn.style.display = 'none';
      } else {
        this.inputPermissionBtn.style.display = 'inline-block';
      }
    }
  }

  /**
   * Crea un selector de dispositivo
   */
  _createDeviceSelector(clave, isOutput) {
    const wrapper = document.createElement('div');
    wrapper.className = 'audio-settings-device-selector';
    
    const labelEl = document.createElement('label');
    labelEl.className = 'audio-settings-device-selector__label';
    rotular(labelEl, clave);
    
    const select = document.createElement('select');
    select.className = 'audio-settings-device-selector__select';
    
    // Opción por defecto mientras se cargan
    const defaultOpt = document.createElement('option');
    defaultOpt.value = 'default';
    rotular(defaultOpt, 'audio.device.loading');
    select.appendChild(defaultOpt);
    
    select.addEventListener('change', () => {
      const deviceId = select.value;
      if (isOutput) {
        this.selectedOutputDevice = deviceId;
        localStorage.setItem(STORAGE_KEYS.OUTPUT_DEVICE, deviceId);
        this._updateLatencyVisibility();  // Mostrar/ocultar latencia
        if (this.onOutputDeviceChange) this.onOutputDeviceChange(deviceId);
      } else {
        this.selectedInputDevice = deviceId;
        localStorage.setItem(STORAGE_KEYS.INPUT_DEVICE, deviceId);
        if (this.onInputDeviceChange) this.onInputDeviceChange(deviceId);
      }
    });
    
    // Workaround para bug de renderizado en Samsung: forzar repaint al abrir/cerrar dropdown
    select.addEventListener('focus', () => {
      if (this.modal) {
        this.modal.style.transform = 'translateZ(0)';
        requestAnimationFrame(() => {
          this.modal.style.transform = '';
        });
      }
    });
    
    select.addEventListener('blur', () => {
      if (this.modal) {
        void this.modal.offsetHeight; // Trigger reflow
      }
    });
    
    wrapper.appendChild(labelEl);
    wrapper.appendChild(select);
    
    return { wrapper, select, label: labelEl };
  }

  /**
   * Crea contenido embebible para usar en otro contenedor (sin overlay/header)
   * @returns {HTMLElement}
   */
  createEmbeddableContent() {
    const content = document.createElement('div');
    content.className = 'audio-settings-content';

    // Sección de salidas (OUTPUT ROUTING)
    const outputSection = this._createOutputSection();
    content.appendChild(outputSection);

    // Sección de LATENCIA (Web Audio + Multicanal)
    const latencySection = this._createLatencySection();
    content.appendChild(latencySection);

    // Sección de entradas (INPUT ROUTING)
    const inputSection = this._createInputSection();
    content.appendChild(inputSection);

    // Enumerar dispositivos de audio para contenido embebido
    this.refreshDevices();

    return content;
  }

  /**
   * Crea la estructura DOM del modal
   */
  _create() {
    // Overlay oscuro
    this.overlay = document.createElement('div');
    this.overlay.className = 'audio-settings-overlay';
    this.overlay.setAttribute('aria-hidden', 'true');
    
    // Contenedor modal
    this.modal = document.createElement('div');
    this.modal.className = 'audio-settings-modal';
    this.modal.setAttribute('role', 'dialog');
    this.modal.setAttribute('aria-labelledby', 'audioSettingsTitle');
    this.modal.setAttribute('aria-modal', 'true');
    
    // Header
    const header = document.createElement('div');
    header.className = 'audio-settings-modal__header';
    
    this._textElements.title = document.createElement('h2');
    this._textElements.title.id = 'audioSettingsTitle';
    this._textElements.title.className = 'audio-settings-modal__title';
    rotular(this._textElements.title, 'audio.title');
    
    this._textElements.closeBtn = document.createElement('button');
    this._textElements.closeBtn.type = 'button';
    this._textElements.closeBtn.className = 'audio-settings-modal__close';
    rotular(this._textElements.closeBtn, 'audio.close', 'aria-label');
    this._textElements.closeBtn.innerHTML = '×';
    this._textElements.closeBtn.addEventListener('click', () => this.close());
    
    header.appendChild(this._textElements.title);
    header.appendChild(this._textElements.closeBtn);
    
    // Contenido
    const content = document.createElement('div');
    content.className = 'audio-settings-modal__content';
    
    // Sección de salidas (OUTPUT ROUTING)
    const outputSection = this._createOutputSection();
    content.appendChild(outputSection);
    
    // Sección de LATENCIA (Web Audio + Multicanal)
    const latencySection = this._createLatencySection();
    content.appendChild(latencySection);
    
    // Sección de entradas (INPUT ROUTING) - reservada, deshabilitada
    const inputSection = this._createInputSection();
    content.appendChild(inputSection);
    
    this.modal.appendChild(header);
    this.modal.appendChild(content);
    this.overlay.appendChild(this.modal);
    
    // Eventos
    this.overlay.addEventListener('click', (e) => {
      if (e.target === this.overlay) this.close();
    });
    
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && this.isOpen) this.close();
    });
    
    // Añadir al DOM (oculto)
    document.body.appendChild(this.overlay);
  }

  /**
   * Crea la sección de ruteo de salidas
   */
  _createOutputSection() {
    const section = document.createElement('div');
    section.className = 'audio-settings-section';
    
    this._textElements.outputTitle = document.createElement('h3');
    this._textElements.outputTitle.className = 'audio-settings-section__title';
    rotular(this._textElements.outputTitle, 'audio.outputs.title');
    section.appendChild(this._textElements.outputTitle);
    
    // ─────────────────────────────────────────────────────────────────────────
    // TOGGLE DE MODO: Estéreo / Multicanal
    // ─────────────────────────────────────────────────────────────────────────
    const modeContainer = document.createElement('div');
    modeContainer.className = 'audio-settings-mode';
    
    this._textElements.modeTitle = document.createElement('label');
    this._textElements.modeTitle.className = 'audio-settings-mode__title';
    rotular(this._textElements.modeTitle, 'audio.mode.title');
    modeContainer.appendChild(this._textElements.modeTitle);
    
    this.outputModeRadios = document.createElement('div');
    this.outputModeRadios.className = 'audio-settings-mode__radios';
    
    // Radio: Estéreo
    const stereoLabel = document.createElement('label');
    stereoLabel.className = 'audio-settings-mode__option mode-stereo-label';
    const stereoRadio = document.createElement('input');
    stereoRadio.type = 'radio';
    stereoRadio.name = 'output-mode';
    stereoRadio.value = 'stereo';
    stereoRadio.checked = this.outputMode === 'stereo';
    stereoRadio.addEventListener('change', () => this.setOutputMode('stereo'));
    stereoLabel.appendChild(stereoRadio);
    const stereoText = document.createElement('span');
    rotular(stereoText, 'audio.mode.stereo');
    stereoLabel.append(' ', stereoText);
    this.outputModeRadios.appendChild(stereoLabel);
    
    // Radio: Multicanal
    const multichannelLabel = document.createElement('label');
    multichannelLabel.className = 'audio-settings-mode__option mode-multichannel-label';
    const multichannelRadio = document.createElement('input');
    multichannelRadio.type = 'radio';
    multichannelRadio.name = 'output-mode';
    multichannelRadio.value = 'multichannel';
    multichannelRadio.checked = this.outputMode === 'multichannel';
    multichannelRadio.disabled = !this.multichannelAvailable;
    multichannelRadio.addEventListener('change', () => this.setOutputMode('multichannel'));
    multichannelLabel.appendChild(multichannelRadio);
    const multichannelText = document.createElement('span');
    rotular(multichannelText, 'audio.mode.multichannel');
    multichannelLabel.append(' ', multichannelText);
    if (!this.multichannelAvailable) {
      multichannelLabel.classList.add('disabled');
      rotular(multichannelLabel, 'audio.mode.unavailable', 'title');
    }
    this.outputModeRadios.appendChild(multichannelLabel);
    
    modeContainer.appendChild(this.outputModeRadios);
    
    // Descripción de modo multicanal
    this._textElements.modeDesc = document.createElement('p');
    this._textElements.modeDesc.className = 'audio-settings-mode__desc';
    rotular(this._textElements.modeDesc, 'audio.mode.multichannel.desc');
    this._textElements.modeDesc.style.display = this.outputMode === 'multichannel' ? 'block' : 'none';
    modeContainer.appendChild(this._textElements.modeDesc);
    
    section.appendChild(modeContainer);
    
    // ─────────────────────────────────────────────────────────────────────────
    // SELECTOR DE DISPOSITIVO (solo visible en modo estéreo)
    // ─────────────────────────────────────────────────────────────────────────
    const { wrapper: outputDeviceWrapper, select: outputSelect, label: outputLabel } = this._createDeviceSelector('audio.device.output', true);
    this.outputDeviceSelect = outputSelect;
    this._textElements.outputDeviceLabel = outputLabel;
    
    // Deshabilitar si estamos en modo multicanal
    if (this.outputMode === 'multichannel') {
      outputSelect.disabled = true;
      outputDeviceWrapper.classList.add('disabled');
    }
    
    section.appendChild(outputDeviceWrapper);
    
    // Botón para solicitar permisos (mostrar nombres de dispositivos)
    this.permissionBtn = document.createElement('button');
    this.permissionBtn.className = 'audio-settings-permission-btn';
    rotular(this.permissionBtn, 'audio.device.showNames');
    this.permissionBtn.style.display = 'none'; // Se mostrará si no hay permisos
    this.permissionBtn.addEventListener('click', async () => {
      await this._enumerateDevices(true, true);
    });
    section.appendChild(this.permissionBtn);
    
    // Información de canales del dispositivo actual
    const channelInfo = document.createElement('div');
    channelInfo.className = 'audio-settings-channel-info';
    this.channelInfoElement = document.createElement('span');
    this.channelInfoElement.className = 'audio-settings-channel-info__value';
    this._updateChannelInfo();
    
    this._textElements.outputChannelLabel = document.createElement('span');
    this._textElements.outputChannelLabel.className = 'audio-settings-channel-info__label';
    rotular(this._textElements.outputChannelLabel, 'audio.outputs.channels');
    
    channelInfo.appendChild(this._textElements.outputChannelLabel);
    channelInfo.append(' ', this.channelInfoElement);
    section.appendChild(channelInfo);
    


    this._textElements.outputDesc = document.createElement('p');
    this._textElements.outputDesc.className = 'audio-settings-section__desc';
    rotular(this._textElements.outputDesc, 'audio.outputs.description');
    section.appendChild(this._textElements.outputDesc);
    
    // Contenedor de la matriz (permite reconstrucción dinámica)
    this.matrixContainer = document.createElement('div');
    this.matrixContainer.className = 'routing-matrix-container';
    this._buildMatrix();
    section.appendChild(this.matrixContainer);
    
    // Botón para restablecer valores por defecto
    const resetContainer = document.createElement('div');
    resetContainer.className = 'audio-settings-reset';
    
    this._textElements.resetBtn = document.createElement('button');
    this._textElements.resetBtn.type = 'button';
    this._textElements.resetBtn.className = 'audio-settings-reset__btn';
    rotular(this._textElements.resetBtn, 'audio.outputs.reset');
    this._textElements.resetBtn.addEventListener('click', () => this.resetRoutingToDefaults());
    resetContainer.appendChild(this._textElements.resetBtn);
    section.appendChild(resetContainer);
    
    return section;
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // SECCIÓN DE LATENCIA
  // ═══════════════════════════════════════════════════════════════════════════

  /**
   * Crea la sección de configuración de latencia.
   * Incluye:
   * - Latencia Web Audio (AudioContext latencyHint)
   * - Latencia Multicanal (prebuffer PipeWire, solo visible con 8ch)
   * - Latencia total estimada
   */
  _createLatencySection() {
    const section = document.createElement('div');
    section.className = 'audio-settings-section audio-settings-latency';
    
    // Título
    this._textElements.latencyTitle = document.createElement('h3');
    this._textElements.latencyTitle.className = 'audio-settings-section__title';
    rotular(this._textElements.latencyTitle, 'audio.latency.title');
    section.appendChild(this._textElements.latencyTitle);
    
    // Descripción
    this._textElements.latencyDesc = document.createElement('p');
    this._textElements.latencyDesc.className = 'audio-settings-section__desc audio-settings-latency__desc';
    rotular(this._textElements.latencyDesc, 'audio.latency.description');
    section.appendChild(this._textElements.latencyDesc);
    
    // ─────────────────────────────────────────────────────────────────────────
    // LATENCIA WEB AUDIO (afecta a toda la síntesis)
    // ─────────────────────────────────────────────────────────────────────────
    const webAudioRow = document.createElement('div');
    webAudioRow.className = 'audio-settings-latency__row';
    
    this._textElements.webAudioLatencyLabel = document.createElement('label');
    this._textElements.webAudioLatencyLabel.className = 'audio-settings-latency__label';
    rotular(this._textElements.webAudioLatencyLabel, 'audio.latency.webAudio');
    webAudioRow.appendChild(this._textElements.webAudioLatencyLabel);
    
    this.webAudioLatencySelect = document.createElement('select');
    this.webAudioLatencySelect.className = 'audio-settings-latency__select';
    this.webAudioLatencySelect.id = 'webAudioLatencySelect';
    
    // Opciones de latencyHint para AudioContext
    const webAudioOptions = [
      { value: 'interactive', clave: 'audio.latency.interactive', ms: 10 },
      { value: 'balanced', clave: 'audio.latency.balanced', ms: 25 },
      { value: 'playback', clave: 'audio.latency.playback', ms: 50 },
      { value: '0.1', clave: 'audio.latency.safe', ms: 100 },
      { value: '0.2', clave: 'audio.latency.maximum', ms: 200 }
    ];
    
    webAudioOptions.forEach(opt => {
      const option = document.createElement('option');
      option.value = opt.value;
      rotular(option, opt.clave);
      option.dataset.ms = opt.ms;
      this.webAudioLatencySelect.appendChild(option);
    });
    
    // Cargar valor guardado
    const savedWebAudioLatency = latenciaElegida();
    this.webAudioLatencySelect.value = savedWebAudioLatency;
    this._webAudioLatencyMs = this._getWebAudioLatencyMs(savedWebAudioLatency);
    
    this.webAudioLatencySelect.addEventListener('change', () => {
      const mode = this.webAudioLatencySelect.value;
      localStorage.setItem(STORAGE_KEYS.LATENCY_MODE, mode);
      this._webAudioLatencyMs = this._getWebAudioLatencyMs(mode);
      this._updateTotalLatency();
      
      // Mostrar mensaje de reinicio necesario
      this._showWebAudioLatencyMessage();
    });
    
    webAudioRow.appendChild(this.webAudioLatencySelect);
    section.appendChild(webAudioRow);
    
    // Mensaje de reinicio para Web Audio
    this.webAudioLatencyMessage = document.createElement('div');
    this.webAudioLatencyMessage.className = 'audio-settings-latency__message';
    this.webAudioLatencyMessage.style.display = 'none';
    section.appendChild(this.webAudioLatencyMessage);
    
    // ─────────────────────────────────────────────────────────────────────────
    // LATENCIA MULTICANAL (solo visible con 8 canales nativos)
    // ─────────────────────────────────────────────────────────────────────────
    this.multichannelLatencyRow = document.createElement('div');
    this.multichannelLatencyRow.className = 'audio-settings-latency__row audio-settings-latency__row--multichannel';
    this.multichannelLatencyRow.style.display = 'none'; // Oculto por defecto
    
    this._textElements.multichannelLatencyLabel = document.createElement('label');
    this._textElements.multichannelLatencyLabel.className = 'audio-settings-latency__label';
    rotular(this._textElements.multichannelLatencyLabel, 'audio.latency.multichannel');
    this.multichannelLatencyRow.appendChild(this._textElements.multichannelLatencyLabel);
    
    this.multichannelLatencySelect = document.createElement('select');
    this.multichannelLatencySelect.className = 'audio-settings-latency__select';
    
    // Opciones de prebuffer para PipeWire nativo
    for (const ms of Object.keys(PREBUFFER_MULTICANAL)) {
      const option = document.createElement('option');
      option.value = ms;
      this.multichannelLatencySelect.appendChild(option);
    }
    this._ponerOpcionesMulticanal();
    
    // Cargar valor guardado
    const savedMultichannelLatency = localStorage.getItem(STORAGE_KEYS.AUDIO_LATENCY) || '42';
    this.multichannelLatencySelect.value = savedMultichannelLatency;
    this._multichannelLatencyMs = parseInt(savedMultichannelLatency, 10);
    
    this.multichannelLatencySelect.addEventListener('change', () => {
      const newLatency = parseInt(this.multichannelLatencySelect.value, 10);
      this._multichannelLatencyMs = newLatency;
      localStorage.setItem(STORAGE_KEYS.AUDIO_LATENCY, newLatency.toString());
      this._updateTotalLatency();
      
      // Aplicar al stream si está activo
      if (window.multichannelAPI?.setLatency) {
        window.multichannelAPI.setLatency(newLatency);
      }
      
      // Mostrar mensaje de reconexión
      this._showMultichannelLatencyMessage();
    });
    
    this.multichannelLatencyRow.appendChild(this.multichannelLatencySelect);
    section.appendChild(this.multichannelLatencyRow);
    
    // Mensaje de reconexión para Multicanal
    this.multichannelLatencyMessage = document.createElement('div');
    this.multichannelLatencyMessage.className = 'audio-settings-latency__message audio-settings-latency__message--multichannel';
    this.multichannelLatencyMessage.style.display = 'none';
    section.appendChild(this.multichannelLatencyMessage);
    
    // ─────────────────────────────────────────────────────────────────────────
    // LATENCIA TOTAL ESTIMADA
    // ─────────────────────────────────────────────────────────────────────────
    this.totalLatencyRow = document.createElement('div');
    this.totalLatencyRow.className = 'audio-settings-latency__total';
    
    this._textElements.totalLatencyLabel = document.createElement('span');
    this._textElements.totalLatencyLabel.className = 'audio-settings-latency__total-label';
    rotular(this._textElements.totalLatencyLabel, 'audio.latency.total');
    this.totalLatencyRow.appendChild(this._textElements.totalLatencyLabel);
    
    this.totalLatencyValue = document.createElement('span');
    this.totalLatencyValue.className = 'audio-settings-latency__total-value';
    this.totalLatencyRow.appendChild(this.totalLatencyValue);
    
    section.appendChild(this.totalLatencyRow);
    
    // Actualizar visibilidad de multicanal y latencia total inicial
    // Usamos setTimeout para asegurar que selectedOutputDevice ya esté cargado
    setTimeout(() => {
      this._updateLatencyVisibility();
    }, 0);
    
    return section;
  }

  /**
   * Obtiene la latencia aproximada en ms para un modo de Web Audio
   * @param {string} mode - 'interactive', 'balanced', 'playback', '0.1', '0.2'
   * @returns {number} - Latencia aproximada en ms
   */
  _getWebAudioLatencyMs(mode) {
    const latencyMap = {
      'interactive': 10,
      'balanced': 25,
      'playback': 50,
      '0.1': 100,
      '0.2': 200
    };
    return latencyMap[mode] || 25;
  }

  /**
   * Actualiza la visualización de latencia total
   */
  _updateTotalLatency() {
    if (!this.totalLatencyValue) return;
    
    const isMultichannel = this.outputMode === 'multichannel';
    const webAudioMs = this._webAudioLatencyMs || 25;
    // Sin programa nativo, lo que se tarda en pasar de una tarjeta a la otra
    const deMas = sinNativo() ? webAudioMs + 3 : this._multichannelLatencyMs || 42;
    const multichannelMs = isMultichannel ? deMas : 0;
    
    const totalMs = webAudioMs + multichannelMs;
    
    // Formatear el texto
    let text = `~${totalMs}ms`;
    if (isMultichannel) {
      text += ` (${webAudioMs} + ${multichannelMs})`;
    }
    
    this.totalLatencyValue.textContent = text;
    
    // Colorear según la latencia
    this.totalLatencyValue.classList.remove('latency-low', 'latency-medium', 'latency-high');
    if (totalMs <= 35) {
      this.totalLatencyValue.classList.add('latency-low');
    } else if (totalMs <= 75) {
      this.totalLatencyValue.classList.add('latency-medium');
    } else {
      this.totalLatencyValue.classList.add('latency-high');
    }
  }
  /**
   * Muestra/oculta la fila de latencia multicanal según el modo
   */
  _updateLatencyVisibility() {
    if (!this.multichannelLatencyRow) return;
    
    const isMultichannel = this.outputMode === 'multichannel';
    this.multichannelLatencyRow.style.display = isMultichannel && !sinNativo() ? 'flex' : 'none';
    
    // Actualizar descripción de modo
    if (this._textElements.modeDesc) {
      this._textElements.modeDesc.style.display = isMultichannel ? 'block' : 'none';
    }
    
    // Actualizar total porque cambia si hay multicanal o no
    this._updateTotalLatency();
  }

  /**
   * Actualiza la visibilidad de la sección de input según el modo.
   * En modo multicanal, muestra la configuración fija 8ch PipeWire → Input Amplifiers.
   * En modo estéreo, muestra el selector de dispositivo y la matriz de ruteo.
   */
  _updateInputSectionVisibility() {
    if (!this.inputStereoContent || !this.inputMultichannelContent) return;
    
    const isMultichannel = this.outputMode === 'multichannel';
    
    // Mostrar/ocultar contenido según modo
    this.inputStereoContent.style.display = isMultichannel ? 'none' : 'block';
    this.inputMultichannelContent.style.display = isMultichannel ? 'block' : 'none';
    
    // Construir matriz multicanal si es necesario
    if (isMultichannel) {
      this._buildInputMultichannelMatrix();
    }
    
    // Actualizar título según modo
    if (this._textElements.inputTitle) {
      rotular(this._textElements.inputTitle,
        isMultichannel ? 'audio.inputs.multichannel.title' : 'audio.inputs.title');
    }
  }

  /**
   * Muestra mensaje de reinicio necesario para Web Audio
   */
  _showWebAudioLatencyMessage() {
    if (!this.webAudioLatencyMessage) return;
    
    rotular(this.webAudioLatencyMessage, 'audio.latency.restartRequired');
    this.webAudioLatencyMessage.style.display = 'block';
    
    setTimeout(() => {
      if (this.webAudioLatencyMessage) {
        this.webAudioLatencyMessage.style.display = 'none';
      }
    }, 5000);
  }

  /**
   * Muestra mensaje de reconexión necesaria para Multicanal
   */
  _showMultichannelLatencyMessage() {
    if (!this.multichannelLatencyMessage) return;
    
    rotular(this.multichannelLatencyMessage, 'audio.latency.reconnectRequired');
    this.multichannelLatencyMessage.style.display = 'block';
    
    setTimeout(() => {
      if (this.multichannelLatencyMessage) {
        this.multichannelLatencyMessage.style.display = 'none';
      }
    }, 5000);
  }

  /**
   * Obtiene la latencia multicanal configurada actualmente (en ms)
   * @returns {number}
   */
  getConfiguredLatencyMs() {
    return this._multichannelLatencyMs || 42;
  }

  /**
   * Construye la matriz de ruteo dentro del contenedor.
   * ORDEN: stereo buses primero (Pan 1-4 L/R, Pan 5-8 L/R), luego Out 1-8.
   * Se puede llamar para reconstruir cuando cambia el número de canales.
   */
  _buildMatrix() {
    // Si aún no hay routing inicializado, no construir la matriz
    // Se construirá cuando updatePhysicalChannels() la llame
    if (!this.outputRouting) {
      log.info(' _buildMatrix: skipping, outputRouting not initialized yet');
      return;
    }
    
    // Matriz de ruteo
    const matrix = document.createElement('div');
    matrix.className = 'routing-matrix';
    
    // Header de la matriz con etiquetas de canales
    const matrixHeader = document.createElement('div');
    matrixHeader.className = 'routing-matrix__header';
    
    const cornerCell = document.createElement('div');
    cornerCell.className = 'routing-matrix__corner';
    matrixHeader.appendChild(cornerCell);
    
    // Añadir header para cada canal físico
    this.channelLabels.forEach((label, chIdx) => {
      const headerCell = document.createElement('div');
      headerCell.className = 'routing-matrix__header-cell';
      headerCell.textContent = label;
      headerCell.title = `Canal ${chIdx + 1}: ${label}`;
      matrixHeader.appendChild(headerCell);
    });
    
    matrix.appendChild(matrixHeader);
    
    // Filas de la matriz - stereo buses PRIMERO
    this.outputToggleButtons = [];
    
    // 4 stereo bus rows (Pan 1-4 L/R, Pan 5-8 L/R)
    for (let i = 0; i < this.stereoBusCount; i++) {
      const row = document.createElement('div');
      row.className = 'routing-matrix__row routing-matrix__row--stereo';
      
      const rowLabel = document.createElement('div');
      rowLabel.className = 'routing-matrix__row-label';
      rowLabel.textContent = this.stereoBusLabels[i];
      row.appendChild(rowLabel);
      
      // Array de botones para este stereo bus
      const busButtons = [];
      
      // Un botón por cada canal físico
      for (let chIdx = 0; chIdx < this.physicalChannels; chIdx++) {
        const btn = this._createStereoBusToggleButton(i, chIdx);
        row.appendChild(btn);
        busButtons.push(btn);
      }
      
      this.outputToggleButtons.push(busButtons);
      matrix.appendChild(row);
    }
    
    // 8 output rows (Out 1-8)
    for (let busIdx = 0; busIdx < this.outputCount; busIdx++) {
      const row = document.createElement('div');
      row.className = 'routing-matrix__row';
      
      const rowLabel = document.createElement('div');
      rowLabel.className = 'routing-matrix__row-label';
      rowLabel.textContent = `Out ${busIdx + 1}`;
      row.appendChild(rowLabel);
      
      // Array de botones para este bus
      const busButtons = [];
      
      // Un botón por cada canal físico
      for (let chIdx = 0; chIdx < this.physicalChannels; chIdx++) {
        const btn = this._createToggleButton(busIdx, chIdx);
        row.appendChild(btn);
        busButtons.push(btn);
      }
      
      this.outputToggleButtons.push(busButtons);
      matrix.appendChild(row);
    }
    
    // 4 filas de envíos a equipo externo (Send 1-4), al final para no mover
    // los índices de Out 1-8
    const onSendToggle = (sendIdx) => {
      this._saveTreatmentSendRouting();
      this.onTreatmentSendRoutingChange?.(sendIdx, this._routingGains(this.treatmentSendRouting[sendIdx]));
    };
    onSendToggle.routing = () => this.treatmentSendRouting;
    for (let i = 0; i < this.treatmentCount; i++) {
      const row = document.createElement('div');
      row.className = 'routing-matrix__row routing-matrix__row--treatment';
      const rowLabel = document.createElement('div');
      rowLabel.className = 'routing-matrix__row-label';
      rowLabel.textContent = this.treatmentSendLabels[i];
      rowLabel.title = `Treatment Send ${i + 1}`;
      row.appendChild(rowLabel);
      const sendButtons = [];
      for (let chIdx = 0; chIdx < this.physicalChannels; chIdx++) {
        const btn = this._createTreatmentToggleButton(
          this.treatmentSendRouting, i, chIdx,
          `Treatment Send ${i + 1} → ${this.channelLabels[chIdx] || `Ch${chIdx + 1}`}`, onSendToggle
        );
        row.appendChild(btn);
        sendButtons.push(btn);
      }
      this.outputToggleButtons.push(sendButtons);
      matrix.appendChild(row);
    }
    
    // Reemplazar contenido del contenedor
    this.matrixContainer.innerHTML = '';
    this.matrixContainer.appendChild(matrix);
  }

  /**
   * Crea un botón toggle para stereo bus en la matriz de ruteo.
   * @param {number} stereoBusIndex - Índice del stereo bus (0-3)
   * @param {number} channelIndex - Índice del canal físico
   */
  _createStereoBusToggleButton(stereoBusIndex, channelIndex) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'routing-matrix__toggle routing-matrix__toggle--stereo';
    
    // Asegurar que el array de routing existe para este bus
    if (!this.stereoBusRouting[stereoBusIndex]) {
      this.stereoBusRouting[stereoBusIndex] = Array(this.physicalChannels).fill(false);
    }
    
    // Verificar si está activo
    const isActive = this.stereoBusRouting[stereoBusIndex][channelIndex] === true;
    btn.setAttribute('aria-pressed', String(isActive));
    btn.dataset.stereoBus = stereoBusIndex;
    btn.dataset.channel = channelIndex;
    btn.title = `${this.stereoBusLabels[stereoBusIndex]} → ${this.channelLabels[channelIndex] || `Ch${channelIndex + 1}`}`;
    
    if (isActive) {
      btn.classList.add('routing-matrix__toggle--active');
    }
    
    btn.addEventListener('click', () => this._toggleStereoBusRouting(stereoBusIndex, channelIndex, btn));
    
    return btn;
  }

  /**
   * Alterna el estado de ruteo de un stereo bus hacia un canal físico.
   * Permite múltiples canales activos por fila.
   * @param {number} stereoBusIndex - Índice del stereo bus (0-3)
   * @param {number} channelIndex - Índice del canal físico
   * @param {HTMLElement} btn - Botón que se pulsó
   */
  _toggleStereoBusRouting(stereoBusIndex, channelIndex, btn) {
    // Asegurar que el array existe
    if (!this.stereoBusRouting[stereoBusIndex]) {
      this.stereoBusRouting[stereoBusIndex] = Array(this.physicalChannels).fill(false);
    }
    
    // Alternar estado (igual que Out 1-8)
    this.stereoBusRouting[stereoBusIndex][channelIndex] = !this.stereoBusRouting[stereoBusIndex][channelIndex];
    const isActive = this.stereoBusRouting[stereoBusIndex][channelIndex];
    
    btn.classList.toggle('routing-matrix__toggle--active', isActive);
    btn.setAttribute('aria-pressed', String(isActive));
    
    // Persistir cambio
    this._saveStereoBusRouting();
    
    // Notificar al engine con array completo de ganancias
    if (this.onStereoBusRoutingChange) {
      const channelGains = this.stereoBusRouting[stereoBusIndex].map(active => active ? 1.0 : 0.0);
      this.onStereoBusRoutingChange(stereoBusIndex, channelGains);
    }
  }

  /**
   * Reconstruye la matriz cuando cambia el número de canales.
   * Preserva el estado de ruteo existente.
   */
  _rebuildMatrix() {
    this._buildMatrix();
  }

  /**
   * Crea un botón toggle para la matriz de ruteo
   * @param {number} busIndex - Índice del bus de salida
   * @param {number} channelIndex - Índice del canal físico
   */
  _createToggleButton(busIndex, channelIndex) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'routing-matrix__toggle';
    
    // Asegurar que el array de ruteo existe para este bus
    if (!this.outputRouting[busIndex]) {
      this.outputRouting[busIndex] = Array(this.physicalChannels).fill(false);
    }
    
    const isActive = this.outputRouting[busIndex][channelIndex] === true;
    btn.setAttribute('aria-pressed', String(isActive));
    btn.dataset.bus = busIndex;
    btn.dataset.channel = channelIndex;
    btn.title = `Out ${busIndex + 1} → ${this.channelLabels[channelIndex] || `Ch${channelIndex + 1}`}`;
    
    if (isActive) {
      btn.classList.add('routing-matrix__toggle--active');
    }
    
    btn.addEventListener('click', () => this._toggleRouting(busIndex, channelIndex, btn));
    
    return btn;
  }

  /**
   * Alterna el estado de ruteo de una salida hacia un canal físico.
   * @param {number} busIndex - Índice del bus de salida
   * @param {number} channelIndex - Índice del canal físico
   * @param {HTMLElement} btn - Botón que se pulsó
   */
  _toggleRouting(busIndex, channelIndex, btn) {
    // Asegurar que el array existe
    if (!this.outputRouting[busIndex]) {
      this.outputRouting[busIndex] = Array(this.physicalChannels).fill(false);
    }
    
    // Alternar estado
    this.outputRouting[busIndex][channelIndex] = !this.outputRouting[busIndex][channelIndex];
    const isActive = this.outputRouting[busIndex][channelIndex];
    
    btn.classList.toggle('routing-matrix__toggle--active', isActive);
    btn.setAttribute('aria-pressed', String(isActive));
    
    // Persistir cambio en localStorage
    this._saveRouting();
    
    // Notificar cambio con el array completo de ganancias para este bus
    if (this.onRoutingChange) {
      // Convertir booleanos a ganancias (0.0 o 1.0)
      const channelGains = this.outputRouting[busIndex].map(active => active ? 1.0 : 0.0);
      this.onRoutingChange(busIndex, channelGains);
    }
  }

  /**
   * Crea la sección de ruteo de entradas (Sistema → Input Amplifiers del Synthi)
   */
  _createInputSection() {
    const section = document.createElement('div');
    section.className = 'audio-settings-section';
    this.inputSection = section;  // Guardar referencia para actualizaciones
    
    this._textElements.inputTitle = document.createElement('h3');
    this._textElements.inputTitle.className = 'audio-settings-section__title';
    rotular(this._textElements.inputTitle, 'audio.inputs.title');
    section.appendChild(this._textElements.inputTitle);
    
    // ─────────────────────────────────────────────────────────────────────────
    // CONTENIDO PARA MODO ESTÉREO
    // ─────────────────────────────────────────────────────────────────────────
    this.inputStereoContent = document.createElement('div');
    this.inputStereoContent.className = 'audio-settings-input-stereo';
    
    // Selector de dispositivo de entrada
    const { wrapper: inputDeviceWrapper, select: inputSelect, label: inputLabel } = this._createDeviceSelector('audio.device.input', false);
    this.inputDeviceSelect = inputSelect;
    this._textElements.inputDeviceLabel = inputLabel;
    this.inputStereoContent.appendChild(inputDeviceWrapper);
    
    // Botón para solicitar permisos de entrada (micrófono)
    this._textElements.inputPermissionBtn = document.createElement('button');
    this._textElements.inputPermissionBtn.className = 'audio-settings-permission-btn';
    rotular(this._textElements.inputPermissionBtn, 'audio.inputs.enable');
    this._textElements.inputPermissionBtn.style.display = 'none';
    this._textElements.inputPermissionBtn.addEventListener('click', async () => {
      await this._enumerateDevices(true, true);
    });
    this.inputPermissionBtn = this._textElements.inputPermissionBtn;
    this.inputStereoContent.appendChild(this._textElements.inputPermissionBtn);
    
    // Información de canales de entrada detectados
    const inputChannelInfo = document.createElement('div');
    inputChannelInfo.className = 'audio-settings-channel-info';
    this.inputChannelInfoElement = document.createElement('span');
    this.inputChannelInfoElement.className = 'audio-settings-channel-info__value';
    this._updateInputChannelInfo();
    
    this._textElements.inputChannelLabel = document.createElement('span');
    this._textElements.inputChannelLabel.className = 'audio-settings-channel-info__label';
    rotular(this._textElements.inputChannelLabel, 'audio.inputs.channels');
    
    inputChannelInfo.appendChild(this._textElements.inputChannelLabel);
    inputChannelInfo.append(' ', this.inputChannelInfoElement);
    this.inputStereoContent.appendChild(inputChannelInfo);
    
    this._textElements.inputDesc = document.createElement('p');
    this._textElements.inputDesc.className = 'audio-settings-section__desc';
    rotular(this._textElements.inputDesc, 'audio.inputs.description');
    this.inputStereoContent.appendChild(this._textElements.inputDesc);
    
    // Contenedor de la matriz de entrada (permite reconstrucción dinámica)
    this.inputMatrixContainer = document.createElement('div');
    this.inputMatrixContainer.className = 'routing-matrix-container';
    this._buildInputMatrix();
    this.inputStereoContent.appendChild(this.inputMatrixContainer);
    
    // Botón para restablecer valores por defecto (input estéreo)
    const inputResetContainer = document.createElement('div');
    inputResetContainer.className = 'audio-settings-reset';
    
    this._textElements.inputResetBtn = document.createElement('button');
    this._textElements.inputResetBtn.type = 'button';
    this._textElements.inputResetBtn.className = 'audio-settings-reset__btn';
    rotular(this._textElements.inputResetBtn, 'audio.inputs.reset');
    this._textElements.inputResetBtn.addEventListener('click', () => this.resetInputRoutingToDefaults());
    inputResetContainer.appendChild(this._textElements.inputResetBtn);
    this.inputStereoContent.appendChild(inputResetContainer);
    
    section.appendChild(this.inputStereoContent);
    
    // ─────────────────────────────────────────────────────────────────────────
    // CONTENIDO PARA MODO MULTICANAL
    // ─────────────────────────────────────────────────────────────────────────
    this.inputMultichannelContent = document.createElement('div');
    this.inputMultichannelContent.className = 'audio-settings-input-multichannel';
    this.inputMultichannelContent.style.display = 'none';
    
    // Descripción del modo multicanal
    this._textElements.inputMultichannelDesc = document.createElement('p');
    this._textElements.inputMultichannelDesc.className = 'audio-settings-section__desc';
    rotular(this._textElements.inputMultichannelDesc, 'audio.inputs.multichannel.description');
    this.inputMultichannelContent.appendChild(this._textElements.inputMultichannelDesc);
    
    // Contenedor de la matriz de entrada multicanal (8 puertos PipeWire → 8 Input Amplifiers)
    this.inputMultichannelMatrixContainer = document.createElement('div');
    this.inputMultichannelMatrixContainer.className = 'routing-matrix-container';
    this._buildInputMultichannelMatrix();
    this.inputMultichannelContent.appendChild(this.inputMultichannelMatrixContainer);
    
    // Botón para restablecer valores por defecto (input multicanal)
    const inputMcResetContainer = document.createElement('div');
    inputMcResetContainer.className = 'audio-settings-reset';
    
    this._textElements.inputMcResetBtn = document.createElement('button');
    this._textElements.inputMcResetBtn.type = 'button';
    this._textElements.inputMcResetBtn.className = 'audio-settings-reset__btn';
    rotular(this._textElements.inputMcResetBtn, 'audio.inputs.reset');
    this._textElements.inputMcResetBtn.addEventListener('click', () => this.resetInputMultichannelRoutingToDefaults());
    inputMcResetContainer.appendChild(this._textElements.inputMcResetBtn);
    this.inputMultichannelContent.appendChild(inputMcResetContainer);
    
    section.appendChild(this.inputMultichannelContent);
    
    // Actualizar visibilidad según modo actual
    this._updateInputSectionVisibility();
    
    return section;
  }

  /**
   * Construye la matriz de ruteo de entrada.
   * Filas: entradas del sistema (Mic/Line L/R)
   * Columnas: 8 Input Amplifiers del Synthi (Ch1-Ch8)
   */
  _buildInputMatrix() {
    const matrix = document.createElement('div');
    matrix.className = 'routing-matrix';
    
    // Header: Ch1, Ch2, ... Ch8 (Input Amplifiers del Synthi)
    const matrixHeader = document.createElement('div');
    matrixHeader.className = 'routing-matrix__header';
    
    const cornerCell = document.createElement('div');
    cornerCell.className = 'routing-matrix__corner';
    matrixHeader.appendChild(cornerCell);
    
    for (let chIdx = 0; chIdx < this.inputCount; chIdx++) {
      const headerCell = document.createElement('div');
      headerCell.className = 'routing-matrix__header-cell';
      headerCell.textContent = `Ch${chIdx + 1}`;
      headerCell.title = `Input Amplifier ${chIdx + 1}`;
      matrixHeader.appendChild(headerCell);
    }
    this._appendTreatmentReturnHeaders(matrixHeader);
    
    matrix.appendChild(matrixHeader);
    
    // Filas: una por cada entrada física del sistema
    this.inputToggleButtons = [];
    
    for (let sysIdx = 0; sysIdx < this.physicalInputChannels; sysIdx++) {
      const row = document.createElement('div');
      row.className = 'routing-matrix__row';
      
      const rowLabel = document.createElement('div');
      rowLabel.className = 'routing-matrix__row-label';
      rowLabel.textContent = this.inputChannelLabels[sysIdx] || `In ${sysIdx + 1}`;
      row.appendChild(rowLabel);
      
      // Array de botones para esta entrada del sistema
      const rowButtons = [];
      
      // Un botón por cada Input Amplifier del Synthi
      for (let chIdx = 0; chIdx < this.inputCount; chIdx++) {
        const btn = this._createInputToggleButton(sysIdx, chIdx);
        row.appendChild(btn);
        rowButtons.push(btn);
      }
      // Ret1-4: esta entrada hacia los retornos externos
      rowButtons.push(...this._appendTreatmentReturnButtons(row, sysIdx, rowLabel.textContent, false));
      
      this.inputToggleButtons.push(rowButtons);
      matrix.appendChild(row);
    }
    
    // Reemplazar contenido del contenedor
    this.inputMatrixContainer.innerHTML = '';
    this.inputMatrixContainer.appendChild(matrix);
  }

  /**
   * Crea un botón toggle para la matriz de ruteo de entrada
   * @param {number} systemInputIndex - Índice de la entrada del sistema
   * @param {number} synthChannelIndex - Índice del Input Amplifier del Synthi
   */
  _createInputToggleButton(systemInputIndex, synthChannelIndex) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'routing-matrix__toggle';
    
    // Asegurar que el array de ruteo existe
    if (!this.inputRouting[systemInputIndex]) {
      this.inputRouting[systemInputIndex] = Array(this.inputCount).fill(false);
    }
    
    const isActive = this.inputRouting[systemInputIndex][synthChannelIndex] === true;
    btn.setAttribute('aria-pressed', String(isActive));
    btn.dataset.sysInput = systemInputIndex;
    btn.dataset.synthChannel = synthChannelIndex;
    btn.title = `${this.inputChannelLabels[systemInputIndex] || `In ${systemInputIndex + 1}`} → Ch${synthChannelIndex + 1}`;
    
    if (isActive) {
      btn.classList.add('routing-matrix__toggle--active');
    }
    
    btn.addEventListener('click', () => this._toggleInputRouting(systemInputIndex, synthChannelIndex, btn));
    
    return btn;
  }

  /**
   * Alterna el estado de ruteo de una entrada del sistema hacia un Input Amplifier.
   * @param {number} systemInputIndex - Índice de la entrada del sistema
   * @param {number} synthChannelIndex - Índice del Input Amplifier del Synthi
   * @param {HTMLElement} btn - Botón que se pulsó
   */
  _toggleInputRouting(systemInputIndex, synthChannelIndex, btn) {
    // Asegurar que el array existe
    if (!this.inputRouting[systemInputIndex]) {
      this.inputRouting[systemInputIndex] = Array(this.inputCount).fill(false);
    }
    
    // Alternar estado
    this.inputRouting[systemInputIndex][synthChannelIndex] = !this.inputRouting[systemInputIndex][synthChannelIndex];
    const isActive = this.inputRouting[systemInputIndex][synthChannelIndex];
    
    btn.classList.toggle('routing-matrix__toggle--active', isActive);
    btn.setAttribute('aria-pressed', String(isActive));
    
    // Persistir cambio en localStorage
    this._saveInputRouting();
    
    // Notificar cambio con el array completo de ganancias para esta entrada del sistema
    if (this.onInputRoutingChange) {
      // Convertir booleanos a ganancias (0.0 o 1.0)
      const channelGains = this.inputRouting[systemInputIndex].map(active => active ? 1.0 : 0.0);
      this.onInputRoutingChange(systemInputIndex, channelGains);
    }
  }

  /**
   * Obtiene el ruteo de entrada actual
   * @returns {boolean[][]}
   */
  getInputRouting() {
    return this.inputRouting;
  }

  /**
   * Establece el ruteo de entrada
   * @param {boolean[][]} routing
   */
  setInputRouting(routing) {
    this.inputRouting = routing;
    this._saveInputRouting();
    if (this.inputMatrixContainer) {
      this._buildInputMatrix();
    }
  }

  /**
   * Aplica todo el ruteo de entrada al engine (llamar al iniciar)
   */
  applyInputRoutingToEngine() {
    if (!this.onInputRoutingChange) return;
    
    for (let sysIdx = 0; sysIdx < this.physicalInputChannels; sysIdx++) {
      if (!this.inputRouting[sysIdx]) continue;
      const channelGains = this.inputRouting[sysIdx].map(active => active ? 1.0 : 0.0);
      this.onInputRoutingChange(sysIdx, channelGains);
    }
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // MATRIZ DE ENTRADA MULTICANAL (PipeWire → Input Amplifiers y retornos del Synthi)
  // ═══════════════════════════════════════════════════════════════════════════

  /**
   * Construye la matriz de ruteo de entrada multicanal.
   * Filas: 8 puertos PipeWire (input_amp_1 ... input_amp_8)
   * Columnas: 8 Input Amplifiers del Synthi (Ch1-Ch8)
   */
  _buildInputMultichannelMatrix() {
    if (!this.inputMultichannelMatrixContainer) {
      log.warn('Input multichannel matrix container not found');
      return;
    }
    
    const matrix = document.createElement('div');
    matrix.className = 'routing-matrix';
    
    // Header: Ch1, Ch2, ... Ch8 (Input Amplifiers del Synthi)
    const matrixHeader = document.createElement('div');
    matrixHeader.className = 'routing-matrix__header';
    
    const cornerCell = document.createElement('div');
    cornerCell.className = 'routing-matrix__corner';
    matrixHeader.appendChild(cornerCell);
    
    for (let chIdx = 0; chIdx < this.inputCount; chIdx++) {
      const headerCell = document.createElement('div');
      headerCell.className = 'routing-matrix__header-cell';
      headerCell.textContent = `Ch${chIdx + 1}`;
      headerCell.title = `Input Amplifier ${chIdx + 1}`;
      matrixHeader.appendChild(headerCell);
    }
    this._appendTreatmentReturnHeaders(matrixHeader);
    
    matrix.appendChild(matrixHeader);
    
    // Filas: una por cada toma de PipeWire
    this.inputMultichannelToggleButtons = [];
    
    for (let pwIdx = 0; pwIdx < this.inputMultichannelLabels.length; pwIdx++) {
      const row = document.createElement('div');
      row.className = 'routing-matrix__row';
      
      const rowLabel = document.createElement('div');
      rowLabel.className = 'routing-matrix__row-label';
      rowLabel.textContent = this.inputMultichannelLabels[pwIdx];
      row.appendChild(rowLabel);
      
      // Array de botones para este puerto PipeWire
      const rowButtons = [];
      
      // Un botón por cada Input Amplifier del Synthi
      for (let chIdx = 0; chIdx < this.inputCount; chIdx++) {
        const btn = this._createInputMultichannelToggleButton(pwIdx, chIdx);
        row.appendChild(btn);
        rowButtons.push(btn);
      }
      // Ret1-4: este puerto hacia los retornos externos
      rowButtons.push(...this._appendTreatmentReturnButtons(row, pwIdx, rowLabel.textContent, true));
      
      this.inputMultichannelToggleButtons.push(rowButtons);
      matrix.appendChild(row);
    }
    
    // Reemplazar contenido del contenedor
    this.inputMultichannelMatrixContainer.innerHTML = '';
    this.inputMultichannelMatrixContainer.appendChild(matrix);
  }

  /**
   * Crea un botón toggle para la matriz de ruteo de entrada multicanal
   * @param {number} pipeWirePort - Índice del puerto PipeWire (0-7)
   * @param {number} synthChannelIndex - Índice del Input Amplifier del Synthi (0-7)
   */
  _createInputMultichannelToggleButton(pipeWirePort, synthChannelIndex) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'routing-matrix__toggle';
    
    // Asegurar que el array de ruteo existe
    if (!this.inputMultichannelRouting[pipeWirePort]) {
      this.inputMultichannelRouting[pipeWirePort] = Array(this.inputCount).fill(false);
    }
    
    const isActive = this.inputMultichannelRouting[pipeWirePort][synthChannelIndex] === true;
    btn.setAttribute('aria-pressed', String(isActive));
    btn.dataset.pwPort = pipeWirePort;
    btn.dataset.synthChannel = synthChannelIndex;
    btn.title = `${this.inputMultichannelLabels[pipeWirePort]} → Ch${synthChannelIndex + 1}`;
    
    if (isActive) {
      btn.classList.add('routing-matrix__toggle--active');
    }
    
    btn.addEventListener('click', () => this._toggleInputMultichannelRouting(pipeWirePort, synthChannelIndex, btn));
    
    return btn;
  }

  /**
   * Alterna el estado de ruteo de un puerto PipeWire hacia un Input Amplifier.
   * @param {number} pipeWirePort - Índice del puerto PipeWire (0-7)
   * @param {number} synthChannelIndex - Índice del Input Amplifier del Synthi (0-7)
   * @param {HTMLElement} btn - Botón que se pulsó
   */
  _toggleInputMultichannelRouting(pipeWirePort, synthChannelIndex, btn) {
    // Asegurar que el array existe
    if (!this.inputMultichannelRouting[pipeWirePort]) {
      this.inputMultichannelRouting[pipeWirePort] = Array(this.inputCount).fill(false);
    }
    
    // Alternar estado
    this.inputMultichannelRouting[pipeWirePort][synthChannelIndex] = !this.inputMultichannelRouting[pipeWirePort][synthChannelIndex];
    const isActive = this.inputMultichannelRouting[pipeWirePort][synthChannelIndex];
    
    btn.classList.toggle('routing-matrix__toggle--active', isActive);
    btn.setAttribute('aria-pressed', String(isActive));
    
    // Persistir cambio en localStorage
    this._saveInputMultichannelRouting();
    
    // Notificar cambio si hay callback
    if (this.onInputMultichannelRoutingChange) {
      const channelGains = this.inputMultichannelRouting[pipeWirePort].map(active => active ? 1.0 : 0.0);
      this.onInputMultichannelRoutingChange(pipeWirePort, channelGains);
    }
  }

  /**
   * Obtiene el ruteo de entrada multicanal actual
   * @returns {boolean[][]}
   */
  getInputMultichannelRouting() {
    return this.inputMultichannelRouting;
  }

  /**
   * Aplica todo el ruteo de entrada multicanal al engine (llamar al iniciar)
   */
  applyInputMultichannelRoutingToEngine() {
    if (!this.onInputMultichannelRoutingChange) return;
    
    for (let pwIdx = 0; pwIdx < this.inputMultichannelLabels.length; pwIdx++) {
      if (!this.inputMultichannelRouting[pwIdx]) continue;
      const channelGains = this.inputMultichannelRouting[pwIdx].map(active => active ? 1.0 : 0.0);
      this.onInputMultichannelRoutingChange(pwIdx, channelGains);
    }
  }

  /**
   * Abre el modal
   */
  open() {
    if (this.isOpen) return;
    this.isOpen = true;
    this.overlay.classList.add('audio-settings-overlay--visible');
    this.overlay.setAttribute('aria-hidden', 'false');
    
    // Enumerar dispositivos cuando se abre el modal
    this._enumerateDevices();
    
    // Actualizar visibilidad de sección de latencia
    this._updateLatencyVisibility();
    
    // Focus en el modal para accesibilidad
    requestAnimationFrame(() => {
      const closeBtn = this.modal.querySelector('.audio-settings-modal__close');
      if (closeBtn) closeBtn.focus();
    });
  }

  /**
   * Cierra el modal
   */
  close() {
    if (!this.isOpen) return;
    this.isOpen = false;
    this.overlay.classList.remove('audio-settings-overlay--visible');
    this.overlay.setAttribute('aria-hidden', 'true');
  }

  /**
   * Alterna visibilidad del modal
   */
  toggle() {
    if (this.isOpen) {
      this.close();
    } else {
      this.open();
    }
  }

  /**
   * Obtiene el estado de ruteo actual como matriz multicanal
   * @returns {boolean[][]} - Matriz [busIndex][channelIndex] = boolean
   */
  getRouting() {
    return this.outputRouting.map(busRouting => [...busRouting]);
  }

  /**
   * Obtiene el ruteo en formato legacy (para compatibilidad)
   * @returns {Array<{left: boolean, right: boolean}>}
   */
  getRoutingLegacy() {
    return this.outputRouting.map(busRouting => ({
      left: busRouting[0] === true,
      right: busRouting[1] === true
    }));
  }

  /**
   * Establece el estado de ruteo desde una matriz multicanal.
   * Soporta tanto formato legacy {left, right} como nuevo formato [bool, bool, ...]
   * 
   * @param {Array<boolean[]|{left: boolean, right: boolean}>} routing
   */
  setRouting(routing) {
    if (!Array.isArray(routing)) return;
    
    routing.forEach((busData, busIdx) => {
      if (busIdx >= this.outputCount) return;
      
      // Detectar formato
      if (Array.isArray(busData)) {
        // Formato multicanal
        this.outputRouting[busIdx] = Array.from({ length: this.physicalChannels }, (_, chIdx) => {
          return busData[chIdx] === true;
        });
      } else if (busData && typeof busData.left === 'boolean') {
        // Formato legacy
        this.outputRouting[busIdx] = Array.from({ length: this.physicalChannels }, (_, chIdx) => {
          if (chIdx === 0) return busData.left;
          if (chIdx === 1) return busData.right;
          return false;
        });
      }
      
      // Actualizar UI
      const busButtons = this.outputToggleButtons[busIdx];
      if (busButtons && Array.isArray(busButtons)) {
        busButtons.forEach((btn, chIdx) => {
          if (btn && this.outputRouting[busIdx]) {
            const isActive = this.outputRouting[busIdx][chIdx] === true;
            btn.classList.toggle('routing-matrix__toggle--active', isActive);
            btn.setAttribute('aria-pressed', String(isActive));
          }
        });
      }
    });
  }

  /**
   * Restablece el ruteo a valores por defecto para el modo actual.
   * - Stereo buses: según _getDefaultStereoBusRouting()
   * - Output routing: según _getDefaultRouting()
   */
  resetRoutingToDefaults() {
    // También lo guardado de canales que ahora no hay
    localStorage.removeItem(this._getStereoBusRoutingStorageKey());
    localStorage.removeItem(this._getRoutingStorageKey());
    
    // Restablecer stereo bus routing
    this.stereoBusRouting = this._getDefaultStereoBusRouting();
    this._saveStereoBusRouting();
    
    // Restablecer output routing
    this.outputRouting = this._getDefaultRouting();
    this._saveRouting();
    
    this.resetTreatmentSendRouting();
    
    // Reconstruir UI
    if (this.matrixContainer) {
      this._rebuildMatrix();
    }
    
    // Notificar cambios al engine
    if (this.onStereoBusRoutingChange) {
      for (let rowIdx = 0; rowIdx < this.stereoBusCount; rowIdx++) {
        const channelGains = this.stereoBusRouting[rowIdx].map(active => active ? 1.0 : 0.0);
        this.onStereoBusRoutingChange(rowIdx, channelGains);
      }
    }
    if (this.onRoutingChange) {
      this.outputRouting.forEach((fila, bus) => this.onRoutingChange(bus, this._routingGains(fila)));
    }
    
    log.info(' Routing reset to defaults for mode:', this.outputMode);
  }

  /**
   * Restablece el ruteo de entrada estéreo a valores por defecto.
   * Default: sysIn1 → Ch1, sysIn2 → Ch2 (diagonal)
   */
  resetInputRoutingToDefaults() {
    localStorage.removeItem(STORAGE_KEYS.INPUT_ROUTING);
    localStorage.removeItem(STORAGE_KEYS.TREATMENT_RETURN_ROUTING);
    this.inputRouting = this._getDefaultInputRouting();
    this._saveInputRouting();
    this.treatmentReturnRouting = this._emptyRouting(this.physicalInputChannels, this.treatmentCount);
    this._saveTreatmentReturnRouting();
    this.applyTreatmentReturnRoutingToEngine();
    
    // Reconstruir UI
    if (this.inputMatrixContainer) {
      this._buildInputMatrix();
    }
    
    // Notificar cambios al engine
    if (this.onInputRoutingChange) {
      for (let sysIdx = 0; sysIdx < this.inputRouting.length; sysIdx++) {
        const channelGains = this.inputRouting[sysIdx].map(active => active ? 1.0 : 0.0);
        this.onInputRoutingChange(sysIdx, channelGains);
      }
    }
    
    log.info(' Input routing reset to defaults');
  }

  /**
   * Restablece el ruteo de entrada multicanal a valores por defecto.
   * Default: diagonal 1:1 (input_amp_1 → Ch1, etc.)
   */
  resetInputMultichannelRoutingToDefaults() {
    this.inputMultichannelRouting = this._getDefaultInputMultichannelRouting();
    this._saveInputMultichannelRouting();
    this.treatmentReturnMultichannelRouting = this._defaultReturnMultichannelRouting();
    this._saveTreatmentReturnMultichannelRouting();
    this.applyTreatmentReturnMultichannelRoutingToEngine();
    
    // Reconstruir UI
    if (this.inputMultichannelMatrixContainer) {
      this._buildInputMultichannelMatrix();
    }
    
    // Notificar cambios al engine
    if (this.onInputMultichannelRoutingChange) {
      for (let pwIdx = 0; pwIdx < this.inputMultichannelRouting.length; pwIdx++) {
        const channelGains = this.inputMultichannelRouting[pwIdx].map(active => active ? 1.0 : 0.0);
        this.onInputMultichannelRoutingChange(pwIdx, channelGains);
      }
    }
    
    log.info(' Input multichannel routing reset to defaults');
  }

  /**
   * Aplica el ruteo actual al engine.
   * 
   * MODO MULTICANAL (nuevo):
   *   applyFn(busIndex, channelGains[])
   *   
   * MODO LEGACY (si applyFn acepta 3 argumentos):
   *   applyFn(busIndex, leftGain, rightGain)
   * 
   * @param {Function} applyFn - Función de aplicación
   * @returns {{ warnings: string[] }} - Advertencias sobre canales ignorados
   */
  applyRoutingToEngine(applyFn) {
    if (typeof applyFn !== 'function') return { warnings: [] };
    
    // Si aún no hay routing inicializado, no aplicar nada
    if (!this.outputRouting) {
      log.info(' applyRoutingToEngine: skipping, outputRouting not initialized yet');
      return { warnings: [] };
    }
    
    const warnings = [];
    
    for (let busIdx = 0; busIdx < this.outputCount; busIdx++) {
      // Convertir booleanos a ganancias
      const channelGains = (this.outputRouting[busIdx] || []).map(active => active ? 1.0 : 0.0);
      
      // Intentar modo multicanal primero
      const result = applyFn(busIdx, channelGains);
      
      // Si el engine devuelve info sobre canales ignorados, recolectarla
      if (result && result.ignored && result.ignored.length > 0) {
        warnings.push(
          `Out ${busIdx + 1}: canales ${result.ignored.map(c => this.channelLabels[c] || `Ch${c + 1}`).join(', ')} ignorados`
        );
      }
    }
    
    // Mostrar advertencias si hay
    if (warnings.length > 0) {
      log.warn(' Routing warnings:', warnings);
    }
    
    return { warnings };
  }

  /**
   * Muestra una advertencia al usuario sobre canales ignorados
   * @param {string[]} warnings - Lista de advertencias
   */
  showRoutingWarnings(warnings) {
    if (!warnings || warnings.length === 0) return;
    
    // Por ahora solo log, se puede expandir a notificación visual
    log.warn(' Advertencias de ruteo:', warnings.join('; '));
  }
}
