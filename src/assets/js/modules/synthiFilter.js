import { Module, setParamSmooth } from '../core/engine.js';
import { attachProcessorErrorHandler, sendWorkletMessage, safeDisconnectAll } from '../utils/audio.js';
import { Mirilla } from '../utils/mirilla.js';
import { createLogger } from '../utils/logger.js';
import { clamp } from '../utils/math.js';
import { dialToLogGain } from '../utils/audioConversions.js';
import { DIGITAL_TO_VOLTAGE } from '../utils/voltageConstants.js';
import { opcionesDelWorklet, voltiosDeFrecuencia } from '../utils/filtroD100.js';
import { filterConfig } from '../configs/index.js';
import { suavizadoSegunLlegan } from '../configs/suavizado.js';
import { ponerDeGolpe, sinSuavizar } from '../utils/deGolpe.js';

const log = createLogger('SynthiFilterModule');

/**
 * Un filtro del panel 1. El circuito entero (chip, mando de nivel y salida) está en
 * worklets/synthiFilter.worklet.js; aquí, los mandos y los enchufes.
 */
export class SynthiFilterModule extends Module {
  constructor(engine, id, options = {}) {
    const mode = options.mode === 'highpass' ? 'highpass' : 'lowpass';
    const index = options.index ?? 1;
    super(engine, id, mode === 'lowpass' ? `Filter LP ${index}` : `Filter HP ${index}`);

    this.mode = mode;
    this.index = index;
    this.sourceKind = options.sourceKind || (mode === 'lowpass' ? 'filterLP' : 'filterHP');
    this.banco = mode === 'lowpass' ? filterConfig.lowPass : filterConfig.highPass;
    this.ramps = filterConfig.ramps;
    this._suavizadoDelCorte = suavizadoSegunLlegan();

    this.values = {
      frequency: options.initialValues?.frequency ?? 5,
      response: options.initialValues?.response ?? 0,
      level: options.initialValues?.level ?? 0
    };

    this.workletNode = null;
    this.isStarted = false;
    /** Por dónde anda de verdad el corte, con los cables (voltios) */
    this.mirilla = new Mirilla();
  }

  /** Lo que suma el mando de frecuencia a lo que llega de la matriz (unidades digitales). */
  _frequencyDialToControl(dialValue) {
    return voltiosDeFrecuencia(clamp(dialValue, 0, 10)) / DIGITAL_TO_VOLTAGE;
  }

  _levelDialToGain(dialValue) {
    return dialToLogGain(dialValue, filterConfig.levelLogBase);
  }

  _initAudioNodes() {
    const ctx = this.getAudioCtx();
    if (!ctx || this.workletNode) {
      return;
    }

    this.workletNode = new AudioWorkletNode(ctx, 'synthi-filter', {
      numberOfInputs: 1,
      numberOfOutputs: 1,
      outputChannelCount: [1],
      parameterData: {
        cutoffControl: this._frequencyDialToControl(this.values.frequency),
        response: this.values.response,
        level: this._levelDialToGain(this.values.level)
      },
      processorOptions: opcionesDelWorklet(this.banco)
    });
    attachProcessorErrorHandler(this.workletNode, `synthi-filter[${this.id}]`);
    this.mirilla.enchufar(ctx, this.workletNode);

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
      this.mirilla.desenchufar();
      sendWorkletMessage(this.workletNode, { type: 'stop' });
      safeDisconnectAll(this.workletNode);
    } catch (error) {
      log.warn(`[${this.id}] stop error`, error);
    }

    this.workletNode = null;
    this.outputs.length = 0;
    this.isStarted = false;
  }

  setFrequency(value) {
    this.values.frequency = clamp(value, 0, 10);
    this._mover('cutoffControl', this._frequencyDialToControl(this.values.frequency), this._suavizadoDelCorte());
  }

  setResponse(value) {
    this.values.response = clamp(value, 0, 10);
    this._mover('response', this.values.response, this.ramps.response);
  }

  setLevel(value) {
    this.values.level = clamp(value, 0, 10);
    this._mover('level', this._levelDialToGain(this.values.level), this.ramps.level);
  }

  /** Lleva un mando al worklet. Dormido también, para que al poner el pin no quede nada por llegar. */
  _mover(parametro, valor, ramp) {
    const param = this.workletNode?.parameters?.get(parametro);
    const ctx = this.getAudioCtx();
    if (!param || !ctx) return;
    // Dormido también, y de golpe: en Firefox, el aviso de despertar llega antes que los valores puestos a la vez
    if (this._isDormant) ponerDeGolpe(param, valor, ctx);
    else setParamSmooth(param, valor, ctx, { ramp, tension: parametro === 'cutoffControl' });
  }

  /** El propio worklet: los pines se suman en su entrada, sin nada en medio. */
  getInputNode() {
    return this.getOutputNode();
  }

  getOutputNode() {
    if (!this.workletNode) {
      this._initAudioNodes();
    }
    return this.workletNode;
  }

  getCutoffCVParam() {
    if (!this.workletNode) {
      this._initAudioNodes();
    }
    return this.workletNode?.parameters?.get('cutoffControl') ?? null;
  }

  _onDormancyChange(dormant) {
    sendWorkletMessage(this.workletNode, { type: 'setDormant', dormant });
    if (dormant) return;
    sinSuavizar(() => {
      this.setFrequency(this.values.frequency);
      this.setResponse(this.values.response);
      this.setLevel(this.values.level);
    });
  }
}

export default SynthiFilterModule;
