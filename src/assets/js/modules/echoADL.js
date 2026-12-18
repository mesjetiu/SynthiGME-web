/**
 * EchoADLModule — Echo A.D.L. del Synthi 100 (plano D100-09 C1)
 *
 * Cadena de audio:
 *   inputGain(1) → echoADL.worklet → outputGain(level)
 *
 * Controles:
 *   - Delay (0-10): reloj del BBD; hacia 10 el eco se alarga (~28 → ~571 ms).
 *     CV por el AudioParam delayCV (Panel 6, columna 3).
 *   - Mix (0-10): cuánto eco se suma a la directa. CV por mixCV (columna 2).
 *   - Feedback (0-10): realimentación; cerca del tope autooscila.
 *   - Level (0-10): ganancia de salida con curva logarítmica (base 100).
 *
 * @version 1.0.0
 */

import { Module, setParamSmooth } from '../core/engine.js';
import { attachProcessorErrorHandler, sendWorkletMessage, safeDisconnectAll } from '../utils/audio.js';
import { createLogger } from '../utils/logger.js';
import { echoConfig } from '../configs/index.js';
import { clamp } from '../utils/math.js';
import { dialToLogGain } from '../utils/audioConversions.js';

const log = createLogger('EchoADLModule');

const WORKLET_KNOBS = ['delay', 'mix', 'feedback'];
const MESSAGE_TYPES = { delay: 'setDelay', mix: 'setMix', feedback: 'setFeedback' };

export class EchoADLModule extends Module {
  constructor(engine, id, options = {}) {
    super(engine, id, 'Echo A.D.L.');

    this.sourceKind = options.sourceKind || 'echo';
    this.audioConfig = {
      ...(echoConfig.audio || {}),
      ...(options.audio || {})
    };
    this.ramps = {
      level: options.ramps?.level ?? 0.06
    };

    this.values = {
      delay: options.initialValues?.delay ?? 5,
      mix: options.initialValues?.mix ?? 0,
      feedback: options.initialValues?.feedback ?? 0,
      level: options.initialValues?.level ?? 0
    };

    this.inputGain = null;
    this.workletNode = null;
    this.outputGain = null;
    this.isStarted = false;
  }

  _levelDialToGain(dialValue) {
    return dialToLogGain(dialValue, this.audioConfig.levelLogBase ?? 100);
  }

  _initAudioNodes() {
    const ctx = this.getAudioCtx();
    if (!ctx || this.workletNode) {
      return;
    }

    this.inputGain = ctx.createGain();
    this.inputGain.gain.value = 1;

    const processorOptions = {};
    for (const [key, value] of Object.entries(this.audioConfig)) {
      if (key !== 'levelLogBase' && typeof value === 'number') {
        processorOptions[key] = value;
      }
    }
    // Los mandos de partida, para que el worklet no arranque desde sus valores
    // por defecto (los mensajes del puerto llegan con el audio ya en marcha)
    processorOptions.initialDelay = this.values.delay;
    processorOptions.initialMix = this.values.mix;
    processorOptions.initialFeedback = this.values.feedback;

    this.workletNode = new AudioWorkletNode(ctx, 'echo-adl', {
      numberOfInputs: 1,
      numberOfOutputs: 1,
      outputChannelCount: [1],
      parameterData: { delayCV: 0, mixCV: 0 },
      processorOptions
    });
    attachProcessorErrorHandler(this.workletNode, `echo-adl[${this.id}]`);

    this._sendAllKnobs();

    this.outputGain = ctx.createGain();
    this.outputGain.gain.value = this._levelDialToGain(this.values.level);

    this.inputGain.connect(this.workletNode);
    this.workletNode.connect(this.outputGain);

    this.outputs.push({
      id: 'audio',
      kind: this.sourceKind,
      index: 0,
      node: this.outputGain,
      label: this.name
    });
  }

  _sendAllKnobs() {
    for (const key of WORKLET_KNOBS) {
      sendWorkletMessage(this.workletNode, { type: MESSAGE_TYPES[key], value: this.values[key] });
    }
  }

  start() {
    if (this.isStarted) {
      return;
    }
    this._initAudioNodes();
    this.isStarted = !!this.workletNode;
  }

  stop() {
    if (!this.isStarted) {
      return;
    }
    try {
      sendWorkletMessage(this.workletNode, { type: 'stop' });
      safeDisconnectAll(this.inputGain, this.workletNode, this.outputGain);
    } catch (error) {
      log.warn(`[${this.id}] stop error`, error);
    }
    this.inputGain = null;
    this.workletNode = null;
    this.outputGain = null;
    this.outputs.length = 0;
    this.isStarted = false;
  }

  _setWorkletKnob(key, value) {
    this.values[key] = clamp(value, 0, 10);
    if (this._isDormant) {
      return;
    }
    sendWorkletMessage(this.workletNode, { type: MESSAGE_TYPES[key], value: this.values[key] });
  }

  setDelay(value) {
    this._setWorkletKnob('delay', value);
  }

  setMix(value) {
    this._setWorkletKnob('mix', value);
  }

  setFeedback(value) {
    this._setWorkletKnob('feedback', value);
  }

  setLevel(value) {
    this.values.level = clamp(value, 0, 10);
    if (this._isDormant) {
      return;
    }
    this._applyLevel();
  }

  _applyLevel(targetValue = this.values.level) {
    const ctx = this.getAudioCtx();
    if (!ctx || !this.outputGain) {
      return;
    }
    setParamSmooth(this.outputGain.gain, this._levelDialToGain(targetValue), ctx, {
      ramp: this.ramps.level
    });
  }

  getInputNode() {
    if (!this.inputGain) {
      this._initAudioNodes();
    }
    return this.inputGain;
  }

  getOutputNode() {
    if (!this.outputGain) {
      this._initAudioNodes();
    }
    return this.outputGain;
  }

  getDelayCVParam() {
    if (!this.workletNode) {
      this._initAudioNodes();
    }
    return this.workletNode?.parameters?.get('delayCV') ?? null;
  }

  getMixCVParam() {
    if (!this.workletNode) {
      this._initAudioNodes();
    }
    return this.workletNode?.parameters?.get('mixCV') ?? null;
  }

  _onDormancyChange(dormant) {
    sendWorkletMessage(this.workletNode, { type: 'setDormant', dormant });

    const ctx = this.getAudioCtx();
    if (!ctx || !this.outputGain) {
      return;
    }
    if (dormant) {
      setParamSmooth(this.outputGain.gain, 0, ctx, { ramp: 0.01 });
      return;
    }
    // Al despertar, los mandos que se movieron mientras dormía
    this._applyLevel(this.values.level);
    this._sendAllKnobs();
  }
}

export default EchoADLModule;
