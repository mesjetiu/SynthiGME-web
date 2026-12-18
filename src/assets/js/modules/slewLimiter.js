/**
 * SlewLimiterModule — uno de los tres slew limiters del Synthi 100
 * (planos D100-06 C1 y W; worklet slewLimiter.worklet.js)
 *
 * Cadena:
 *   inputGain (VOLTAGE I/P) → slew-limiter.worklet → outputGain (VOLTAGE O/P)
 *                              ▲ AudioParam slewCV (SLEW CONTROL)
 *
 * Mando: Slew Rate (0-10). 0 = lo más rápido (~92 V/s); hacia 10 la
 * pendiente baja lineal y pasado ~9,5 la salida se congela.
 *
 * Matriz de control (panel 6): entrada en las columnas 54-56, control en
 * las 57-59 y salida en las filas 94-96.
 *
 * @version 1.0.0
 */

import { Module, setParamSmooth } from '../core/engine.js';
import { attachProcessorErrorHandler, sendWorkletMessage, safeDisconnectAll } from '../utils/audio.js';
import { createLogger } from '../utils/logger.js';
import { slewLimiterConfig } from '../configs/index.js';
import { clamp } from '../utils/math.js';

const log = createLogger('SlewLimiterModule');

export class SlewLimiterModule extends Module {
  /**
   * @param {Object} engine - AudioEngine
   * @param {string} id - p. ej. 'panel4-slew-1'
   * @param {number} index - 0, 1 o 2
   * @param {Object} [options]
   */
  constructor(engine, id, index = 0, options = {}) {
    super(engine, id, `Slew Limiter ${index + 1}`);
    this.index = index;
    this.audioConfig = {
      ...(slewLimiterConfig.audio || {}),
      ...(options.audio || {})
    };
    this.values = {
      rate: options.initialValues?.rate ?? slewLimiterConfig.knobs?.rate?.initial ?? 0
    };
    this.inputGain = null;
    this.workletNode = null;
    this.outputGain = null;
    this._keepaliveGain = null;
    this.isStarted = false;
  }

  _initAudioNodes() {
    const ctx = this.getAudioCtx();
    if (!ctx || this.workletNode) {
      return;
    }
    const processorOptions = {};
    for (const [key, value] of Object.entries(this.audioConfig)) {
      if (typeof value === 'number') processorOptions[key] = value;
    }
    processorOptions.initialRate = this.values.rate;
    try {
      this.workletNode = new AudioWorkletNode(ctx, 'slew-limiter', {
        numberOfInputs: 1,
        numberOfOutputs: 1,
        outputChannelCount: [1],
        parameterData: { slewCV: 0 },
        processorOptions
      });
      attachProcessorErrorHandler(this.workletNode, `slew-limiter[${this.id}]`);

      this.inputGain = ctx.createGain();
      this.inputGain.gain.value = 1;
      this.outputGain = ctx.createGain();
      this.outputGain.gain.value = 1;
      this.inputGain.connect(this.workletNode);
      this.workletNode.connect(this.outputGain);

      // Keepalive: la salida solo va a AudioParams; así process() no se para
      this._keepaliveGain = ctx.createGain();
      this._keepaliveGain.gain.value = 0;
      this.workletNode.connect(this._keepaliveGain);
      this._keepaliveGain.connect(ctx.destination);

      this.inputs.push({ id: 'voltage', kind: 'slewLimiterInput', index: this.index, node: this.inputGain, label: `${this.name} In` });
      this.outputs.push({ id: 'voltage', kind: 'slewLimiter', index: this.index, node: this.outputGain, label: `${this.name} Out` });

      sendWorkletMessage(this.workletNode, { type: 'setRate', value: this.values.rate });
    } catch (error) {
      log.error(`[${this.id}] Error inicializando nodos:`, error);
    }
  }

  start() {
    if (this.isStarted) return;
    this._initAudioNodes();
    this.isStarted = !!this.workletNode;
  }

  stop() {
    if (!this.isStarted) return;
    try {
      sendWorkletMessage(this.workletNode, { type: 'stop' });
      safeDisconnectAll(this.inputGain, this.workletNode, this.outputGain, this._keepaliveGain);
    } catch (error) {
      log.warn(`[${this.id}] stop error`, error);
    }
    this.inputGain = null;
    this.workletNode = null;
    this.outputGain = null;
    this._keepaliveGain = null;
    this.inputs.length = 0;
    this.outputs.length = 0;
    this.isStarted = false;
  }

  /** @param {number} value - Slew Rate, 0 a 10 */
  setRate(value) {
    this.values.rate = clamp(value, 0, 10);
    if (this._isDormant) return;
    sendWorkletMessage(this.workletNode, { type: 'setRate', value: this.values.rate });
  }

  getInputNode() {
    if (!this.inputGain) this._initAudioNodes();
    return this.inputGain;
  }

  getOutputNode() {
    if (!this.outputGain) this._initAudioNodes();
    return this.outputGain;
  }

  getSlewCVParam() {
    if (!this.workletNode) this._initAudioNodes();
    return this.workletNode?.parameters?.get('slewCV') ?? null;
  }

  serialize() {
    return { rate: this.values.rate };
  }

  deserialize(data) {
    if (data && data.rate !== undefined) this.setRate(data.rate);
  }

  _onDormancyChange(dormant) {
    sendWorkletMessage(this.workletNode, { type: 'setDormant', dormant });
    const ctx = this.getAudioCtx();
    if (!ctx || !this.outputGain) return;
    setParamSmooth(this.outputGain.gain, dormant ? 0 : 1, ctx, { ramp: 0.01 });
    if (!dormant) {
      sendWorkletMessage(this.workletNode, { type: 'setRate', value: this.values.rate });
    }
  }
}

export default SlewLimiterModule;
