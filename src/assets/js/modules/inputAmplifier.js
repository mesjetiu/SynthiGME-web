/**
 * Los ocho amplificadores de entrada del Synthi 100 (panel 2, filas 1 a 8 de la matriz; planos D100-12 C1 y
 * W1/1). Por canal:
 *
 *   entrada física → LEVEL, 10K LOG, y el ×3,55 de detrás → su tope, ±10,5 V → matriz
 *
 * Con nodos nativos: la placa va en continua y sus polos caen por encima de 100 kHz.
 * Los números, en configs/modules/inputAmplifier.config.js.
 */

import { Module, setParamSmooth } from '../core/engine.js';
import { dialToLogGain } from '../utils/audioConversions.js';
import { clamp } from '../utils/math.js';
import { crearTope, gananciaDePlaca } from '../utils/topeD100.js';
import { sinSuavizar } from '../utils/deGolpe.js';
import { inputAmplifierConfig } from '../configs/index.js';

const { audio, count, knobs, placa } = inputAmplifierConfig;

export class InputAmplifierModule extends Module {
  constructor(engine, id) {
    super(engine, id, 'Input Amp');
    /** Posición del LEVEL de cada canal, 0 a 10 */
    this.levels = new Array(count).fill(knobs.level.initial);
    /** GainNode[8]: el LEVEL, donde se conecta la entrada física */
    this.gainNodes = [];
    /** WaveShaperNode[8]: la salida de la placa, a la matriz */
    this.topes = [];
    this.isStarted = false;
  }

  /** Lo que gana el LEVEL con su ×3,55, contado en topes: a su salida, ±1 es lo más que da la placa. */
  levelToGain(dial) {
    return dialToLogGain(dial, audio.levelLogBase) * gananciaDePlaca(placa);
  }

  _initAudioNodes() {
    const ctx = this.getAudioCtx();
    if (!ctx || this.gainNodes.length > 0) return;

    this.levels.forEach((level, i) => {
      const gain = ctx.createGain();
      gain.gain.value = this._isDormant ? 0 : this.levelToGain(level);
      const tope = crearTope(ctx, placa.sale);
      gain.connect(tope);
      this.gainNodes.push(gain);
      this.topes.push(tope);
      this.outputs.push({ id: `channel-${i + 1}`, kind: 'audio', node: tope, label: `Channel ${i + 1}` });
    });
  }

  async start() {
    this._initAudioNodes();
    this.isStarted = true;
  }

  stop() {
    this.isStarted = false;
  }

  /**
   * @param {number} channel - 0 a 7
   * @param {number} level - LEVEL, 0 a 10
   */
  setLevel(channel, level) {
    if (channel < 0 || channel >= count) return;
    this.levels[channel] = clamp(level, 0, 10);
    if (!this._isDormant) this._mover(channel, this.levelToGain(this.levels[channel]), audio.levelSmoothingTime);
  }

  getLevel(channel) {
    return this.levels[channel] ?? 0;
  }

  /** Donde se conecta la entrada física de un canal. */
  getInputNode(channel) {
    return this.gainNodes[channel] ?? null;
  }

  /** Lo que un canal da a la matriz. */
  getOutputNode(channel) {
    return this.topes[channel] ?? null;
  }

  _mover(channel, gain, ramp) {
    const nodo = this.gainNodes[channel];
    if (nodo) setParamSmooth(nodo.gain, gain, this.getAudioCtx(), { ramp });
  }

  _onDormancyChange(dormant) {
    // Los dos de golpe: sin pines, el navegador no mueve la rampa hasta que vuelven, y se colaría el valor de antes
    sinSuavizar(() => this.levels.forEach((level, i) => (dormant ? this._mover(i, 0) : this.setLevel(i, level))));
  }
}
