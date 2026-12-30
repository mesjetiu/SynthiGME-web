/**
 * La reverberación de muelle del Synthi 100 (D100-16 C1). El circuito entero, con sus dos mandos, está en
 * worklets/springReverb.worklet.js; aquí, los mandos y el enchufe con las matrices.
 */

import { Module, setParamSmooth } from '../core/engine.js';
import { attachProcessorErrorHandler, sendWorkletMessage, safeDisconnectAll } from '../utils/audio.js';
import { createLogger } from '../utils/logger.js';
import { reverberationConfig } from '../configs/index.js';
import { clamp } from '../utils/math.js';
import { dialToLogGain } from '../utils/audioConversions.js';
import { voltiosDeMix } from '../utils/reverbD100.js';
import { DIGITAL_TO_VOLTAGE } from '../utils/voltageConstants.js';
import { SUAVIZADO_MANDO_S } from '../configs/suavizado.js';
import { ponerDeGolpe, sinSuavizar } from '../utils/deGolpe.js';

const log = createLogger('SpringReverbModule');

export class SpringReverbModule extends Module {
  constructor(engine, id, options = {}) {
    const index = options.index ?? 1;
    super(engine, id, `Reverb ${index}`);

    this.index = index;
    this.sourceKind = options.sourceKind || 'reverberation';
    this.ramps = {
      level: options.ramps?.level ?? SUAVIZADO_MANDO_S,
      mix: options.ramps?.mix ?? SUAVIZADO_MANDO_S
    };

    this.values = {
      mix: options.initialValues?.mix ?? 0,
      level: options.initialValues?.level ?? 0
    };

    this.inputGain = null;
    this.workletNode = null;
    this.isStarted = false;
  }

  /** Lo que suma el mando de mezcla a lo que llega de la matriz (unidades digitales). */
  _mixDialToControl(dialValue) {
    return voltiosDeMix(dialValue) / DIGITAL_TO_VOLTAGE;
  }

  /** Fracción del cursor de Level, 10K LOG. */
  _levelDialToGain(dialValue) {
    return dialToLogGain(dialValue, reverberationConfig.levelLogBase);
  }

  _initAudioNodes() {
    const ctx = this.getAudioCtx();
    if (!ctx || this.workletNode) {
      return;
    }

    this.inputGain = ctx.createGain();
    this.inputGain.gain.value = 1;

    this.workletNode = new AudioWorkletNode(ctx, 'spring-reverb', {
      numberOfInputs: 1,
      numberOfOutputs: 1,
      outputChannelCount: [1],
      parameterData: {
        mixControl: this._mixDialToControl(this.values.mix),
        level: this._levelDialToGain(this.values.level)
      },
      processorOptions: { circuito: reverberationConfig.circuito }
    });
    attachProcessorErrorHandler(this.workletNode, `spring-reverb[${this.id}]`);

    this.inputGain.connect(this.workletNode);

    this.outputs.push({
      id: 'audio',
      kind: this.sourceKind,
      index: this.index - 1,
      node: this.workletNode,
      label: this.name
    });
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
      safeDisconnectAll(this.inputGain, this.workletNode);
    } catch (error) {
      log.warn(`[${this.id}] stop error`, error);
    }

    this.inputGain = null;
    this.workletNode = null;
    this.outputs.length = 0;
    this.isStarted = false;
  }

  setMix(value) {
    this.values.mix = clamp(value, 0, 10);
    this._mover('mixControl', this._mixDialToControl(this.values.mix), this.ramps.mix);
  }

  setLevel(value) {
    this.values.level = clamp(value, 0, 10);
    this._mover('level', this._levelDialToGain(this.values.level), this.ramps.level);
  }

  /** Lleva un mando al worklet. Al despertar van otra vez todos. */
  _mover(parametro, valor, ramp) {
    const param = this.workletNode?.parameters?.get(parametro);
    const ctx = this.getAudioCtx();
    if (!param || !ctx) return;
    // Dormido también, y de golpe: en Firefox, el aviso de despertar llega antes que los valores puestos a la vez
    if (this._isDormant) ponerDeGolpe(param, valor, ctx);
    else setParamSmooth(param, valor, ctx, { ramp });
  }

  getInputNode() {
    if (!this.inputGain) {
      this._initAudioNodes();
    }
    return this.inputGain;
  }

  getOutputNode() {
    if (!this.workletNode) {
      this._initAudioNodes();
    }
    return this.workletNode;
  }

  getMixCVParam() {
    if (!this.workletNode) {
      this._initAudioNodes();
    }
    return this.workletNode?.parameters?.get('mixControl') ?? null;
  }

  _onDormancyChange(dormant) {
    sendWorkletMessage(this.workletNode, { type: 'setDormant', dormant });
    if (dormant) return;
    sinSuavizar(() => {
      this.setMix(this.values.mix);
      this.setLevel(this.values.level);
    });
  }
}

export default SpringReverbModule;
