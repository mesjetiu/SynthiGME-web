/**
 * InvertorBufferModule — el Invertor/Buffer del panel 4
 * (planos D100-15 W1/2 y C1/2; module_research/invertor_buffer/NOTAS.md)
 *
 *   entrada (columna 65 del panel 6) ─┐
 *   OFFSET, ±12 V ────────────────────┴→ IC3, que los suma → tope → GAIN, de −1 a +1 → salida (fila 122)
 *
 * No hace falta worklet: son operacionales en continua, sin ningún filtro.
 */

import { Module, setParamSmooth } from '../core/engine.js';
import { crearTope } from '../utils/topeD100.js';
import { safeDisconnectAll } from '../utils/audio.js';
import { createLogger } from '../utils/logger.js';
import { invertorBufferConfig } from '../configs/index.js';
import { clamp } from '../utils/math.js';
import { sinSuavizar } from '../utils/deGolpe.js';

const log = createLogger('InvertorBufferModule');
const { circuito, knobs, ramps } = invertorBufferConfig;

const VOLTIOS = 4; // de 1,0 digital

/**
 * Cuánto y con qué signo sale lo que entra. IC4 da V·(2x − 1), con x el cursor, y le llega de IC3 ya del revés.
 * @param {number} dial - Gain, −5 a 5
 */
export function invertorGain(dial) {
  const { r9, mando, r10 } = circuito;
  const g = knobs.gain.sentido * clamp(dial, knobs.gain.min, knobs.gain.max) / knobs.gain.max;
  const x = (1 - g) / 2;
  return g / (1 + r9 / mando + r9 * (1 - x) / r10);
}

/** @param {number} dial - Offset, −5 a 5 @returns {number} Los voltios que suma a la entrada */
export const invertorOffset = (dial) => circuito.offset * clamp(dial, knobs.offset.min, knobs.offset.max) / knobs.offset.max;

export class InvertorBufferModule extends Module {
  /**
   * @param {Object} engine - AudioEngine
   * @param {string} [id]
   */
  constructor(engine, id = 'invertor-buffer') {
    super(engine, id, 'Invertor/Buffer');
    this.values = { gain: knobs.gain.initial, offset: knobs.offset.initial };
    this.inputGain = null;
    this.offsetSource = null;
    this.tope = null;
    this.levelGain = null;
    this.isStarted = false;
  }

  _initAudioNodes() {
    const ctx = this.getAudioCtx();
    if (!ctx || this.levelGain) return;
    // De la entrada al tope se cuenta en topes: ±1 es lo más que da IC3
    this.inputGain = ctx.createGain();
    this.inputGain.gain.value = VOLTIOS / circuito.tope;
    this.offsetSource = ctx.createConstantSource();
    this.offsetSource.offset.value = invertorOffset(this.values.offset) / circuito.tope;
    this.tope = crearTope(ctx, circuito.tope / VOLTIOS);
    this.levelGain = ctx.createGain();
    this.levelGain.gain.value = this._isDormant ? 0 : invertorGain(this.values.gain);
    this.inputGain.connect(this.tope);
    this.offsetSource.connect(this.tope);
    this.tope.connect(this.levelGain);
    this.offsetSource.start();
    this.inputs.push({ id: 'voltage', kind: 'invertorBufferInput', node: this.inputGain, label: `${this.name} In` });
    this.outputs.push({ id: 'voltage', kind: 'invertorBuffer', node: this.levelGain, label: `${this.name} Out` });
  }

  start() {
    if (this.isStarted) return;
    this._initAudioNodes();
    this.isStarted = !!this.levelGain;
  }

  stop() {
    if (!this.isStarted) return;
    try {
      this.offsetSource.stop();
    } catch (error) {
      log.warn('stop error', error);
    }
    safeDisconnectAll(this.inputGain, this.offsetSource, this.tope, this.levelGain);
    this.inputGain = null;
    this.offsetSource = null;
    this.tope = null;
    this.levelGain = null;
    this.inputs.length = 0;
    this.outputs.length = 0;
    this.isStarted = false;
  }

  /** @param {number} value - Gain: −5, del revés; 0, nada; 5, igual */
  setGain(value) {
    if (!this._guardar('gain', value) || this._isDormant) return;
    this._mover(this.levelGain?.gain, invertorGain(this.values.gain));
  }

  /** @param {number} value - Offset: de −5 a 5, de −12 a +12 V */
  setOffset(value) {
    if (!this._guardar('offset', value) || this._isDormant) return;
    this._mover(this.offsetSource?.offset, invertorOffset(this.values.offset) / circuito.tope);
  }

  _guardar(key, value) {
    const v = value === null || value === '' ? NaN : Number(value);
    if (!Number.isFinite(v)) return false;
    this.values[key] = clamp(v, knobs[key].min, knobs[key].max);
    return true;
  }

  _mover(param, value) {
    if (param) setParamSmooth(param, value, this.getAudioCtx(), { ramp: ramps.knob, tension: param === this.offsetSource?.offset });
  }

  getInputNode() {
    if (!this.inputGain) this._initAudioNodes();
    return this.inputGain;
  }

  getOutputNode() {
    if (!this.levelGain) this._initAudioNodes();
    return this.levelGain;
  }

  serialize() {
    return { ...this.values };
  }

  deserialize(data) {
    if (data?.gain !== undefined) this.setGain(data.gain);
    if (data?.offset !== undefined) this.setOffset(data.offset);
  }

  _onDormancyChange(dormant) {
    // Los dos de golpe: sin pines, el navegador no mueve la rampa hasta que vuelven, y se colaría el valor de antes
    sinSuavizar(() => {
      if (dormant) { this._mover(this.levelGain?.gain, 0); return; }
      this.setGain(this.values.gain);
      this.setOffset(this.values.offset);
    });
  }
}

export default InvertorBufferModule;
