/**
 * FrequencyMeterModule — el frecuencímetro del panel 2 («FREQUENCY - COUNTER -
 * TIMER»; manual técnico 1982, sección 17; worklet frequencyMeter.worklet.js)
 *
 * Cadena:
 *   inputGain (columna 56 del panel 5) → frequency-meter.worklet → silencio
 *
 * El worklet mide y manda la cuenta; aquí se guarda la última lectura y se
 * avisa a quien la pinta (onReading). Con la columna 56 sin pines el worklet
 * duerme, o ni se ha creado, y lo que haría el aparato sin señal se sabe sin
 * medir: lo pone este módulo.
 *
 * Es solo entrada: no sale nada de él hacia las matrices.
 *
 * @version 1.0.0
 */

import { Module } from '../core/engine.js';
import { attachProcessorErrorHandler, sendWorkletMessage, safeDisconnectAll } from '../utils/audio.js';
import { createLogger } from '../utils/logger.js';
import { frequencyMeterConfig } from '../configs/index.js';
import { clamp } from '../utils/math.js';

const log = createLogger('FrequencyMeterModule');

const toStep = (value, spec, fallback) => {
  const n = Math.round(Number(value));
  return Number.isFinite(n) ? clamp(n, spec.min, spec.max) : fallback;
};

export class FrequencyMeterModule extends Module {
  /**
   * @param {Object} engine - AudioEngine
   * @param {string} [id]
   * @param {Object} [options]
   * @param {Object} [options.audio] - sobrescribe frequencyMeterConfig.audio
   */
  constructor(engine, id = 'frequency-meter', options = {}) {
    super(engine, id, 'Frequency Meter');
    this.audioConfig = { ...frequencyMeterConfig.audio, ...(options.audio || {}) };
    this.values = {
      function: frequencyMeterConfig.knobs.function.initial,
      range: frequencyMeterConfig.knobs.range.initial
    };
    /** Última medida. Al encender, el contador está a cero. */
    this.reading = { count: 0, overflow: false };
    /** @type {((reading: {count: number, overflow: boolean}, decimalPoint: number) => void)|null} */
    this.onReading = null;
    this.inputGain = null;
    this.workletNode = null;
    this._keepaliveGain = null;
    this._idleTimer = null;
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
    // El selector, desde el primer bloque: por el puerto llegaría tarde
    processorOptions.initialFunction = this.values.function;
    processorOptions.initialRange = this.values.range;
    try {
      this.workletNode = new AudioWorkletNode(ctx, 'frequency-meter', {
        numberOfInputs: 1,
        numberOfOutputs: 1,
        outputChannelCount: [1],
        processorOptions
      });
      attachProcessorErrorHandler(this.workletNode, `frequency-meter[${this.id}]`);
      this.workletNode.port.onmessage = (event) => {
        const data = event.data || {};
        if (data.type === 'reading') {
          // Lo que estuviera en camino al dormirse ya no cuenta
          if (!this._isDormant) this._setReading(data.count, data.overflow);
        } else if (data.type === 'process-error') {
          log.error(`[${this.id}] process-error:`, data.message);
        }
      };

      this.inputGain = ctx.createGain();
      this.inputGain.gain.value = 1;
      this.inputGain.connect(this.workletNode);

      // Keepalive: no tiene salida a ninguna parte; así process() no se para
      this._keepaliveGain = ctx.createGain();
      this._keepaliveGain.gain.value = 0;
      this.workletNode.connect(this._keepaliveGain);
      this._keepaliveGain.connect(ctx.destination);

      this.inputs.push({ id: 'audio', kind: 'frequencyMeterInput', node: this.inputGain, label: `${this.name} In` });
    } catch (error) {
      log.error(`[${this.id}] Error inicializando nodos:`, error);
    }
  }

  start() {
    if (this.isStarted) return;
    this._initAudioNodes();
    this.isStarted = !!this.workletNode;
    if (!this.isStarted) return;
    clearTimeout(this._idleTimer);
    if (this._isDormant) sendWorkletMessage(this.workletNode, { type: 'setDormant', dormant: true });
  }

  stop() {
    clearTimeout(this._idleTimer);
    if (!this.isStarted) return;
    try {
      sendWorkletMessage(this.workletNode, { type: 'stop' });
      safeDisconnectAll(this.inputGain, this.workletNode, this._keepaliveGain);
    } catch (error) {
      log.warn(`[${this.id}] stop error`, error);
    }
    this.inputGain = null;
    this.workletNode = null;
    this._keepaliveGain = null;
    this.inputs.length = 0;
    this.isStarted = false;
  }

  /** Posición de FUNCTION (configs/modules/frequencyMeter.config.js). */
  get functionSpec() {
    return frequencyMeterConfig.functions[this.values.function];
  }

  /** Cifra que lleva el punto (1 = la de la derecha): va directa de los mandos. */
  get decimalPoint() {
    return this.functionSpec.decimalPoint[this.values.range];
  }

  /** @param {number} value - FUNCTION, 0 a 5 */
  setFunction(value) {
    const fn = toStep(value, frequencyMeterConfig.knobs.function, this.values.function);
    if (fn === this.values.function) return;
    this.values.function = fn;
    sendWorkletMessage(this.workletNode, { type: 'setFunction', value: fn });
    if (this._idle && this.functionSpec.id === 'units') {
      this.reading = { count: 0, overflow: false };
    }
    this._afterSelector();
  }

  /** @param {number} value - RANGE, 0 a 3 */
  setRange(value) {
    const range = toStep(value, frequencyMeterConfig.knobs.range, this.values.range);
    if (range === this.values.range) return;
    this.values.range = range;
    sendWorkletMessage(this.workletNode, { type: 'setRange', value: range });
    this._afterSelector();
  }

  /** El punto se mueve en el acto, con las cifras de la última medida. */
  _afterSelector() {
    this._notify();
    this._scheduleIdleReading();
  }

  /** Sin worklet trabajando: no llega señal. */
  get _idle() {
    return !this.isStarted || this._isDormant;
  }

  /**
   * Lo que el aparato leería sin nada en la entrada, al acabar la primera
   * puerta: FREQUENCY, cero; OSC FREQUENCY, sus 10 MHz (no necesita entrada).
   * En las demás la medida no acaba nunca y se queda la última lectura.
   */
  _scheduleIdleReading() {
    clearTimeout(this._idleTimer);
    if (!this._idle) return;
    const { gateSeconds } = frequencyMeterConfig.ranges[this.values.range];
    let count;
    if (this.functionSpec.id === 'frequency') {
      count = 0;
    } else if (this.functionSpec.id === 'oscillator') {
      count = Math.round(this.audioConfig.clockHz * gateSeconds);
    } else {
      return;
    }
    const overflow = count >= this.audioConfig.maxCount;
    count %= this.audioConfig.maxCount;
    if (count === this.reading.count && overflow === this.reading.overflow) return;
    this._idleTimer = setTimeout(() => this._setReading(count, overflow), gateSeconds * 1000);
    this._idleTimer?.unref?.(); // en Node, que no retenga el proceso
  }

  _setReading(count, overflow) {
    this.reading = { count, overflow: !!overflow };
    this._notify();
  }

  _notify() {
    this.onReading?.(this.reading, this.decimalPoint);
  }

  getInputNode() {
    if (!this.inputGain) this._initAudioNodes();
    return this.inputGain;
  }

  serialize() {
    return { ...this.values };
  }

  deserialize(data) {
    if (!data) return;
    if (data.function !== undefined) this.setFunction(data.function);
    if (data.range !== undefined) this.setRange(data.range);
  }

  _onDormancyChange(dormant) {
    sendWorkletMessage(this.workletNode, { type: 'setDormant', dormant });
    if (dormant) {
      this._scheduleIdleReading();
    } else if (this.isStarted) {
      clearTimeout(this._idleTimer);
    }
  }
}

export default FrequencyMeterModule;
