/**
 * ═══════════════════════════════════════════════════════════════════════════
 * DIGITAL SEQUENCER 1000 MODULE — Synthi 100 Cuenca (Datanomics 1982)
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * Módulo de audio main-thread para el secuenciador digital.
 * Envuelve el AudioWorkletProcessor 'sequencer' y expone puntos de
 * conexión para la matriz de ruteo.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * CADENA DE AUDIO (Web Audio API)
 * ─────────────────────────────────────────────────────────────────────────
 *
 *   8 inputs (GainNodes) ──→ (8 entradas) SequencerProcessor ──→ splitter(13)
 *                                            (13 canales out)        │
 *                                                                    ├── [0] clockRate (la tensión del mando)
 *                                                                    ├── [1] (libre)
 *                                                                    ├── [2] voltageA
 *                                                                    ├── [3] voltageB
 *                                                                    ├── [4] key1
 *                                                                    ├── [5] voltageC
 *                                                                    ├── [6] voltageD
 *                                                                    ├── [7] key2
 *                                                                    ├── [8] voltageE
 *                                                                    ├── [9] voltageF
 *                                                                    ├── [10] key3
 *                                                                    ├── [11] key4
 *                                                                    └── [12] clock
 *
 * ─────────────────────────────────────────────────────────────────────────
 * ENTRADAS (cada una, una entrada del worklet)
 * ─────────────────────────────────────────────────────────────────────────
 *
 *   [0] Clock externo    (Panel 5, col 51)
 *   [1] Reset externo    (Panel 5, col 52)
 *   [2] Forward externo  (Panel 5, col 53)
 *   [3] Reverse externo  (Panel 5, col 54)
 *   [4] Stop externo     (Panel 5, col 55)
 *   [5] Voltage A·C·E    (Panel 6, col 60)
 *   [6] Voltage B·D·F    (Panel 6, col 61)
 *   [7] Key digital      (Panel 6, col 62)
 *
 * @module modules/sequencerModule
 */

import { Module } from '../core/engine.js';
import { createLogger } from '../utils/logger.js';
import { Toma } from '../utils/tomas.js';
import { attachProcessorErrorHandler, sendWorkletMessage, safeDisconnect, safeDisconnectAll } from '../utils/audio.js';
import { sequencerConfig } from '../configs/index.js';
import { MemoriaSecuenciador, leerMemoria, leerBloque, BLOQUES, BYTES_POR_PASO, PASOS_POR_BLOQUE } from '../core/memoriaSecuenciador.js';

const log = createLogger('SequencerModule');

const TOTAL_OUTPUT_CHANNELS = 13;
const TOTAL_INPUT_CHANNELS  = 8;

const OUTPUT_IDS = [
  'clockRate', 'libre',
  'voltageA', 'voltageB', 'key1',
  'voltageC', 'voltageD', 'key2',
  'voltageE', 'voltageF', 'key3',
  'key4', 'clock'
];

const INPUT_IDS = [
  'clock', 'reset', 'forward', 'reverse', 'stop',
  'voltageACE', 'voltageBDF', 'key'
];

/** Como está al encender: en 0, parado y con las salidas a cero. */
const PARADO = { paso: 0, transporte: 0, desborde: false, salida: 1, vista: 0 };
const VISTA = { DESBORDE: 1, TEST: 2 };
const ADELANTE = 1;
const MAX_PASOS_SEGUIDOS = 64;

const enteroHasta = (v, max) => Number.isInteger(v) && v >= 0 && v <= max;

/** Lo que cuenta otro aparato que lleva el secuenciador (seguir). No se da por bueno. */
export function marchaValida(m) {
  return !!m && Array.isArray(m.pasos) && m.pasos.length > 0 && m.pasos.length <= MAX_PASOS_SEGUIDOS
    && m.pasos.every(p => enteroHasta(p, 1023)) && Number.isFinite(m.ms) && m.ms >= 0 && m.ms <= 1000
    && enteroHasta(m.transporte, 3) && enteroHasta(m.salida, 2) && enteroHasta(m.vista, 2) && typeof m.desborde === 'boolean';
}

export class SequencerModule extends Module {

  constructor(engine, id) {
    super(engine, id, 'Digital Sequencer 1000');

    this.workletNode = null;
    this.splitter = null;
    this._keepaliveGain = null;

    this._outputGains = [];
    this._tomas = [];

    // Callbacks para mensajes del worklet → UI
    this.onCounterChange = null;
    this.onOverflow = null;
    this.onReset = null;
    this.onTestMode = null;
    /** Se ha grabado algo en la memoria */
    this.onGrabado = null;

    // Valores actuales de controles
    this.values = {
      clockRate: 5,
      voltageA: 0, voltageB: 0, voltageC: 0,
      voltageD: 0, voltageE: 0, voltageF: 0,
      key1: 0, key2: 0, key3: 0, key4: 0
    };

    this.switches = {
      abKey1: false, b: false, cdKey2: false, d: false,
      efKey3: false, f: false, key4: false, runClock: true
    };

    // Copia de la memoria del worklet. Manda esta cuando aún no hay audio, y la
    // del worklet mientras graba, que va contando lo que cambia.
    this._memoria = new MemoriaSecuenciador();
    this._tanda = 0;
    this._tandas = new Array(BLOQUES).fill(0);

    // En una sala lo lleva un solo aparato (setPapel)
    this._papel = 'solo';
    this._marcha = PARADO;
    /** Ha cambiado el paso, el transporte o el visor. Solo se avisa con papel de maestro */
    this.onMarcha = null;
    // Botones apretados antes de que haya worklet: se le cuentan al llegar
    this._botones = [];

    this.isStarted = false;
  }

  // ─────────────────────────────────────────────────────────────────────────
  // INICIALIZACIÓN DE AUDIO
  // ─────────────────────────────────────────────────────────────────────────

  _initAudioNodes() {
    const ctx = this.getAudioCtx();
    if (!ctx || this.workletNode) return;

    try {
      this.workletNode = new AudioWorkletNode(ctx, 'sequencer', {
        // Ocho entradas, no una de ocho canales: el worklet las lee como inputs[n][0]
        numberOfInputs: TOTAL_INPUT_CHANNELS,
        numberOfOutputs: 1,
        outputChannelCount: [TOTAL_OUTPUT_CHANNELS],
        channelCount: 1,
        channelCountMode: 'explicit',
        processorOptions: {
          clockMinFreq:        sequencerConfig.audio?.clockMinFreq,
          clockMaxFreq:        sequencerConfig.audio?.clockMaxFreq,
          extClockThreshold:   sequencerConfig.audio?.extClockThreshold,
          extClockLowThreshold: sequencerConfig.audio?.extClockLowThreshold,
          extClockBlankingTime: sequencerConfig.audio?.extClockBlankingTime,
          analogVoltageRange:  sequencerConfig.audio?.analogVoltageRange,
          adcNoise:            sequencerConfig.audio?.adcNoise,
          keyOnVoltage:        sequencerConfig.audio?.keyOnVoltage,
          keyThreshold:        sequencerConfig.audio?.keyThreshold,
          outputUnityDial:     sequencerConfig.audio?.outputUnityDial,
          clockRateKnobVoltage: sequencerConfig.audio?.clockRateKnobVoltage
        }
      });
      attachProcessorErrorHandler(this.workletNode, 'sequencer');

      this.workletNode.port.onmessage = (e) => {
        this._handleWorkletMessage(e.data);
      };

      // Las 8 tomas de la matriz
      for (let i = 0; i < TOTAL_INPUT_CHANNELS; i++) {
        this._tomas.push(new Toma(this.workletNode, i));
      }

      // Splitter: worklet output → 13 canales separados
      this.splitter = ctx.createChannelSplitter(TOTAL_OUTPUT_CHANNELS);
      this.workletNode.connect(this.splitter);

      // 13 output GainNodes ← splitter
      for (let i = 0; i < TOTAL_OUTPUT_CHANNELS; i++) {
        const gain = ctx.createGain();
        gain.gain.value = 1;
        this.splitter.connect(gain, i);
        this._outputGains.push(gain);
      }

      // Registrar salidas para el sistema de ruteo
      for (let i = 0; i < TOTAL_OUTPUT_CHANNELS; i++) {
        this.outputs.push({
          id: OUTPUT_IDS[i],
          kind: 'sequencer',
          node: this._outputGains[i],
          label: OUTPUT_IDS[i]
        });
      }

      // Registrar entradas
      for (let i = 0; i < TOTAL_INPUT_CHANNELS; i++) {
        this.inputs.push({
          id: INPUT_IDS[i],
          kind: 'sequencer',
          node: this._tomas[i],
          label: INPUT_IDS[i]
        });
      }

      // Sin pines también late, mientras algo lo mueva
      this._keepaliveGain = this._mantenerVivo(this.workletNode, { pregunta: true });

      // Enviar estado inicial al worklet
      this._sendToWorklet('setClockRate', this.values.clockRate);
      for (const [knob, val] of Object.entries(this.values)) {
        if (knob !== 'clockRate') this._sendToWorklet('setKnob', val, knob);
      }
      for (const [sw, val] of Object.entries(this.switches)) {
        if (sw === 'runClock') {
          this._sendToWorklet('setRunClock', val);
        } else {
          this._sendToWorklet('setSwitch', val, sw);
        }
      }
      this._enviarMemoria(0, this._memoria.datos);
      // En una sala, o recién salido de ella, por donde fuera la secuencia
      if (this._papel !== 'solo' || this._marcha !== PARADO) {
        sendWorkletMessage(this.workletNode, { type: 'setPapel', papel: this._papel, marcha: this._marcha });
      }

      for (const button of this._botones.splice(0)) this._sendToWorklet('button', button);

      // Arranca con el audio, a menudo sin ningún pin: si ya constaba dormido
      // antes de tener worklet, hay que decírselo ahora
      if (this._isDormant) this._sendToWorklet('setDormant', true);

      log.info(`${this.id}] Audio nodes initialized (${TOTAL_INPUT_CHANNELS} inputs, ${TOTAL_OUTPUT_CHANNELS} outputs)`);

    } catch (error) {
      log.error(`${this.id}] Error inicializando nodos:`, error);
    }
  }

  _handleWorkletMessage(msg) {
    if (!msg) return;
    // De antes de ponerse a seguir a otro: el visor ya es suyo
    if (this._papel === 'seguidor' && msg.type !== 'grabado') return;
    switch (msg.type) {
      case 'counter':
        if (this.onCounterChange) this.onCounterChange(msg.value, msg.text);
        break;
      case 'overflow':
        if (this.onOverflow) this.onOverflow(msg.value);
        break;
      case 'reset':
        if (this.onReset) this.onReset(msg.value, msg.text);
        break;
      case 'testMode':
        if (this.onTestMode) this.onTestMode(msg.value);
        break;
      case 'grabado':
        // Grabado antes de que llegara allí lo último que se escribió aquí en ese bloque
        if (msg.tanda !== this._tandas[Math.floor(msg.paso / PASOS_POR_BLOQUE)]) break;
        this._memoria.poner(msg.paso, msg.bytes);
        if (this.onGrabado) this.onGrabado();
        break;
      case 'marcha': {
        const { type, ...marcha } = msg;
        this._marcha = marcha;
        if (this._papel === 'maestro' && this.onMarcha) this.onMarcha(marcha);
        break;
      }
    }
  }

  // ─────────────────────────────────────────────────────────────────────────
  // CONTROL DE PARÁMETROS
  // ─────────────────────────────────────────────────────────────────────────

  setClockRate(value) {
    this.values.clockRate = Math.max(0, Math.min(10, value));
    this._sendToWorklet('setClockRate', this.values.clockRate);
  }

  setKnob(knob, value) {
    if (knob in this.values) {
      this.values[knob] = value;
      this._sendToWorklet('setKnob', value, knob);
    }
  }

  setSwitch(name, value) {
    if (name in this.switches) {
      this.switches[name] = !!value;
      if (name === 'runClock') {
        this._sendToWorklet('setRunClock', !!value);
      } else {
        this._sendToWorklet('setSwitch', !!value, name);
      }
    }
  }

  pressButton(button) {
    // Lo aprieta quien lleva el secuenciador, al que le ha llegado igual
    if (this._papel === 'seguidor') return;
    if (this.workletNode) this._sendToWorklet('button', button);
    else this._botones.push(button);
  }

  // ─────────────────────────────────────────────────────────────────────────
  // UN SOLO SECUENCIADOR PARA VARIOS APARATOS
  // ─────────────────────────────────────────────────────────────────────────

  /**
   * Quién lleva el secuenciador, en una sala.
   *   'solo'      fuera de una sala: este
   *   'maestro'   este, que cuenta cada paso (onMarcha)
   *   'seguidor'  otro: aquí no corre el reloj ni se graba; los pasos llegan por seguir()
   * Al dejar de seguir, continúa desde el último paso.
   */
  setPapel(papel) {
    if (papel === this._papel) return;
    this._papel = papel;
    if (papel === 'seguidor') this._botones.length = 0;
    sendWorkletMessage(this.workletNode, { type: 'setPapel', papel });
    if (!this.workletNode && papel === 'maestro' && this.onMarcha) this.onMarcha(this._marcha);
  }

  /** Por dónde va: { paso, transporte: 0 parado | 1 adelante | 2 atrás | 3 test, desborde, salida, vista }. */
  get marcha() { return this._marcha; }

  /** Lo coloca en ese punto; sin decir cuál, como al encender. No toca la memoria. Con hora, su reloj da el siguiente pulso entonces. */
  ponerMarcha(marcha = PARADO, hora) {
    if (this._papel === 'seguidor') return;
    this._marcha = marcha;
    this._botones.length = 0;
    sendWorkletMessage(this.workletNode, { type: 'setPapel', papel: this._papel, marcha, hora });
    this._ensenar(marcha);
  }

  /**
   * Si va hacia delante, otra vez al principio, con el primer pulso a esa hora del contexto. En una sala no: los demás ya han
   * oído esas notas. No es un botón que alguien apriete, y no se cuenta como tal.
   * @param {number} hora
   * @returns {boolean} si lo ha hecho
   */
  volverAlPrincipio(hora) {
    if (!this.workletNode || this._papel !== 'solo' || this._marcha.transporte !== ADELANTE) return false;
    this.ponerMarcha({ ...this._marcha, paso: 0, desborde: false, vista: 0 }, hora);
    return true;
  }

  /**
   * Da los pasos que ha dado quien lo lleva. Sin audio, los enseña el visor.
   * @param {{ pasos: number[], ms: number, transporte: number, desborde: boolean, salida: number, vista: number }} marcha
   */
  seguir(marcha) {
    if (this._papel !== 'seguidor' || !marchaValida(marcha)) return;
    const { pasos, ms, transporte, desborde, salida, vista } = marcha;
    const paso = pasos.at(-1);
    this._marcha = { paso, transporte, desborde, salida, vista };
    sendWorkletMessage(this.workletNode, { type: 'seguir', pasos, ms, transporte, desborde, salida, vista });
    this._ensenar(this._marcha);
  }

  /** En el visor. */
  _ensenar({ paso, vista }) {
    if (vista === VISTA.DESBORDE) this.onOverflow?.(true);
    else if (vista === VISTA.TEST) this.onTestMode?.(true);
    else this.onCounterChange?.(paso, paso.toString(16).padStart(4, '0'));
  }

  /** ¿Está grabando alguna pista? */
  get graba() {
    return Object.entries(this.switches).some(([nombre, v]) => v && nombre !== 'runClock');
  }

  // ─────────────────────────────────────────────────────────────────────────
  // MEMORIA (1024 pasos)
  // ─────────────────────────────────────────────────────────────────────────

  /** Lo grabado, comprimido en un texto; vacío si no hay nada. */
  getMemoria() {
    return this._memoria.texto();
  }

  /**
   * Cambia toda la memoria, haya audio o no. El contador y el transporte siguen.
   * @param {string} texto - de getMemoria(); vacío la borra
   * @returns {boolean} false si no se entiende, y entonces no se toca nada
   */
  setMemoria(texto) {
    const datos = leerMemoria(texto);
    if (datos) this._escribir(0, datos);
    return !!datos;
  }

  /** Un trozo de 16 pasos, del 0 al 63, para compartirlo en la sala. */
  getBloque(i) {
    return this._memoria.bloque(i);
  }

  setBloque(i, texto) {
    const datos = leerBloque(texto);
    if (datos) this._escribir(i * PASOS_POR_BLOQUE, datos);
    return !!datos;
  }

  _escribir(paso, datos) {
    this._memoria.poner(paso, datos);
    this._enviarMemoria(paso, datos);
  }

  _enviarMemoria(paso, datos) {
    const tanda = ++this._tanda;
    this._tandas.fill(tanda, paso / PASOS_POR_BLOQUE, (paso + datos.length / BYTES_POR_PASO) / PASOS_POR_BLOQUE);
    sendWorkletMessage(this.workletNode, { type: 'setMemoria', paso, datos, tanda });
  }

  // ─────────────────────────────────────────────────────────────────────────
  // NODE ACCESS
  // ─────────────────────────────────────────────────────────────────────────

  getOutputNode(outputId) {
    const idx = OUTPUT_IDS.indexOf(outputId);
    if (idx < 0) return null;
    if (!this._outputGains[idx]) this._initAudioNodes();
    return this._outputGains[idx] || null;
  }

  getInputNode(inputId) {
    const idx = INPUT_IDS.indexOf(inputId);
    if (idx < 0) return null;
    if (!this._tomas[idx]) this._initAudioNodes();
    return this._tomas[idx] || null;
  }

  // ─────────────────────────────────────────────────────────────────────────
  // CICLO DE VIDA
  // ─────────────────────────────────────────────────────────────────────────

  start() {
    if (this.isStarted) return;
    this._initAudioNodes();
    if (!this.workletNode) return;
    this.isStarted = true;
    log.info(`${this.id}] Started`);
  }

  stop() {
    if (!this.isStarted || !this.workletNode) return;
    try {
      sendWorkletMessage(this.workletNode, { type: 'stop' });
      safeDisconnectAll(this.workletNode, this.splitter, this._keepaliveGain);
      this._outputGains.forEach(g => safeDisconnect(g));

      this.workletNode = null;
      if (this._papel === 'solo') this._marcha = PARADO;
      this.splitter = null;
      this._outputGains = [];
      this._tomas = [];
      this._keepaliveGain = null;
      this.outputs.length = 0;
      this.inputs.length = 0;
      this.isStarted = false;

      log.info(`${this.id}] Stopped`);
    } catch (error) {
      log.error(`${this.id}] Error deteniendo:`, error);
    }
  }

  // ─────────────────────────────────────────────────────────────────────────
  // DORMANCY
  // ─────────────────────────────────────────────────────────────────────────

  _onDormancyChange(dormant) {
    this._sendToWorklet('setDormant', dormant);
  }

  // ─────────────────────────────────────────────────────────────────────────
  // HELPERS
  // ─────────────────────────────────────────────────────────────────────────

  _sendToWorklet(type, value, extra) {
    const msg = { type, value };
    if (extra !== undefined) {
      if (type === 'setSwitch') msg.switch = extra;
      else if (type === 'setKnob') msg.knob = extra;
    }
    sendWorkletMessage(this.workletNode, msg);
  }
}
