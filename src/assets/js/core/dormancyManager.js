/**
 * ═══════════════════════════════════════════════════════════════════════════
 * DORMANCY MANAGER - SynthiGME
 * ═══════════════════════════════════════════════════════════════════════════
 * 
 * Gestiona el estado "dormant" (inactivo) de todos los módulos de audio
 * basándose en las conexiones activas en las matrices Panel 5 (audio) y
 * Panel 6 (control).
 * 
 * ─────────────────────────────────────────────────────────────────────────────
 * CONCEPTO
 * ─────────────────────────────────────────────────────────────────────────────
 * 
 * Cuando un módulo no tiene conexiones relevantes (sin salida para fuentes,
 * sin entrada para destinos), se pone en estado "dormant":
 * - Los nodos de audio se silencian o desconectan
 * - Se reduce el consumo de CPU
 * - Es transparente al usuario
 * 
 * Condiciones de dormancy por tipo de módulo:
 * - Oscillator: No tiene salida conectada → dormant
 * - NoiseModule: No tiene salida conectada → dormant  
 * - OutputChannel: No tiene entrada conectada → dormant
 * - Oscilloscope: No tiene entrada conectada → dormant
 * - InputAmplifier: Ningún canal tiene salida conectada → dormant
 * - Envelope Shaper: Ningún pin, ni de entrada ni de salida → dormant
 * - Joystick: Ningún eje tiene salida conectada en Panel 6 → dormant
 * 
 * ─────────────────────────────────────────────────────────────────────────────
 * INSPIRACIÓN
 * ─────────────────────────────────────────────────────────────────────────────
 * 
 * Esta optimización está inspirada en la implementación del SynthiGME para
 * SuperCollider, donde los Synths se activan/desactivan dinámicamente según
 * las conexiones de la matriz, logrando excelente rendimiento incluso con
 * muchos módulos instanciados.
 * 
 * ═══════════════════════════════════════════════════════════════════════════
 */

import { guardarAjuste, leerSiNo } from '../utils/almacen.js';
import { createLogger } from '../utils/logger.js';
import { STORAGE_KEYS } from '../utils/constants.js';
import { showToast } from '../ui/toast.js';

const log = createLogger('DormancyManager');

export class DormancyManager {
  /**
   * @param {Object} app - Instancia de la aplicación principal
   */
  constructor(app) {
    this.app = app;
    
    // Cargar preferencia guardada (por defecto activo)
    this._enabled = leerSiNo(STORAGE_KEYS.DORMANCY_ENABLED, true);
    
    // Mapa de estados: moduleId → { isDormant: boolean }
    this._moduleStates = new Map();
    
    // ID de requestAnimationFrame pendiente
    this._pendingUpdate = null;
    // Hay pines recién cambiados por mirar, al acabar la tarea en curso
    this._porDespertar = false;
    this._soloDespertar = false;
    
    // Flag para mostrar indicadores visuales de debug
    this._debugIndicators = localStorage.getItem(STORAGE_KEYS.DORMANCY_DEBUG) === 'true';
    
    // El que estuviera esperando al fotograma, si se esconde entretanto
    globalThis.document?.addEventListener?.('visibilitychange', () => {
      if (document.hidden && this._pendingUpdate) this.flushPendingUpdate();
    });
    
    log.info(`Initialized (enabled: ${this._enabled}, debug: ${this._debugIndicators})`);
  }
  
  /**
   * Habilita o deshabilita el sistema de dormancy.
   * @param {boolean} enabled
   */
  setEnabled(enabled) {
    if (this._enabled === enabled) return;
    
    this._enabled = enabled;
    guardarAjuste(STORAGE_KEYS.DORMANCY_ENABLED, enabled);
    
    log.info(`Dormancy system ${enabled ? 'enabled' : 'disabled'}`);
    
    if (!enabled) {
      // Despertar todos los módulos
      this._wakeAllModules();
    } else {
      // Recalcular estado
      this.updateAllStates();
    }
  }
  
  /**
   * @returns {boolean} Si el sistema de dormancy está habilitado
   */
  isEnabled() {
    return this._enabled;
  }
  
  /**
   * Activa o desactiva los indicadores visuales de debug.
   * @param {boolean} enabled
   */
  setDebugIndicators(enabled) {
    this._debugIndicators = enabled;
    guardarAjuste(STORAGE_KEYS.DORMANCY_DEBUG, enabled);
    
    // Forzar actualización para aplicar/quitar indicadores
    this._applyDebugIndicators();
  }
  
  /**
   * Aplica indicadores visuales de debug mostrando el estado actual.
   * @private
   */
  _applyDebugIndicators() {
    if (!this._enabled) return;
    
    // Si debug está activo, mostrar un resumen del estado actual
    if (this._debugIndicators) {
      // Mostrar estado actual sin esperar a cambios
      this._showCurrentStateToast();
    }
  }
  
  /**
   * Muestra un toast con el estado actual de todos los módulos.
   * Útil para debug inicial.
   * @private
   */
  _showCurrentStateToast() {
    const panel5Connections = this._getPanel5Connections();
    const panel6Connections = this._getPanel6Connections();
    
    // Contar conexiones de osciladores
    const connectedOscs = new Set();
    panel5Connections.forEach(c => {
      if (c.source?.kind === 'panel3Osc') {
        connectedOscs.add(c.source.oscIndex);
      }
    });
    
    // Verificar oscilador activo (al menos uno conectado a salida)
    const hasScopeInput = panel5Connections.some(c => c.dest?.kind === 'oscilloscope')
      || panel6Connections.some(c => c.dest?.kind === 'oscilloscope');
    const hasNoiseOutput = panel5Connections.some(c => c.source?.kind === 'noiseGen');
    const hasInputAmp = panel5Connections.some(c => c.source?.kind === 'inputAmp');
    
    // Contar salidas conectadas
    const connectedOutputs = new Set();
    panel5Connections.forEach(c => {
      if (c.dest?.kind === 'outputBus') {
        connectedOutputs.add(c.dest.bus);
      }
    });
    
    const parts = [];
    parts.push(`🔌 OSCs: ${connectedOscs.size}/9`);
    parts.push(`🔊 Outputs: ${connectedOutputs.size}/8`);
    if (hasScopeInput) parts.push('📺 Scope');
    if (hasNoiseOutput) parts.push('🔉 Noise');
    if (hasInputAmp) parts.push('🎤 Input');
    
    showToast(`Dormancy: ${parts.join(' | ')}`, 3000);
  }
  
  /**
   * @returns {boolean} Si los indicadores de debug están activos
   */
  hasDebugIndicators() {
    return this._debugIndicators;
  }
  
  /**
   * Debe llamarse cada vez que cambia una conexión en la matriz.
   * Recalcula qué módulos deben estar dormant.
   */
  onConnectionChange() {
    if (!this._enabled) return;
    
    // Con la página escondida no hay fotogramas, y un pin puesto desde fuera (la sala, OSC) se quedaría mudo hasta volver a ella
    if (globalThis.document?.hidden) return this.flushPendingUpdate();
    
    // Despertar, en cuanto acabe lo que se está haciendo: al fotograma, un pin tardaba en oírse lo que tardase la pantalla
    if (!this._porDespertar) {
      this._porDespertar = true;
      queueMicrotask(() => {
        if (!this._porDespertar) return;
        this._porDespertar = false;
        this.updateAllStates({ soloDespertar: true });
      });
    }
    
    // Dormir, al fotograma: no corre prisa, y quien quita un pin y pone otro no duerme al módulo entre medias
    if (this._pendingUpdate) return;
    
    this._pendingUpdate = requestAnimationFrame(() => {
      this._pendingUpdate = null;
      this.updateAllStates();
    });
  }
  
  /**
   * Cancela cualquier actualización pendiente por rAF y ejecuta
   * updateAllStates() de forma síncrona.
   * 
   * Debe llamarse al final de operaciones masivas (applyPatch,
   * resetToDefaults) para que los módulos se resincronicen
   * inmediatamente sin depender del requestAnimationFrame, que
   * puede deduplicarse o retrasarse y causar que AudioParams
   * (como el gain del noise) se queden desactualizados.
   */
  flushPendingUpdate() {
    if (!this._enabled) return;
    
    this._porDespertar = false;
    if (this._pendingUpdate) {
      cancelAnimationFrame(this._pendingUpdate);
      this._pendingUpdate = null;
    }
    this.updateAllStates();
  }
  
  /**
   * El osciloscopio, que puede recibir señal desde Panel 5 (audio) o Panel 6 (control).
   * También se llama al abrir: sin esperar al primer pin, que entretanto estaría
   * dibujando en cada fotograma unas líneas que no se mueven.
   */
  updateOscilloscope(panel5Connections = this._getPanel5Connections(), panel6Connections = this._getPanel6Connections()) {
    if (!this._enabled) return;
    const hasInput = [...panel5Connections, ...panel6Connections].some(c => c.dest?.kind === 'oscilloscope');
    this._setModuleDormant('oscilloscope', !hasInput);
  }

  /**
   * Recalcula el estado dormant de todos los módulos.
   * @param {{soloDespertar?: boolean}} [opciones] - `soloDespertar`: a los que ya no hacen falta, dejarlos como estén
   */
  updateAllStates({ soloDespertar = false } = {}) {
    if (!this._enabled) return;
    
    this._soloDespertar = soloDespertar;
    try { this._recalcular(); } finally { this._soloDespertar = false; }
  }

  /** @private */
  _recalcular() {
    
    // Acumular cambios para toast consolidado
    this._pendingChanges = { woke: [], slept: [] };
    
    const panel5Connections = this._getPanel5Connections();
    const panel6Connections = this._getPanel6Connections();
    
    // ─────────────────────────────────────────────────────────────────────────
    // OSCILLATORS (Panel 3) - 12 osciladores con 2 salidas cada uno
    // ─────────────────────────────────────────────────────────────────────────
    // Los nueve primeros salen por el Panel 5; los tres últimos, por el 6.
    for (let oscIndex = 0; oscIndex < 12; oscIndex++) {
      const sale = c => c.source?.kind === 'panel3Osc' && c.source?.oscIndex === oscIndex;
      const hasOutput = panel5Connections.some(sale) || panel6Connections.some(sale);
      
      // Solo actualizar si el módulo existe (ha sido inicializado)
      const module = this._findModule(`osc-${oscIndex}`);
      if (module) {
        this._setModuleDormant(`osc-${oscIndex}`, !hasOutput);
      }
    }
    
    // ─────────────────────────────────────────────────────────────────────────
    // NOISE GENERATORS - 2 generadores
    // ─────────────────────────────────────────────────────────────────────────
    for (let noiseIndex = 0; noiseIndex < 2; noiseIndex++) {
      const hasOutput = panel5Connections.some(c =>
        c.source?.kind === 'noiseGen' && c.source?.index === noiseIndex
      );
      this._setModuleDormant(`noise-${noiseIndex + 1}`, !hasOutput);
    }
    
    // ─────────────────────────────────────────────────────────────────────────    // RANDOM CONTROL VOLTAGE GENERATOR - filas 89-91 en Panel 6
    // ─────────────────────────────────────────────────────────────────────────────
    // El módulo completo duerme/despierta como una unidad (3 salidas)
    {
      const hasRCVOutput = panel6Connections.some(c =>
        c.source?.kind === 'randomCV'
      );
      this._setModuleDormant('random-cv', !hasRCVOutput);
    }
    
    // ─────────────────────────────────────────────────────────────────────────────
    // KEYBOARDS - 2 teclados (upper, lower), cada uno con 3 salidas en Panel 6
    // ─────────────────────────────────────────────────────────────────────────────
    for (const side of ['upper', 'lower']) {
      const kind = side === 'upper' ? 'keyboardUpper' : 'keyboardLower';
      const hasKbOutput = panel6Connections.some(c =>
        c.source?.kind === kind
      );
      this._setModuleDormant(`keyboard-${side}`, !hasKbOutput);
    }

    // ─────────────────────────────────────────────────────────────────────────
    // PANEL 1 FILTERS - 4 LP + 4 HP
    // ─────────────────────────────────────────────────────────────────────────
    for (let index = 0; index < 4; index++) {
      const hasLPUsage = panel5Connections.some(c =>
        (c.source?.kind === 'filterLP' && c.source?.index === index)
        || (c.dest?.kind === 'filterLPInput' && c.dest?.index === index)
      ) || panel6Connections.some(c =>
        c.dest?.kind === 'filterLPCutoffCV' && c.dest?.index === index
      );
      this._setModuleDormant(`filter-lp-${index + 1}`, !hasLPUsage);

      const hasHPUsage = panel5Connections.some(c =>
        (c.source?.kind === 'filterHP' && c.source?.index === index)
        || (c.dest?.kind === 'filterHPInput' && c.dest?.index === index)
      ) || panel6Connections.some(c =>
        c.dest?.kind === 'filterHPCutoffCV' && c.dest?.index === index
      );
      this._setModuleDormant(`filter-hp-${index + 1}`, !hasHPUsage);
    }

    // ─────────────────────────────────────────────────────────────────────────
    // PANEL 1 REVERBERATION
    // ─────────────────────────────────────────────────────────────────────────
    const hasReverbUsage = panel5Connections.some(c =>
      (c.source?.kind === 'reverberation' && c.source?.index === 0)
      || (c.dest?.kind === 'reverbInput' && c.dest?.index === 0)
    ) || panel6Connections.some(c =>
      c.dest?.kind === 'reverbMixCV' && c.dest?.index === 0
    );
    this._setModuleDormant('spring-reverb', !hasReverbUsage);

    // ─────────────────────────────────────────────────────────────────────────
    // PANEL 1 ECHO A.D.L.
    // ─────────────────────────────────────────────────────────────────────────
    const hasEchoUsage = panel5Connections.some(c =>
      (c.source?.kind === 'echo' && c.source?.index === 0)
      || (c.dest?.kind === 'echoInput' && c.dest?.index === 0)
    ) || panel6Connections.some(c =>
      (c.dest?.kind === 'echoMixCV' || c.dest?.kind === 'echoDelayCV') && c.dest?.index === 0
    );
    this._setModuleDormant('echo-adl', !hasEchoUsage);

    // ─────────────────────────────────────────────────────────────────────────
    // PANEL 2 OCTAVE FILTER BANK
    // ─────────────────────────────────────────────────────────────────────────
    const hasOFBUsage = panel5Connections.some(c =>
      c.source?.kind === 'octaveFilterBank'
      || c.dest?.kind === 'octaveFilterBankInput'
    );
    this._setModuleDormant('panel2-octave-filter-bank', !hasOFBUsage);

    // ─────────────────────────────────────────────────────────────────────────
    // PANEL 1 RING MODULATORS (3 instancias)
    // ─────────────────────────────────────────────────────────────────────────
    for (let rmIdx = 0; rmIdx < 3; rmIdx++) {
      const hasRMUsage = panel5Connections.some(c =>
        (c.source?.kind === 'ringModulator' && c.source?.index === rmIdx)
        || (c.dest?.kind === 'ringModInputA' && c.dest?.index === rmIdx)
        || (c.dest?.kind === 'ringModInputB' && c.dest?.index === rmIdx)
      );
      this._setModuleDormant(`ring-mod-${rmIdx + 1}`, !hasRMUsage);
    }

    // ─────────────────────────────────────────────────────────────────────────────    // INPUT AMPLIFIERS - 8 canales
    // ─────────────────────────────────────────────────────────────────────────
    // Por ahora, todos los canales comparten estado (podría granularizarse)
    // Salen por las dos matrices: audio (Panel 5) y control (Panel 6).
    const isInputAmp = c => c.source?.kind === 'inputAmp';
    const hasAnyInputConnected = panel5Connections.some(isInputAmp)
      || panel6Connections.some(isInputAmp);
    this._setModuleDormant('input-amplifiers', !hasAnyInputConnected);
    
    // ─────────────────────────────────────────────────────────────────────────
    // OSCILLOSCOPE - 2 entradas (X, Y)
    // ─────────────────────────────────────────────────────────────────────────
    this.updateOscilloscope(panel5Connections, panel6Connections);
    
    // ─────────────────────────────────────────────────────────────────────────
    // OUTPUT BUSES - 8 canales de salida
    // ─────────────────────────────────────────────────────────────────────────
    // Un Output Channel está activo si tiene entrada desde:
    // - Panel 5 (audio matrix): conexiones de audio de osciladores, noise, etc.
    // - Panel 6 (control matrix): Voltage Input (columnas 42-45 para buses 1-4)
    //
    // El Voltage Input permite usar el Output Channel como "slew limiter":
    // señal de control entra, pasa por VCA (τ=5ms), sale suavizada.
    // ─────────────────────────────────────────────────────────────────────────
    for (let busIndex = 0; busIndex < 8; busIndex++) {
      // Entrada desde Panel 5 (audio)
      const hasPanel5Input = panel5Connections.some(c =>
        c.dest?.kind === 'outputBus' && c.dest?.bus === busIndex + 1
      );
      
      // Entrada desde Panel 6 (Voltage Input - columnas 42-45)
      const hasPanel6Input = panel6Connections.some(c =>
        c.dest?.kind === 'outputBus' && c.dest?.bus === busIndex + 1
      );
      
      const hasInput = hasPanel5Input || hasPanel6Input;
      this._setModuleDormant(`output-channel-${busIndex + 1}`, !hasInput);
    }
    
    // ─────────────────────────────────────────────────────────────────────────
    // JOYSTICKS - 2 joysticks (left, right), cada uno con 2 ejes en Panel 6
    // ─────────────────────────────────────────────────────────────────────────
    // Un joystick está activo si al menos un eje tiene salida en Panel 6.
    // Solo consultan Panel 6 (control) ya que son fuentes de voltaje DC.
    // ─────────────────────────────────────────────────────────────────────────
    for (const side of ['left', 'right']) {
      const hasAnyAxisConnected = panel6Connections.some(c =>
        c.source?.kind === 'joystick' && c.source?.side === side
      );
      this._setModuleDormant(`joystick-${side}`, !hasAnyAxisConnected);
    }
    
    // ─────────────────────────────────────────────────────────────────────────
    // DIGITAL SEQUENCER 1000
    // ─────────────────────────────────────────────────────────────────────────
    // Activo si tiene cualquier conexión en Panel 5 (DAC audio, control inputs)
    // o Panel 6 (CV outputs, voltage inputs para grabación).
    {
      const hasSequencerUsage = panel5Connections.some(c =>
        c.source?.kind === 'sequencer'
        || c.dest?.kind === 'sequencerControl'
      ) || panel6Connections.some(c =>
        c.source?.kind === 'sequencer'
        || c.dest?.kind === 'sequencerInput'
      );
      this._setModuleDormant('sequencer', !hasSequencerUsage);
    }

    // ─────────────────────────────────────────────────────────────────────────
    // PITCH TO VOLTAGE CONVERTER
    // ─────────────────────────────────────────────────────────────────────────
    // Activo si tiene entrada de audio en Panel 5 o salida de voltaje en Panel 6.
    {
      const hasPVCUsage = panel5Connections.some(c =>
        c.dest?.kind === 'pitchToVoltageConverterInput'
      ) || panel6Connections.some(c =>
        c.source?.kind === 'pitchToVoltageConverter'
      );
      this._setModuleDormant('pitch-to-voltage-converter', !hasPVCUsage);
    }

    // ─────────────────────────────────────────────────────────────────────────
    // PANEL 2 ENVÍOS (4) y RETORNOS (4) EXTERNOS
    // ─────────────────────────────────────────────────────────────────────────
    // Un envío trabaja si tiene algún pin en su columna (44-47); un retorno,
    // si tiene alguno en su fila (83-86).
    for (let i = 0; i < 4; i++) {
      const hasSendUsage = panel5Connections.some(c =>
        c.dest?.kind === 'treatmentSendInput' && (c.dest?.index ?? 0) === i
      );
      this._setModuleDormant(`treatment-send-${i + 1}`, !hasSendUsage);
      const hasReturnUsage = panel5Connections.some(c =>
        c.source?.kind === 'treatmentReturn' && (c.source?.index ?? 0) === i
      );
      this._setModuleDormant(`treatment-return-${i + 1}`, !hasReturnUsage);
    }

    // ─────────────────────────────────────────────────────────────────────────
    // FREQUENCY METER
    // ─────────────────────────────────────────────────────────────────────────
    // Solo tiene entrada: mide si hay algún pin en su columna (56).
    this._setModuleDormant('frequency-meter', !panel5Connections.some(c =>
      c.dest?.kind === 'frequencyMeterInput'
    ));

    // ─────────────────────────────────────────────────────────────────────────
    // PANEL 4 SLEW LIMITERS (3) y ENVELOPE FOLLOWERS (2)
    // ─────────────────────────────────────────────────────────────────────────
    // Activos si tienen cualquier pin: entrada, control o salida.
    for (let i = 0; i < 3; i++) {
      const hasSlewUsage = panel6Connections.some(c =>
        (c.source?.kind === 'slewLimiter' && (c.source?.index ?? 0) === i)
        || ((c.dest?.kind === 'slewLimiterInput' || c.dest?.kind === 'slewLimiterControl')
          && (c.dest?.index ?? 0) === i)
      );
      this._setModuleDormant(`slew-limiter-${i + 1}`, !hasSlewUsage);
    }
    for (let i = 0; i < 2; i++) {
      const hasFollowerUsage = panel5Connections.some(c =>
        c.dest?.kind === 'envelopeFollowerInput' && (c.dest?.index ?? 0) === i
      ) || panel6Connections.some(c =>
        c.source?.kind === 'envelopeFollower' && (c.source?.index ?? 0) === i
      );
      this._setModuleDormant(`envelope-follower-${i + 1}`, !hasFollowerUsage);
    }
    
    // Envolventes: sin un pin. La que esté en Free Run o con el pulsador puesto sigue corriendo hasta
    // que se queda quieta, para su piloto (utils/latido.js)
    for (let i = 0; i < 3; i++) {
      const suyo = (n) => !!n?.kind?.startsWith('envelopeShaper') && (n.index ?? 0) === i;
      const hayPin = [...panel5Connections, ...panel6Connections].some(c => suyo(c.source) || suyo(c.dest));
      this._setModuleDormant(`envelope-shaper-${i + 1}`, !hayPin);
    }

    // Invertor/Buffer: sin entrada también trabaja, que Offset es una tensión fija
    this._setModuleDormant('invertor-buffer', !panel6Connections.some(c =>
      c.source?.kind === 'invertorBuffer' || c.dest?.kind === 'invertorBufferInput'
    ));

    // Mostrar toast consolidado si debug está activo
    this._showConsolidatedToast();
  }
  
  /**
   * Obtiene las conexiones activas de Panel 5 con información de source/dest.
   * @returns {Array<{ source: Object, dest: Object, key: string }>}
   * @private
   */
  _getPanel5Connections() {
    const routing = this.app._panel3Routing;
    if (!routing?.connections) return [];
    
    const connections = [];
    for (const key of Object.keys(routing.connections)) {
      const [rowStr, colStr] = key.split(':');
      const rowIndex = parseInt(rowStr, 10);
      const colIndex = parseInt(colStr, 10);
      
      const source = routing.sourceMap?.get(rowIndex);
      const dest = routing.destMap?.get(colIndex);
      
      if (source || dest) {
        connections.push({ source, dest, key });
      }
    }
    
    return connections;
  }
  
  /**
   * Obtiene las conexiones activas de Panel 6.
   * @returns {Array<{ source: Object, dest: Object, key: string }>}
   * @private
   */
  _getPanel6Connections() {
    const routing = this.app._panel6Routing;
    if (!routing?.connections) return [];
    
    const connections = [];
    for (const key of Object.keys(routing.connections)) {
      const [rowStr, colStr] = key.split(':');
      const rowIndex = parseInt(rowStr, 10);
      const colIndex = parseInt(colStr, 10);
      
      const source = routing.sourceMap?.get(rowIndex);
      const dest = routing.destMap?.get(colIndex);
      
      if (source || dest) {
        connections.push({ source, dest, key });
      }
    }
    
    return connections;
  }
  
  /**
   * Cambia el estado dormant de un módulo si es diferente al actual.
   * @param {string} moduleId - ID del módulo
   * @param {boolean} dormant - true para desactivar, false para activar
   * @private
   */
  _setModuleDormant(moduleId, dormant) {
    if (dormant && this._soloDespertar) return;
    const currentState = this._moduleStates.get(moduleId);
    const module = this._findModule(moduleId);
    // El que se haya creado después (los canales de salida, al encender) nace despierto, conste lo que conste
    const alDia = module?._isDormant === undefined || module._isDormant === dormant;
    if (currentState?.isDormant === dormant && alDia) return;
    
    this._moduleStates.set(moduleId, { isDormant: dormant });
    
    if (module?.setDormant) {
      module.setDormant(dormant);
      if (!dormant) this.app.sesiones?.reproductor.alDespertar(moduleId);
      
      // Acumular cambio para toast consolidado
      if (this._debugIndicators && this._pendingChanges) {
        if (dormant) {
          this._pendingChanges.slept.push(moduleId);
        } else {
          this._pendingChanges.woke.push(moduleId);
        }
      }
    }
  }
  
  /**
   * Muestra un toast consolidado con todos los cambios de estado.
   * @private
   */
  _showConsolidatedToast() {
    if (!this._debugIndicators || !this._pendingChanges) return;
    
    const { woke, slept } = this._pendingChanges;
    if (woke.length === 0 && slept.length === 0) return;
    
    const parts = [];
    if (woke.length > 0) {
      parts.push(`🔊 ${woke.join(', ')}`);
    }
    if (slept.length > 0) {
      parts.push(`💤 ${slept.join(', ')}`);
    }
    
    showToast(parts.join(' | '), 2000);
    this._pendingChanges = null;
  }
  
  /**
   * Encuentra un módulo por su ID.
   * @param {string} moduleId
   * @returns {Object|null}
   * @private
   */
  _findModule(moduleId) {
    // Osciladores de Panel 3 (construidos dinámicamente)
    if (moduleId.startsWith('osc-')) {
      const oscIndex = parseInt(moduleId.split('-')[1], 10);
      // Los osciladores están en _panelAudios[3].nodes
      return this.app._panelAudios?.[3]?.nodes?.[oscIndex];
    }
    
    // Noise modules
    if (moduleId === 'noise-1') {
      return this.app._panel3LayoutData?.noiseAudioModules?.noise1;
    }
    if (moduleId === 'noise-2') {
      return this.app._panel3LayoutData?.noiseAudioModules?.noise2;
    }
    
    // Random Control Voltage Generator
    if (moduleId === 'random-cv') {
      return this.app._panel3LayoutData?.randomCVAudio;
    }
    
    // Keyboards
    if (moduleId === 'keyboard-upper') {
      return this.app._keyboardModules?.upper;
    }
    if (moduleId === 'keyboard-lower') {
      return this.app._keyboardModules?.lower;
    }

    // Panel 1 filters
    if (moduleId.startsWith('filter-lp-')) {
      const index = moduleId.split('-').pop();
      return this.app._panel1FilterModules?.[`flp${index}`] ?? null;
    }
    if (moduleId.startsWith('filter-hp-')) {
      const index = moduleId.split('-').pop();
      return this.app._panel1FilterModules?.[`fhp${index}`] ?? null;
    }

    // Panel 1 reverberation
    if (moduleId === 'spring-reverb') {
      return this.app._panel1ReverbModule ?? null;
    }

    // Panel 1 echo
    if (moduleId === 'echo-adl') {
      return this.app._panel1EchoModule ?? null;
    }

    // Panel 1 ring modulators
    if (moduleId.startsWith('ring-mod-')) {
      const index = parseInt(moduleId.split('-').pop(), 10) - 1;
      return this.app._panel1RingModModules?.[index] ?? null;
    }
    
    // Oscilloscope
    if (moduleId === 'oscilloscope') {
      return this.app.oscilloscope;
    }
    
    // Input amplifiers
    if (moduleId === 'input-amplifiers') {
      return this.app.inputAmplifiers;
    }
    
    // Output channels
    if (moduleId.startsWith('output-channel-')) {
      const busIndex = parseInt(moduleId.split('-')[2], 10) - 1;
      return this.app.engine?.outputBuses?.[busIndex];
    }
    
    // Joystick modules
    if (moduleId === 'joystick-left') {
      return this.app._joystickModules?.left;
    }
    if (moduleId === 'joystick-right') {
      return this.app._joystickModules?.right;
    }

    // Digital Sequencer
    if (moduleId === 'sequencer') {
      return this.app._sequencerModule ?? null;
    }

    // Pitch to Voltage Converter
    if (moduleId === 'pitch-to-voltage-converter') {
      return this.app._pvcModule ?? null;
    }

    // Panel 2: envíos y retornos externos
    if (moduleId.startsWith('treatment-send-')) {
      const index = parseInt(moduleId.split('-').pop(), 10) - 1;
      return this.app._treatmentSendModules?.[index] ?? null;
    }
    if (moduleId.startsWith('treatment-return-')) {
      const index = parseInt(moduleId.split('-').pop(), 10) - 1;
      return this.app._treatmentReturnModules?.[index] ?? null;
    }

    // Panel 2: frecuencímetro
    if (moduleId === 'frequency-meter') {
      return this.app._frequencyMeterModule ?? null;
    }

    // Panel 4: Invertor/Buffer, slew limiters y envelope followers
    if (moduleId === 'invertor-buffer') {
      return this.app._invertorBufferModule ?? null;
    }
    if (moduleId.startsWith('slew-limiter-')) {
      const index = parseInt(moduleId.split('-').pop(), 10) - 1;
      return this.app._slewLimiterModules?.[index] ?? null;
    }
    if (moduleId.startsWith('envelope-shaper-')) {
      const index = parseInt(moduleId.split('-').pop(), 10) - 1;
      return this.app._envelopeShaperModules?.[index] ?? null;
    }
    if (moduleId.startsWith('envelope-follower-')) {
      const index = parseInt(moduleId.split('-').pop(), 10) - 1;
      return this.app._envelopeFollowerModules?.[index] ?? null;
    }
    
    // Módulos registrados en engine
    return this.app.engine?.findModule?.(moduleId) ?? null;
  }
  
  /**
   * Despierta todos los módulos (sale de dormancy).
   * @private
   */
  _wakeAllModules() {
    for (const [moduleId] of this._moduleStates) {
      this._setModuleDormant(moduleId, false);
    }
    this._moduleStates.clear();
    
  }
  
  /**
   * Obtiene el estado dormant de un módulo.
   * @param {string} moduleId
   * @returns {boolean}
   */
  isDormant(moduleId) {
    return this._moduleStates.get(moduleId)?.isDormant ?? false;
  }
  
  /**
   * Obtiene estadísticas de dormancy para debugging.
   * @returns {{ total: number, dormant: number, active: number }}
   */
  getStats() {
    let dormant = 0;
    let active = 0;
    
    for (const [, state] of this._moduleStates) {
      if (state.isDormant) {
        dormant++;
      } else {
        active++;
      }
    }
    
    return {
      total: this._moduleStates.size,
      dormant,
      active
    };
  }
}
