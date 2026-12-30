/**
 * El generador de tensión aleatoria del Synthi 100 (D100-21 C1). El circuito entero, con sus cinco
 * mandos, está en worklets/randomCV.worklet.js; aquí, los mandos y las tres salidas a la matriz.
 */

import { Module, setParamSmooth } from '../core/engine.js';
import { createLogger } from '../utils/logger.js';
import { attachProcessorErrorHandler, sendWorkletMessage, safeDisconnectAll } from '../utils/audio.js';
import { randomVoltageConfig } from '../configs/index.js';
import { dialToLogGain } from '../utils/audioConversions.js';
import { clamp } from '../utils/math.js';
import { sinSuavizar } from '../utils/deGolpe.js';

const log = createLogger('RandomCVModule');

/** Las salidas del worklet, por orden */
const SALIDAS = [
  { id: 'voltage1', label: 'Random CV V1' },
  { id: 'voltage2', label: 'Random CV V2' },
  { id: 'key', label: 'Random CV Key' }
];

const log10K = (dial) => dialToLogGain(dial, randomVoltageConfig.levelLogBase);

/** De la posición del mando a lo que recibe el worklet */
const MANDOS = {
  mean: { min: -5, max: 5, valor: (dial) => dial * 2.4 },          // ±12 V en el cursor
  variance: { min: -5, max: 5, valor: (dial) => (dial + 5) / 10 },
  voltage1: { min: 0, max: 10, valor: log10K },
  voltage2: { min: 0, max: 10, valor: log10K },
  key: { min: -5, max: 5, valor: (dial) => dial / 5 }
};

export class RandomCVModule extends Module {
  constructor(engine, id) {
    super(engine, id, 'Random CV');
    this.values = { mean: 0, variance: 0, voltage1: 0, voltage2: 0, key: 0 };
    this.workletNode = null;
    this.salidas = {};
    this.isStarted = false;
  }

  _initAudioNodes() {
    const ctx = this.getAudioCtx();
    if (!ctx || this.workletNode) return;

    try {
      this.workletNode = new AudioWorkletNode(ctx, 'random-cv', {
        numberOfInputs: 0,
        numberOfOutputs: SALIDAS.length,
        outputChannelCount: SALIDAS.map(() => 1),
        parameterData: Object.fromEntries(
          Object.entries(MANDOS).map(([mando, { valor }]) => [mando, valor(this.values[mando])])
        ),
        processorOptions: { circuito: randomVoltageConfig.circuito }
      });
      attachProcessorErrorHandler(this.workletNode, 'random-cv');

      // La matriz conecta nodos enteros: cada salida, con el suyo
      SALIDAS.forEach(({ id, label }, i) => {
        const node = ctx.createGain();
        this.workletNode.connect(node, i);
        this.salidas[id] = node;
        this.outputs.push({ id, kind: 'randomCV', node, label });
      });
    } catch (error) {
      log.error(`[${this.id}] Error inicializando nodos:`, error);
    }
  }

  /** @param {number} dial - −5 (un disparo cada 5 s) a +5 */
  setMean(dial) { this._poner('mean', dial); }

  /** @param {number} dial - −5 (regular) a +5 */
  setVariance(dial) { this._poner('variance', dial); }

  /** @param {number} dial - 0 a 10 */
  setVoltage1Level(dial) { this._poner('voltage1', dial); }

  /** @param {number} dial - 0 a 10 */
  setVoltage2Level(dial) { this._poner('voltage2', dial); }

  /** @param {number} dial - −5 a +5: amplitud y polaridad del pulso */
  setKeyLevel(dial) { this._poner('key', dial); }

  _poner(mando, dial) {
    const { min, max, valor } = MANDOS[mando];
    this.values[mando] = clamp(dial, min, max);
    if (this._isDormant) return;         // al despertar van todos
    const param = this.workletNode?.parameters?.get(mando);
    const ctx = this.getAudioCtx();
    if (param && ctx) setParamSmooth(param, valor(this.values[mando]), ctx, { ramp: randomVoltageConfig.ramps[mando], tension: true });
  }

  getMean() { return this.values.mean; }
  getVariance() { return this.values.variance; }

  /** @param {string} outputId - 'voltage1', 'voltage2' o 'key' */
  getOutputNode(outputId) {
    if (!this.workletNode) this._initAudioNodes();
    return this.salidas[outputId] ?? null;
  }

  start() {
    if (this.isStarted) return;
    this._initAudioNodes();
    this.isStarted = !!this.workletNode;
  }

  stop() {
    if (!this.isStarted) return;
    sendWorkletMessage(this.workletNode, { type: 'stop' });
    safeDisconnectAll(this.workletNode, ...Object.values(this.salidas));
    this.workletNode = null;
    this.salidas = {};
    this.outputs.length = 0;
    this.isStarted = false;
  }

  _onDormancyChange(dormant) {
    sendWorkletMessage(this.workletNode, { type: 'setDormant', dormant });
    if (dormant) return;
    sinSuavizar(() => { for (const mando of Object.keys(MANDOS)) this._poner(mando, this.values[mando]); });
  }
}
