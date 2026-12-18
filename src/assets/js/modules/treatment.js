/**
 * Envíos y retornos para equipo externo del Synthi 100
 * («External Treatment Devices», panel 2; planos D100-10 y D100-12)
 *
 * TreatmentSendModule — uno de los cuatro envíos (D100-10 C1):
 *   inputGain (SEND NODE) → levelGain (LEVEL 10K LOG) → salida («Cannon plug»)
 *
 * TreatmentReturnModule — uno de los cuatro retornos (D100-12 C1, la placa de
 * los Input Amplifiers):
 *   inputGain («Cannon socket») → levelGain (LEVEL 10K LOG) → salida (matriz)
 *
 * No hace falta worklet: en el plano son operacionales en continua con sus
 * polos por encima de 100 kHz; queda una ganancia por el mando. Con el mando
 * al tope, ganancia 1 (normalizada como el resto de la máquina; las cuentas
 * en voltios, en module_research/treatment_sends/NOTAS.md). Polaridad: la
 * pata 2 del Cannon va en fase con el nodo, en los envíos y en los retornos.
 *
 * Matrices (panel 5): envíos en las columnas 44-47; retornos en las filas
 * 83-86.
 *
 * El «equipo externo» son los canales físicos de Ajustes de Audio: cada envío
 * sale por los canales que se le ruteen (engine.getTreatmentSendOutputNode) y
 * cada retorno recibe las entradas físicas que se le ruteen (audioSetup). Sin
 * ruteo, el envío no sale y el retorno queda en silencio, como sin cable.
 *
 * @version 1.0.0
 */

import { Module, setParamSmooth } from '../core/engine.js';
import { safeDisconnectAll } from '../utils/audio.js';
import { dialToLogGain } from '../utils/audioConversions.js';
import { treatmentConfig } from '../configs/index.js';
import { clamp } from '../utils/math.js';

class TreatmentDeviceModule extends Module {
  /**
   * @param {Object} engine - AudioEngine
   * @param {string} id
   * @param {number} index - 0 a 3
   * @param {string} name
   * @param {Object} [options]
   * @param {number} [options.initialLevel] - Mando LEVEL de partida (0-10)
   */
  constructor(engine, id, index, name, options = {}) {
    super(engine, id, name);
    this.index = index;
    this.audioConfig = {
      ...(treatmentConfig.audio || {}),
      ...(options.audio || {})
    };
    this.values = {
      level: clamp(options.initialLevel ?? 0, 0, 10)
    };
    this.inputGain = null;
    this.levelGain = null;
    this.isStarted = false;
  }

  /** Ganancia del mando LEVEL (10K LOG) para un valor del dial 0-10. */
  levelToGain(dial) {
    return dialToLogGain(dial, this.audioConfig.levelLogBase ?? 100);
  }

  _initAudioNodes() {
    const ctx = this.getAudioCtx();
    if (!ctx || this.inputGain) return;
    this.inputGain = ctx.createGain();
    this.inputGain.gain.value = 1;
    this.levelGain = ctx.createGain();
    // Nace con el valor del mando: sin rampa desde un valor por defecto
    this.levelGain.gain.value = this._isDormant ? 0 : this.levelToGain(this.values.level);
    this.inputGain.connect(this.levelGain);
    this._registerPorts();
  }

  /** @abstract */
  _registerPorts() {}

  start() {
    if (this.isStarted) return;
    this._initAudioNodes();
    this.isStarted = !!this.inputGain;
  }

  stop() {
    if (!this.isStarted) return;
    safeDisconnectAll(this.inputGain, this.levelGain);
    this.inputGain = null;
    this.levelGain = null;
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
      ramp: this.audioConfig.levelSmoothingTime ?? 0.03
    });
  }

  getLevel() {
    return this.values.level;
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
    return { level: this.values.level };
  }

  deserialize(data) {
    if (data && data.level !== undefined) this.setLevel(data.level);
  }

  _onDormancyChange(dormant) {
    const ctx = this.getAudioCtx();
    if (!ctx || !this.levelGain) return;
    setParamSmooth(this.levelGain.gain, dormant ? 0 : this.levelToGain(this.values.level), ctx, { ramp: 0.01 });
  }
}

export class TreatmentSendModule extends TreatmentDeviceModule {
  constructor(engine, id, index = 0, options = {}) {
    super(engine, id, index, `Treatment Send ${index + 1}`, options);
  }

  _initAudioNodes() {
    const fresh = !this.inputGain;
    super._initAudioNodes();
    // El «Cannon plug»: a la salida del motor que lo lleva a los canales
    // físicos elegidos en Ajustes de Audio (por defecto, a ninguno)
    if (fresh && this.levelGain) {
      const cannon = this.engine?.getTreatmentSendOutputNode?.(this.index);
      if (cannon) this.levelGain.connect(cannon);
    }
  }

  _registerPorts() {
    this.inputs.push({ id: 'node', kind: 'treatmentSendInput', index: this.index, node: this.inputGain, label: `${this.name} In` });
    this.outputs.push({ id: 'send', kind: 'treatmentSendOut', index: this.index, node: this.levelGain, label: `${this.name} Out` });
  }
}

export class TreatmentReturnModule extends TreatmentDeviceModule {
  constructor(engine, id, index = 0, options = {}) {
    super(engine, id, index, `Treatment Return ${index + 1}`, options);
  }

  _registerPorts() {
    this.inputs.push({ id: 'return', kind: 'treatmentReturnIn', index: this.index, node: this.inputGain, label: `${this.name} In` });
    this.outputs.push({ id: 'out', kind: 'treatmentReturn', index: this.index, node: this.levelGain, label: `${this.name} Out` });
  }
}
