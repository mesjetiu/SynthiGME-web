/**
 * OctaveFilterBankModule — el banco de ocho octavas del Synthi 100 (D100-22 C1).
 *
 *   entrada (tope) → 8 × [paso banda ×−4,17 → tope → mando LOG] → suma (tope)
 *
 * Cada paso banda es de segundo orden y da la vuelta a la señal, así que las bandas
 * vecinas se suman con sus fases: con todos los mandos iguales hay un rizado entre
 * octavas, no una línea plana. Los números y sus piezas: configs/modules/octaveFilterBank.config.js
 */

import { Module, setParamSmooth } from '../core/engine.js';
import { safeDisconnectAll } from '../utils/audio.js';
import { createLogger } from '../utils/logger.js';
import { clamp } from '../utils/math.js';
import { octaveFilterBankConfig } from '../configs/index.js';
import { DIGITAL_TO_VOLTAGE } from '../utils/voltageConstants.js';
import { dialToLogGain } from '../utils/audioConversions.js';

const log = createLogger('OctaveFilterBankModule');

const { circuito, levelLogBase, ramps } = octaveFilterBankConfig;
const BAND_COUNT = circuito.centros.length;
/** El tope de los operacionales, en unidades digitales. Sin él, un banco realimentado por la matriz crece sin fin. */
const TECHO = circuito.tope / DIGITAL_TO_VOLTAGE;

/** Un operacional que topa: una recta de dos puntos. Lo que entra ha de venir dividido por TECHO. */
function crearTope(ctx) {
  const tope = ctx.createWaveShaper();
  tope.curve = new Float32Array([-TECHO, TECHO]);
  return tope;
}

export class OctaveFilterBankModule extends Module {
  constructor(engine, id, options = {}) {
    super(engine, id, 'Octave Filter Bank');

    this.sourceKind = options.sourceKind || 'octaveFilterBank';
    // Valores de dial (0-10) para cada banda
    this.values = {
      bands: new Array(BAND_COUNT).fill(options.initialBandLevel ?? 0)
    };

    this._sinNodos();
    this.isStarted = false;
  }

  _sinNodos() {
    this.inputGain = null;
    this.inputClip = null;
    this.filters = null;       // BiquadFilterNode[8]
    this.filterGains = null;   // GainNode[8], la ganancia de cada filtro
    this.filterClips = null;   // WaveShaperNode[8]
    this.bandGains = null;     // GainNode[8], los mandos
    this.sumNode = null;
    this.outputGain = null;    // WaveShaperNode, la salida
  }

  _bandDialToGain(dialValue) {
    return dialToLogGain(dialValue, levelLogBase);
  }

  _initAudioNodes() {
    const ctx = this.getAudioCtx();
    if (!ctx || this.filters) return;

    const ganancia = (valor) => {
      const nodo = ctx.createGain();
      nodo.gain.value = valor;
      return nodo;
    };

    // El amplificador de entrada y el de suma invierten los dos, y no se nota: el signo queda en los filtros
    this.inputGain = ganancia(1 / TECHO);
    this.inputClip = crearTope(ctx);
    this.inputGain.connect(this.inputClip);
    this.sumNode = ganancia(1 / TECHO);

    this.filters = [];
    this.filterGains = [];
    this.filterClips = [];
    this.bandGains = [];
    for (let i = 0; i < BAND_COUNT; i++) {
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = circuito.centros[i];
      // El biquad estrecha las bandas agudas; con esto conservan su ancho
      const w = 2 * Math.PI * circuito.centros[i] / ctx.sampleRate;
      filter.Q.value = circuito.q * Math.sin(w) / w;

      const filterGain = ganancia(-circuito.ganancia / TECHO);
      const clip = crearTope(ctx);
      const bandGain = ganancia(this._bandDialToGain(this.values.bands[i]));

      this.inputClip.connect(filter);
      filter.connect(filterGain);
      filterGain.connect(clip);
      clip.connect(bandGain);
      bandGain.connect(this.sumNode);

      this.filters.push(filter);
      this.filterGains.push(filterGain);
      this.filterClips.push(clip);
      this.bandGains.push(bandGain);
    }

    this.outputGain = crearTope(ctx);
    this.sumNode.connect(this.outputGain);

    // Registrar salida para la matriz de routing (Panel 5)
    this.outputs.push({
      id: 'audio',
      kind: this.sourceKind,
      index: 0,
      node: this.outputGain,
      label: this.name
    });

    log.info(`Inicializado: ${BAND_COUNT} bandas`);
  }

  start() {
    if (this.isStarted) return;
    this._initAudioNodes();
    this.isStarted = !!this.filters;
  }

  stop() {
    if (!this.isStarted) return;

    try {
      safeDisconnectAll(
        this.inputGain, this.inputClip,
        ...this.filters, ...this.filterGains, ...this.filterClips, ...this.bandGains,
        this.sumNode, this.outputGain
      );
    } catch (error) {
      log.warn(`[${this.id}] stop error`, error);
    }

    this._sinNodos();
    this.outputs.length = 0;
    this.isStarted = false;
  }

  /**
   * Ajusta el nivel de una banda individual.
   * @param {number} bandIndex — Índice 0-7
   * @param {number} value — Dial 0-10
   */
  setBandLevel(bandIndex, value) {
    if (bandIndex < 0 || bandIndex >= BAND_COUNT) return;
    this.values.bands[bandIndex] = clamp(value, 0, 10);
    if (this._isDormant) return;
    this._applyBandLevel(bandIndex);
  }

  _applyBandLevel(bandIndex) {
    const ctx = this.getAudioCtx();
    if (!ctx || !this.bandGains?.[bandIndex]) return;
    setParamSmooth(
      this.bandGains[bandIndex].gain,
      this._bandDialToGain(this.values.bands[bandIndex]),
      ctx,
      { ramp: ramps.bandLevel }
    );
  }

  getInputNode() {
    if (!this.inputGain) this._initAudioNodes();
    return this.inputGain;
  }

  getOutputNode() {
    if (!this.outputGain) this._initAudioNodes();
    return this.outputGain;
  }

  _onDormancyChange(dormant) {
    const ctx = this.getAudioCtx();
    if (!ctx || !this.sumNode) return;

    if (dormant) {
      setParamSmooth(this.sumNode.gain, 0, ctx, { ramp: 0.01 });
    } else {
      setParamSmooth(this.sumNode.gain, 1 / TECHO, ctx, { ramp: 0.01 });
      for (let i = 0; i < BAND_COUNT; i++) {
        this._applyBandLevel(i);
      }
    }
  }
}

export default OctaveFilterBankModule;
