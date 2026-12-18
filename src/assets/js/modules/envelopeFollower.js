/**
 * EnvelopeFollowerModule — uno de los dos envelope followers del Synthi 100
 * (planos D100-14 C1 y W; worklet envelopeFollower.worklet.js)
 *
 * Cadena:
 *   inputGain (SIGNAL INPUT) → envelope-follower.worklet → outputGain (VOLTAGE OUT)
 *
 * Mando: Range (el LEVEL del plano), 0-10: −salida a 0, nada en el centro,
 * +salida a 10. La salida es logarítmica: ~0,9 V por cada 6 dB.
 *
 * Matrices: entrada de audio en el panel 5 (columnas 48 y 49); salida de
 * control en el panel 6 (filas 92 y 93).
 *
 * @version 1.0.0
 */

import { Module, setParamSmooth } from '../core/engine.js';
import { attachProcessorErrorHandler, sendWorkletMessage, safeDisconnectAll } from '../utils/audio.js';
import { createLogger } from '../utils/logger.js';
import { envelopeFollowerConfig } from '../configs/index.js';
import { clamp } from '../utils/math.js';

const log = createLogger('EnvelopeFollowerModule');

export class EnvelopeFollowerModule extends Module {
  /**
   * @param {Object} engine - AudioEngine
   * @param {string} id - p. ej. 'panel4-envelope-follower-1'
   * @param {number} index - 0 o 1
   * @param {Object} [options]
   */
  constructor(engine, id, index = 0, options = {}) {
    super(engine, id, `Envelope Follower ${index + 1}`);
    this.index = index;
    this.audioConfig = {
      ...(envelopeFollowerConfig.audio || {}),
      ...(options.audio || {})
    };
    this.values = {
      level: options.initialValues?.level ?? envelopeFollowerConfig.knobs?.level?.initial ?? 5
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
    processorOptions.initialLevel = this.values.level;
    try {
      this.workletNode = new AudioWorkletNode(ctx, 'envelope-follower', {
        numberOfInputs: 1,
        numberOfOutputs: 1,
        outputChannelCount: [1],
        processorOptions
      });
      attachProcessorErrorHandler(this.workletNode, `envelope-follower[${this.id}]`);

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

      this.inputs.push({ id: 'audio', kind: 'envelopeFollowerInput', index: this.index, node: this.inputGain, label: `${this.name} In` });
      this.outputs.push({ id: 'voltage', kind: 'envelopeFollower', index: this.index, node: this.outputGain, label: `${this.name} Out` });

      sendWorkletMessage(this.workletNode, { type: 'setLevel', value: this.values.level });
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

  /** @param {number} value - Range (LEVEL), 0 a 10; 5 = salida nula */
  setLevel(value) {
    this.values.level = clamp(value, 0, 10);
    if (this._isDormant) return;
    sendWorkletMessage(this.workletNode, { type: 'setLevel', value: this.values.level });
  }

  getInputNode() {
    if (!this.inputGain) this._initAudioNodes();
    return this.inputGain;
  }

  getOutputNode() {
    if (!this.outputGain) this._initAudioNodes();
    return this.outputGain;
  }

  serialize() {
    return { level: this.values.level };
  }

  deserialize(data) {
    if (data && data.level !== undefined) this.setLevel(data.level);
  }

  _onDormancyChange(dormant) {
    sendWorkletMessage(this.workletNode, { type: 'setDormant', dormant });
    const ctx = this.getAudioCtx();
    if (!ctx || !this.outputGain) return;
    setParamSmooth(this.outputGain.gain, dormant ? 0 : 1, ctx, { ramp: 0.01 });
    if (!dormant) {
      sendWorkletMessage(this.workletNode, { type: 'setLevel', value: this.values.level });
    }
  }
}

export default EnvelopeFollowerModule;
