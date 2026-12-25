/**
 * OscilloscopeModule — el Gould OS300 del panel 2
 *
 * Cadena:
 *   inputY (columnas «Y1») ─→ CH2 ┐
 *   inputX («Y2 [X]»)      ─→ CH1 ┴→ scope-capture.worklet → trazos (onTraces)
 *
 * El módulo guarda la posición de los mandos (setControl) y se la da al worklet
 * ya en magnitudes físicas (modules/oscilloscopeModel.js). Con las columnas sin
 * pines el worklet duerme, o ni se ha creado, y lo que se ve —las líneas en
 * reposo— se sabe sin medir: lo pone este módulo.
 *
 * Es solo entrada: no sale nada de él hacia las matrices.
 */

import { Module } from '../core/engine.js';
import { createLogger } from '../utils/logger.js';
import { attachProcessorErrorHandler, estaParado, sendWorkletMessage, safeDisconnect } from '../utils/audio.js';
import { oscilloscopeConfig } from '../configs/index.js';
import {
  idleTraces, initialControls, inputLoadGain, normalizeControl, scopeSettings
} from './oscilloscopeModel.js';

const log = createLogger('OscilloscopeModule');

export class OscilloscopeModule extends Module {
  /**
   * @param {import('../core/engine.js').AudioEngine} engine
   * @param {string} id
   */
  constructor(engine, id = 'oscilloscope') {
    super(engine, id, 'Oscilloscope');
    this.controls = initialControls();
    this.inputY = null;
    this.inputX = null;
    this.captureNode = null;
    this._loadGain = { Y: inputLoadGain([]), X: inputLoadGain([]) };
    this._starting = null;
    /**
     * Trazos que dibujar: { vertices, strokes } (formato en el worklet).
     * `still` = son las líneas en reposo, que se quedan puestas.
     * @type {((traces: {vertices: Float32Array, strokes: Int32Array}, still: boolean) => void)|null}
     */
    this.onTraces = null;
  }

  /** Crea los nodos. Se puede llamar varias veces: solo arranca una. */
  start() {
    this._starting ??= this._start();
    return this._starting;
  }

  async _start() {
    const ctx = this.getAudioCtx();
    if (!ctx) {
      this._starting = null;
      return;
    }
    // Antes que el worklet: si un patch conecta pines mientras carga, que
    // tengan dónde ir
    const inputY = ctx.createGain();
    const inputX = ctx.createGain();
    inputY.gain.value = this._loadGain.Y;
    inputX.gain.value = this._loadGain.X;
    this.inputY = inputY;
    this.inputX = inputX;
    // Con el DSP parado no llegan trazos: líneas en reposo, no pantalla negra
    ctx.addEventListener?.('statechange', () => {
      if (this.inputY === inputY && this._idle) this.showIdle();
    });
    try {
      await ctx.audioWorklet.addModule('./assets/js/worklets/scopeCapture.worklet.js');
      if (this.inputY === inputY) this._createCaptureNode(ctx); // si no, lo han parado entretanto
    } catch (error) {
      log.error('No se pudo cargar el worklet del osciloscopio:', error);
    }
  }

  _createCaptureNode(ctx) {
    const { audio, timebase, trigger } = oscilloscopeConfig;
    this.captureNode = new AudioWorkletNode(ctx, 'scope-capture', {
      numberOfInputs: 2,
      numberOfOutputs: 1,     // no da nada: sin ninguna no habría de dónde apartarlo cuando duerme
      outputChannelCount: [1],
      processorOptions: {
        acCouplingHz: audio.acCouplingHz,
        framesPerSecond: audio.framesPerSecond,
        sweepCm: timebase.sweepCm,
        hysteresisCm: trigger.hysteresisCm,
        triggerAcHz: trigger.acCouplingHz,
        brightLineSeconds: trigger.brightLineSeconds,
        tvSliceCm: trigger.tvSliceCm,
        tvPeakSeconds: trigger.tvPeakSeconds,
        tvFieldSeconds: trigger.tvFieldSeconds,
        settings: scopeSettings(this.controls)
      }
    });
    attachProcessorErrorHandler(this.captureNode, 'scope-capture');
    const { inputs } = oscilloscopeConfig;
    this.inputY.connect(this.captureNode, 0, inputs.Y - 1);
    this.inputX.connect(this.captureNode, 0, inputs.X - 1);
    this.captureNode.port.onmessage = ({ data }) => {
      // Dormido, lo que venía de camino es la señal de antes de desconectar:
      // pisaría las líneas en reposo y ya no llegaría otro que lo quitara
      if (data?.type === 'traces' && !this._idle) this.onTraces?.(data, false);
    };
    this._mantenerVivo(this.captureNode);
    if (this._isDormant) sendWorkletMessage(this.captureNode, { type: 'setDormant', dormant: true });
  }

  /** Sin worklet trabajando: no llega señal. */
  get _idle() {
    return !this.captureNode || this._isDormant || estaParado(this.getAudioCtx());
  }

  /** Aparato encendido (INTENSITY lleva el interruptor). */
  get power() {
    return this.controls.intensity > 0;
  }

  /**
   * @param {string} key - mando (configs/modules/oscilloscope.config.js)
   * @param {number} value - posición; en centímetros o pasos según el mando
   */
  setControl(key, value) {
    const next = normalizeControl(key, value);
    if (next === null || next === this.controls[key]) return;
    this.controls[key] = next;
    sendWorkletMessage(this.captureNode, { type: 'settings', settings: scopeSettings(this.controls) });
    if (this._idle) this.showIdle();
  }

  /** Dibuja las líneas en reposo. */
  showIdle() {
    this.onTraces?.(idleTraces(this.controls), true);
  }

  /**
   * Carga de los pines de una entrada (ver inputLoadGain).
   * @param {'X'|'Y'} channel - columnas «Y2 [X]» o «Y1»
   * @param {number[]} conductances
   */
  setInputLoad(channel, conductances) {
    this._loadGain[channel] = inputLoadGain(conductances);
    const node = channel === 'X' ? this.inputX : this.inputY;
    if (node) node.gain.value = this._loadGain[channel];
  }

  serialize() {
    return { ...this.controls };
  }

  deserialize(data) {
    for (const key of Object.keys(this.controls)) {
      if (data?.[key] !== undefined) this.setControl(key, data[key]);
    }
  }

  stop() {
    if (this.captureNode) {
      sendWorkletMessage(this.captureNode, { type: 'stop' });
      this.captureNode.port.onmessage = null;
      this.captureNode = null;
    }
    safeDisconnect(this.inputY);
    safeDisconnect(this.inputX);
    this.inputY = null;
    this.inputX = null;
    this._starting = null;
    this.showIdle();
  }

  _onDormancyChange(dormant) {
    sendWorkletMessage(this.captureNode, { type: 'setDormant', dormant });
    if (dormant) this.showIdle();
  }
}

export default OscilloscopeModule;
