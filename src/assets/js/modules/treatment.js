/**
 * Envíos y retornos para equipo externo del Synthi 100
 * («External Treatment Devices», panel 2; planos D100-10 y D100-12)
 *
 * TreatmentSendModule — uno de los cuatro envíos (D100-10 C1):
 *   SEND NODE → LEVEL, 10K LOG, y su ×3,55 → tope → «Cannon plug»
 *
 * TreatmentReturnModule — uno de los cuatro retornos (D100-12 C1, la placa de
 * los Input Amplifiers):
 *   «Cannon socket» → LEVEL, 10K LOG, y su ×3,55 → tope → matriz
 *
 * No hace falta worklet: en el plano son operacionales en continua con sus
 * polos por encima de 100 kHz. Las cuentas en voltios, en
 * module_research/treatment_sends/NOTAS.md. Polaridad: la pata 2 del Cannon va
 * en fase con el nodo, en los envíos y en los retornos.
 *
 * Matrices (panel 5): envíos en las columnas 44-47; retornos en las filas
 * 83-86.
 *
 * El «equipo externo» son los canales físicos de Ajustes de Audio: cada envío
 * sale por los canales que se le ruteen (engine.getTreatmentSendOutputNode) y
 * cada retorno recibe las entradas físicas que se le ruteen (audioSetup). Sin
 * ruteo, el envío no sale y el retorno queda en silencio, como sin cable.
 */

import { Module, setParamSmooth } from '../core/engine.js';
import { crearTope, gananciaDePlaca } from '../utils/topeD100.js';
import { safeDisconnectAll } from '../utils/audio.js';
import { dialToLogGain } from '../utils/audioConversions.js';
import { sinSuavizar } from '../utils/deGolpe.js';
import { treatmentConfig } from '../configs/index.js';
import { clamp } from '../utils/math.js';

const { audio, placas } = treatmentConfig;

class TreatmentDeviceModule extends Module {
  /**
   * @param {Object} engine - AudioEngine
   * @param {string} id
   * @param {number} index - 0 a 3
   * @param {string} name
   * @param {Object} placa - Sus voltios, de treatment.config.js
   * @param {Object} [options]
   * @param {number} [options.initialLevel] - Mando LEVEL de partida (0-10)
   */
  constructor(engine, id, index, name, placa, options = {}) {
    super(engine, id, name);
    this.index = index;
    this.placa = placa;
    this.values = {
      level: clamp(options.initialLevel ?? 0, 0, 10)
    };
    this.levelGain = null;   // GainNode, la entrada
    this.tope = null;        // WaveShaperNode, la salida
    this.isStarted = false;
  }

  /** Lo que gana el LEVEL con su ×3,55, contado en topes: a su salida, ±1 es lo más que da la placa. */
  levelToGain(dial) {
    return dialToLogGain(dial, audio.levelLogBase) * gananciaDePlaca(this.placa);
  }

  _initAudioNodes() {
    const ctx = this.getAudioCtx();
    if (!ctx || this.levelGain) return;
    this.levelGain = ctx.createGain();
    // Nace con el valor del mando: sin rampa desde un valor por defecto
    this.levelGain.gain.value = this._isDormant ? 0 : this.levelToGain(this.values.level);
    this.tope = crearTope(ctx, this.placa.sale);
    this.levelGain.connect(this.tope);
    this._registerPorts();
  }

  /** @abstract */
  _registerPorts() {}

  start() {
    if (this.isStarted) return;
    this._initAudioNodes();
    this.isStarted = !!this.levelGain;
  }

  stop() {
    if (!this.isStarted) return;
    safeDisconnectAll(this.levelGain, this.tope);
    this.levelGain = null;
    this.tope = null;
    this.inputs.length = 0;
    this.outputs.length = 0;
    this.isStarted = false;
  }

  /** @param {number} value - LEVEL, 0 a 10 */
  setLevel(value) {
    const v = Number(value);
    if (!Number.isFinite(v)) return;
    this.values.level = clamp(v, 0, 10);
    if (this._isDormant || !this.levelGain) return;
    const ctx = this.getAudioCtx();
    setParamSmooth(this.levelGain.gain, this.levelToGain(this.values.level), ctx, {
      ramp: audio.levelSmoothingTime
    });
  }

  getLevel() {
    return this.values.level;
  }

  getInputNode() {
    if (!this.levelGain) this._initAudioNodes();
    return this.levelGain;
  }

  getOutputNode() {
    if (!this.tope) this._initAudioNodes();
    return this.tope;
  }

  serialize() {
    return { level: this.values.level };
  }

  deserialize(data) {
    if (data && data.level !== undefined) this.setLevel(data.level);
  }

  _onDormancyChange(dormant) {
    const ctx = this.getAudioCtx();
    if (!ctx || !this.levelGain) return;
    // Los dos de golpe: sin pines, el navegador no mueve la rampa hasta que vuelven, y se colaría el valor de antes
    sinSuavizar(() => (dormant ? setParamSmooth(this.levelGain.gain, 0, ctx) : this.setLevel(this.values.level)));
  }
}

export class TreatmentSendModule extends TreatmentDeviceModule {
  constructor(engine, id, index = 0, options = {}) {
    super(engine, id, index, `Treatment Send ${index + 1}`, placas.envio, options);
  }

  _initAudioNodes() {
    const fresh = !this.levelGain;
    super._initAudioNodes();
    // El «Cannon plug»: a la salida del motor que lo lleva a los canales
    // físicos elegidos en Ajustes de Audio (por defecto, a ninguno)
    if (fresh && this.levelGain) {
      const cannon = this.engine?.getTreatmentSendOutputNode?.(this.index);
      if (cannon) this.tope.connect(cannon);
      this.engine?.setTreatmentSendEnUso?.(this.index, !this._isDormant);
    }
  }

  _onDormancyChange(dormant) {
    super._onDormancyChange(dormant);
    this.engine?.setTreatmentSendEnUso?.(this.index, !dormant);
  }

  _registerPorts() {
    this.inputs.push({ id: 'node', kind: 'treatmentSendInput', index: this.index, node: this.levelGain, label: `${this.name} In` });
    this.outputs.push({ id: 'send', kind: 'treatmentSendOut', index: this.index, node: this.tope, label: `${this.name} Out` });
  }
}

export class TreatmentReturnModule extends TreatmentDeviceModule {
  constructor(engine, id, index = 0, options = {}) {
    super(engine, id, index, `Treatment Return ${index + 1}`, placas.retorno, options);
  }

  _registerPorts() {
    this.inputs.push({ id: 'return', kind: 'treatmentReturnIn', index: this.index, node: this.levelGain, label: `${this.name} In` });
    this.outputs.push({ id: 'out', kind: 'treatmentReturn', index: this.index, node: this.tope, label: `${this.name} Out` });
  }
}
