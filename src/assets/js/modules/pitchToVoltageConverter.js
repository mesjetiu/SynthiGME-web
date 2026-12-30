/**
 * El convertidor de altura a tensión del Synthi 100 (D100-25 C1). El circuito entero, con su mando, está en
 * worklets/pitchToVoltageConverter.worklet.js; aquí, el mando y los dos enchufes con las matrices.
 */

import { Module, setParamSmooth } from '../core/engine.js';
import { createLogger } from '../utils/logger.js';
import { attachProcessorErrorHandler, sendWorkletMessage, safeDisconnectAll } from '../utils/audio.js';
import { clamp } from '../utils/math.js';
import { pitchToVoltageConverterConfig } from '../configs/index.js';
import { sinSuavizar } from '../utils/deGolpe.js';

const log = createLogger('PVCModule');
const { circuito, knobs, ramps } = pitchToVoltageConverterConfig;

export class PitchToVoltageConverterModule extends Module {
  constructor(engine, id) {
    super(engine, id, 'Pitch to Voltage Converter');
    this.values = { range: knobs.range.initial };
    this.workletNode = null;
    this.isStarted = false;
  }

  _initAudioNodes() {
    const ctx = this.getAudioCtx();
    if (!ctx || this.workletNode) return;

    try {
      this.workletNode = new AudioWorkletNode(ctx, 'pitch-to-voltage-converter', {
        numberOfInputs: 1,
        numberOfOutputs: 1,
        channelCount: 1,
        channelCountMode: 'explicit',
        outputChannelCount: [1],
        parameterData: { spread: this._spread() },
        processorOptions: { circuito }
      });
      attachProcessorErrorHandler(this.workletNode, 'pitch-to-voltage-converter');

      this.inputs.push({ id: 'audio', kind: 'pitchToVoltageConverterInput', node: this.workletNode, label: 'PVC Audio In' });
      this.outputs.push({ id: 'voltage', kind: 'pitchToVoltageConverter', node: this.workletNode, label: 'PVC Voltage Out' });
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
    sendWorkletMessage(this.workletNode, { type: 'stop' });
    safeDisconnectAll(this.workletNode);
    this.workletNode = null;
    this.inputs.length = 0;
    this.outputs.length = 0;
    this.isStarted = false;
  }

  /** Fracción del cursor de Pitch Spread, 10K LIN. */
  _spread() {
    return this.values.range / knobs.range.max;
  }

  /** @param {number} dial - 0 (siempre la misma tensión) a 10 (una octava por octava) */
  setRange(dial) {
    this.values.range = clamp(dial, knobs.range.min, knobs.range.max);
    if (this._isDormant) return;
    const param = this.workletNode?.parameters?.get('spread');
    const ctx = this.getAudioCtx();
    if (param && ctx) setParamSmooth(param, this._spread(), ctx, { ramp: ramps.range, tension: true });
  }

  /** @param {string} inputId - 'audio' */
  getInputNode(inputId) {
    if (inputId !== 'audio') return null;
    if (!this.workletNode) this._initAudioNodes();
    return this.workletNode;
  }

  /** @param {string} outputId - 'voltage' */
  getOutputNode(outputId) {
    if (outputId !== 'voltage') return null;
    if (!this.workletNode) this._initAudioNodes();
    return this.workletNode;
  }

  serialize() {
    return { range: this.values.range };
  }

  deserialize(data) {
    if (data?.range !== undefined) this.setRange(data.range);
  }

  _onDormancyChange(dormant) {
    sendWorkletMessage(this.workletNode, { type: 'setDormant', dormant });
    if (!dormant) sinSuavizar(() => this.setRange(this.values.range));
  }
}
