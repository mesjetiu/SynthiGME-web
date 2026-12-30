/**
 * Un modulador de anillo del Synthi 100 (D100-05 C1). El circuito entero, con su mando, está en
 * worklets/ringModulator.worklet.js; aquí, las dos entradas, el mando y el enchufe con la matriz.
 */

import { Module, setParamSmooth } from '../core/engine.js';
import { attachProcessorErrorHandler, sendWorkletMessage, safeDisconnectAll } from '../utils/audio.js';
import { createLogger } from '../utils/logger.js';
import { ringModulatorConfig } from '../configs/index.js';
import { clamp } from '../utils/math.js';
import { dialToLogGain } from '../utils/audioConversions.js';
import { SUAVIZADO_MANDO_S } from '../configs/suavizado.js';
import { ponerDeGolpe, sinSuavizar } from '../utils/deGolpe.js';

const log = createLogger('RingModulatorModule');

export class RingModulatorModule extends Module {
  constructor(engine, id, options = {}) {
    const index = options.index ?? 1;
    super(engine, id, `Ring Mod ${index}`);

    this.index = index;
    this.sourceKind = options.sourceKind || 'ringModulator';
    this.ramps = {
      level: options.ramps?.level ?? SUAVIZADO_MANDO_S
    };

    this.values = {
      level: options.initialValues?.level ?? 0
    };

    this.inputGainA = null;
    this.inputGainB = null;
    this.workletNode = null;
    this.isStarted = false;
  }

  /** Fracción del cursor de Level, 10K LOG. */
  _levelDialToGain(dialValue) {
    return dialToLogGain(dialValue, ringModulatorConfig.levelLogBase);
  }

  _initAudioNodes() {
    const ctx = this.getAudioCtx();
    if (!ctx || this.workletNode) {
      return;
    }

    // Nodos de ganancia de entrada (unity gain, para proporcionar destinos de conexión)
    this.inputGainA = ctx.createGain();
    this.inputGainA.gain.value = 1;

    this.inputGainB = ctx.createGain();
    this.inputGainB.gain.value = 1;

    // AudioWorkletNode con 2 entradas (A y B)
    this.workletNode = new AudioWorkletNode(ctx, 'ring-modulator', {
      numberOfInputs: 2,
      numberOfOutputs: 1,
      outputChannelCount: [1],
      parameterData: { level: this._levelDialToGain(this.values.level) },
      processorOptions: { circuito: ringModulatorConfig.circuito }
    });
    attachProcessorErrorHandler(this.workletNode, `ring-modulator[${this.id}]`);

    this.inputGainA.connect(this.workletNode, 0, 0);
    this.inputGainB.connect(this.workletNode, 0, 1);

    // Registrar salida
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
      safeDisconnectAll(this.inputGainA, this.inputGainB, this.workletNode);
    } catch (error) {
      log.warn(`[${this.id}] stop error`, error);
    }

    this.inputGainA = null;
    this.inputGainB = null;
    this.workletNode = null;
    this.outputs.length = 0;
    this.isStarted = false;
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

  /**
   * Obtiene el nodo de entrada para conectar señales de audio.
   * @param {string} inputId - 'A' o 'B' (entrada del multiplicador)
   * @returns {GainNode|null}
   */
  getInputNode(inputId) {
    if (!this.inputGainA) {
      this._initAudioNodes();
    }
    if (inputId === 'A') return this.inputGainA;
    if (inputId === 'B') return this.inputGainB;
    return null;
  }

  getOutputNode() {
    if (!this.workletNode) {
      this._initAudioNodes();
    }
    return this.workletNode;
  }

  _onDormancyChange(dormant) {
    sendWorkletMessage(this.workletNode, { type: 'setDormant', dormant });
    if (!dormant) sinSuavizar(() => this.setLevel(this.values.level));
  }
}

export default RingModulatorModule;
