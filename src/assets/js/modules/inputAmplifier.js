/**
 * ═══════════════════════════════════════════════════════════════════════════
 * INPUT AMPLIFIER MODULE - SynthiGME
 * ═══════════════════════════════════════════════════════════════════════════
 * 
 * Módulo de audio para los 8 canales de entrada del sintetizador,
 * emulando los Input Amplifiers del EMS Synthi 100 (1971).
 * 
 * ─────────────────────────────────────────────────────────────────────────────
 * CARACTERÍSTICAS DEL SYNTHI 100 ORIGINAL
 * ─────────────────────────────────────────────────────────────────────────────
 * 
 * El Synthi 100 incluía 8 amplificadores de entrada (Rows 1-8 en la matriz),
 * cada uno con un control de nivel (Level) que ajustaba la ganancia de
 * señales externas antes de entrar a la matriz de ruteo principal.
 * 
 * ─────────────────────────────────────────────────────────────────────────────
 * IMPLEMENTACIÓN
 * ─────────────────────────────────────────────────────────────────────────────
 * 
 * Este módulo gestiona los 8 canales de entrada:
 * - Cada canal tiene un GainNode con el LEVEL: dial de 0 a 10, 10K LOG como
 *   en el plano (D100-12 W1/1). A 10, ganancia 1; a 5, −21 dB; a 0, silencio
 * - Las salidas se registran para conexión a la matriz (Panel 5)
 * 
 * Cadena de audio por canal:
 *   [Input] → [GainNode (level)] → output (a matriz)
 * 
 * ─────────────────────────────────────────────────────────────────────────────
 * USO
 * ─────────────────────────────────────────────────────────────────────────────
 * 
 * ```javascript
 * const inputAmps = new InputAmplifierModule(engine, 'input-amplifiers');
 * await inputAmps.start();
 * inputAmps.setLevel(0, 10);  // Canal 1 al tope (ganancia 1)
 * inputAmps.setLevel(1, 5);   // Canal 2 a 5 (−21 dB)
 * 
 * // Conectar fuente externa al canal 1
 * sourceNode.connect(inputAmps.getInputNode(0));
 * ```
 * 
 * ═══════════════════════════════════════════════════════════════════════════
 * @version 1.0.0
 * @author SynthiGME Team
 * ═══════════════════════════════════════════════════════════════════════════
 */

import { Module } from '../core/engine.js';
import { dialToLogGain } from '../utils/audioConversions.js';

export class InputAmplifierModule extends Module {
  
  /**
   * @param {AudioEngine} engine - Instancia del motor de audio
   * @param {string} id - Identificador único del módulo
   * @param {Object} [config={}] - Configuración inicial desde blueprint
   * @param {number} [config.channels=8] - Número de canales de entrada
   * @param {number} [config.initialLevel=0] - Mando LEVEL inicial de todos los canales (0-10)
   * @param {number} [config.levelLogBase=100] - Base de la curva del 10K LOG
   * @param {number} [config.levelSmoothingTime=0.03] - Tiempo de suavizado para cambios de nivel
   */
  constructor(engine, id, config = {}) {
    super(engine, id, 'Input Amp');
    
    /**
     * Configuración del módulo
     * @type {Object}
     */
    this.config = {
      channels: config.channels ?? 8,
      initialLevel: config.initialLevel ?? 0,
      levelLogBase: config.levelLogBase ?? 100,
      levelSmoothingTime: config.levelSmoothingTime ?? 0.03
    };
    
    /**
     * Nodos de ganancia, uno por canal
     * @type {GainNode[]}
     */
    this.gainNodes = [];
    
    /**
     * Posición del mando LEVEL de cada canal (0-10)
     * @type {number[]}
     */
    this.levels = new Array(this.config.channels).fill(this.config.initialLevel);
    
    /**
     * Estado de inicialización
     * @type {boolean}
     */
    this.isStarted = false;
  }

  /**
   * Ganancia del LEVEL (10K LOG) para una posición del mando.
   * @param {number} dial - 0 a 10
   * @returns {number} 0 a 1
   */
  levelToGain(dial) {
    return dialToLogGain(dial, this.config.levelLogBase);
  }

  /**
   * Inicializa los nodos de audio para cada canal
   * @private
   */
  _initAudioNodes() {
    const ctx = this.getAudioCtx();
    if (!ctx || this.gainNodes.length > 0) return;
    
    for (let i = 0; i < this.config.channels; i++) {
      const gain = ctx.createGain();
      gain.gain.value = this.levelToGain(this.levels[i]);
      
      this.gainNodes.push(gain);
      
      // Registrar salida para la matriz de ruteo
      this.outputs.push({
        id: `channel-${i + 1}`,
        kind: 'audio',
        node: gain,
        label: `Channel ${i + 1}`
      });
    }
  }

  /**
   * Inicia el módulo
   */
  async start() {
    this._initAudioNodes();
    this.isStarted = true;
  }

  /**
   * Detiene el módulo
   */
  stop() {
    this.isStarted = false;
    // Los GainNodes no necesitan cleanup especial
  }

  /**
   * Establece el nivel de un canal
   * @param {number} channel - Índice del canal (0-7)
   * @param {number} level - Posición del mando LEVEL (0-10)
   */
  setLevel(channel, level) {
    if (channel < 0 || channel >= this.config.channels) return;
    
    const clampedLevel = Math.max(0, Math.min(10, level));
    this.levels[channel] = clampedLevel;
    
    const gain = this.gainNodes[channel];
    if (gain) {
      const ctx = this.getAudioCtx();
      const now = ctx?.currentTime ?? 0;
      gain.gain.cancelScheduledValues(now);
      gain.gain.setTargetAtTime(this.levelToGain(clampedLevel), now, this.config.levelSmoothingTime);
    }
  }

  /**
   * Obtiene la posición del mando LEVEL de un canal (0-10)
   * @param {number} channel - Índice del canal (0-7)
   * @returns {number}
   */
  getLevel(channel) {
    return this.levels[channel] ?? 0;
  }

  /**
   * Obtiene el nodo de entrada de un canal (para conectar fuentes externas)
   * @param {number} channel - Índice del canal (0-7)
   * @returns {GainNode|null}
   */
  getInputNode(channel) {
    return this.gainNodes[channel] ?? null;
  }

  /**
   * Obtiene el nodo de salida de un canal
   * @param {number} channel - Índice del canal (0-7)
   * @returns {GainNode|null}
   */
  getOutputNode(channel) {
    return this.gainNodes[channel] ?? null;
  }

  /**
   * Obtiene todos los nodos de salida
   * @returns {GainNode[]}
   */
  getAllOutputNodes() {
    return [...this.gainNodes];
  }

  /**
   * Maneja el cambio de estado dormant.
   * Cuando dormant, silencia todos los canales para evitar procesamiento innecesario.
   * @param {boolean} dormant - true si entrando en dormancy, false si saliendo
   * @protected
   */
  _onDormancyChange(dormant) {
    const ctx = this.getAudioCtx();
    if (!ctx) return;
    
    const rampTime = 0.01;
    const now = ctx.currentTime;
    
    if (dormant) {
      // Guardar niveles y silenciar todos los canales
      this._preDormantLevels = [...this.levels];
      for (const gain of this.gainNodes) {
        this._rampGain(gain, 0, now, rampTime);
      }
      console.log(`[Dormancy] InputAmplifiers: DORMANT`);
    } else {
      // Restaurar niveles actuales (pueden haber cambiado durante dormancy
      // por patch load, por lo que usamos this.levels en vez del snapshot)
      for (let i = 0; i < this.gainNodes.length; i++) {
        this._rampGain(this.gainNodes[i], this.levelToGain(this.levels[i] || 0), now, rampTime);
      }
      console.log(`[Dormancy] InputAmplifiers: ACTIVE`);
    }
  }
}
