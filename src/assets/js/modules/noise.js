/**
 * Un generador de ruido del Synthi 100 (D100-01 C1). El circuito entero, con sus dos mandos, está en
 * worklets/noiseGenerator.worklet.js; aquí, los mandos y el enchufe con la matriz.
 */

import { Module, setParamSmooth } from '../core/engine.js';
import { createLogger } from '../utils/logger.js';
import { attachProcessorErrorHandler, sendWorkletMessage, safeDisconnectAll } from '../utils/audio.js';
import { dialToLogGain } from '../utils/audioConversions.js';
import { clamp } from '../utils/math.js';
import { noiseConfig } from '../configs/index.js';
import { ponerDeGolpe, sinSuavizar } from '../utils/deGolpe.js';

const log = createLogger('NoiseModule');

export class NoiseModule extends Module {
  constructor(engine, id, { initialColour = 5, initialLevel = 0 } = {}) {
    super(engine, id, 'Noise Gen');
    this.values = { colour: initialColour, level: initialLevel };
    this.workletNode = null;
    this.isStarted = false;
  }

  /** Giro de Colour, de −1 (paso bajo) a +1 (paso alto). */
  _colourDialToPosition(dial) {
    return dial / 5 - 1;
  }

  /** Fracción del cursor de Level, 10K LOG. */
  _levelDialToGain(dial) {
    return dialToLogGain(dial, noiseConfig.levelLogBase);
  }

  _initAudioNodes() {
    const ctx = this.getAudioCtx();
    if (!ctx || this.workletNode) return;

    try {
      this.workletNode = new AudioWorkletNode(ctx, 'noise-generator', {
        numberOfInputs: 0,
        numberOfOutputs: 1,
        outputChannelCount: [1],
        parameterData: {
          colour: this._colourDialToPosition(this.values.colour),
          level: this._levelDialToGain(this.values.level)
        },
        processorOptions: { circuito: noiseConfig.circuito }
      });
      attachProcessorErrorHandler(this.workletNode, 'noise-generator');

      this.outputs.push({ id: 'audioOut', kind: 'audio', node: this.workletNode, label: 'Noise OUT' });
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
    this.outputs.length = 0;
    this.isStarted = false;
  }

  /** @param {number} value - 0 (oscuro) a 10 (silbante) */
  setColour(value) {
    this.values.colour = clamp(value, 0, 10);
    this._mover('colour', this._colourDialToPosition(this.values.colour));
  }

  /** @param {number} value - 0 a 10 */
  setLevel(value) {
    this.values.level = clamp(value, 0, 10);
    this._mover('level', this._levelDialToGain(this.values.level));
  }

  /** Lleva un mando al worklet. Al despertar van otra vez todos. */
  _mover(parametro, valor) {
    const param = this.workletNode?.parameters?.get(parametro);
    const ctx = this.getAudioCtx();
    if (!param || !ctx) return;
    // Dormido también, y de golpe: en Firefox, el aviso de despertar llega antes que los valores puestos a la vez
    if (this._isDormant) ponerDeGolpe(param, valor, ctx);
    else setParamSmooth(param, valor, ctx, { ramp: noiseConfig.ramps[parametro] });
  }

  getColour() {
    return this.values.colour;
  }

  getLevel() {
    return this.values.level;
  }

  getOutputNode() {
    if (!this.workletNode) this._initAudioNodes();
    return this.workletNode;
  }

  _onDormancyChange(dormant) {
    sendWorkletMessage(this.workletNode, { type: 'setDormant', dormant });
    if (dormant) return;
    sinSuavizar(() => {
      this.setColour(this.values.colour);
      this.setLevel(this.values.level);
    });
  }
}
