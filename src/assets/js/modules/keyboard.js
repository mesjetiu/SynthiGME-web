/**
 * ═══════════════════════════════════════════════════════════════════════════
 * KEYBOARD MODULE — Synthi 100 Cuenca (Datanomics 1982)
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * Módulo de audio para los teclados duales del Synthi 100.
 * Cada instancia representa un teclado (Upper o Lower) con 3 salidas DC:
 *
 *   - Pitch:    Voltaje proporcional a la nota (1V/Oct; 0 V en la nota más grave)
 *   - Velocity: Voltaje bipolar: negativo la tecla lenta, positivo la rápida
 *   - Gate:     Señal de puerta (envelope trigger)
 *
 * ─────────────────────────────────────────────────────────────────────────
 * CADENA DE AUDIO (Web Audio API)
 * ─────────────────────────────────────────────────────────────────────────
 *
 *   KeyboardProcessor (3 canales)
 *       │
 *       ├── canal 0 ──→ ChannelSplitter ──→ pitchGain ──→ [output Pitch]
 *       │                      │
 *       ├── canal 1 ───────────┤──→ velocityGain ──→ [output Velocity]
 *       │                      │
 *       └── canal 2 ───────────┘──→ gateGain ──→ [output Gate]
 *
 * Los GainNodes permiten escalar/silenciar las salidas para dormancy.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * SALIDAS EN MATRIZ DE CONTROL (Panel 6)
 * ─────────────────────────────────────────────────────────────────────────
 *
 *   Upper Keyboard:
 *     Fila 111: Pitch
 *     Fila 112: Velocity
 *     Fila 113: Gate
 *
 *   Lower Keyboard:
 *     Fila 114: Pitch
 *     Fila 115: Velocity
 *     Fila 116: Gate
 *
 * ─────────────────────────────────────────────────────────────────────────
 * USO
 * ─────────────────────────────────────────────────────────────────────────
 *
 * @example
 * const kb = new KeyboardModule(engine, 'panel4-keyboard-upper', 'upper', {
 *   ramps: { level: 0.06 }
 * });
 * kb.start();
 * kb.noteOn(48, 100);   // el segundo do: 1 V
 * kb.noteOff(48);
 * kb.setPitchSpread(9);  // 1V/Oct
 *
 * @module modules/keyboard
 */

import { estaCallado } from '../utils/aSuHora.js';
import { sinSuavizar } from '../utils/deGolpe.js';
import { Module } from '../core/engine.js';
import { createLogger } from '../utils/logger.js';
import { attachProcessorErrorHandler, sendWorkletMessage, safeDisconnectAll } from '../utils/audio.js';
import { keyboardConfig } from '../configs/index.js';

const log = createLogger('KeyboardModule');

/** Nadie ha tocado todavía este teclado. */
const SIN_NOTA = '-';

/** ¿Es una nota retenida, «nota/velocidad»? Lo que llega de fuera no se da por bueno. */
export function retenidaValida(texto) {
  if (texto === SIN_NOTA) return true;
  const m = typeof texto === 'string' && /^(\d{1,3})\/(\d{1,3})$/.exec(texto);
  return !!m && Number(m[1]) <= 127 && Number(m[2]) <= 127;
}

/** ¿Hay tecla para esa nota? El MIDI y el OSC tienen 128, y el teclado 61. */
const esTecla = (nota) => nota >= keyboardConfig.audio.pivotNote && nota <= keyboardConfig.audio.ultimaNota;

export class KeyboardModule extends Module {

  /**
   * @param {Object} engine - Instancia del AudioEngine
   * @param {string} id - Identificador único (ej: 'panel4-keyboard-upper')
   * @param {'upper'|'lower'} side - Qué teclado (para kind en outputs)
   * @param {Object} [config] - Configuración
   * @param {Object} [config.ramps] - Tiempos de rampa
   * @param {number} [config.ramps.level=0.06] - Rampa de nivel (s)
   */
  constructor(engine, id, side, config = {}) {
    super(engine, id, `Keyboard ${side === 'upper' ? 'Upper' : 'Lower'}`);

    this.side = side;
    this.config = {
      ramps: {
        level: config.ramps?.level ?? 0.06
      }
    };

    // Nodos de audio
    this.workletNode = null;
    this.splitter = null;
    this.pitchGain = null;
    this.velocityGain = null;
    this.gateGain = null;

    // Valores actuales de los diales del panel
    this.values = {
      pitchSpread: 9,      // 0-10, default 9 (1V/Oct)
      velocityLevel: 0,    // -5..+5, centro
      gateLevel: 0,        // -5..+5, centro
      retrigger: 0         // 0 = Key Release, 1 = Key Release or New Pitch
    };

    // Lo que el worklet lleva por dentro: teclas pulsadas y la nota que suena,
    // que al soltar se queda (muestreo y retención)
    this._teclas = new Set();
    /** Lo entregado con hora que aquí aún no se ha visto: de cada tecla, cuántas órdenes */
    this._porVer = new Map();
    this._nota = null;
    this._velocidad = 0;
    /** La nota que ha de quedar al soltarlo todo, «nota/velocidad»: la que comparte la sala */
    this._retenida = SIN_NOTA;

    /** Desviado: quien le lleva las órdenes al programa que suena, y las teclas que él tiene pulsadas */
    this._programa = null;
    this._enElPrograma = new Set();

    this.isStarted = false;
  }

  // ─────────────────────────────────────────────────────────────────────────
  // INICIALIZACIÓN DE AUDIO
  // ─────────────────────────────────────────────────────────────────────────

  /**
   * Crea los nodos de audio: worklet → splitter → 3 GainNodes.
   * @private
   */
  _initAudioNodes() {
    const ctx = this.getAudioCtx();
    if (!ctx || this.workletNode) return;

    try {
      // WorkletNode con 3 canales de salida
      this.workletNode = new AudioWorkletNode(ctx, 'keyboard', {
        numberOfInputs: 0,
        numberOfOutputs: 1,
        outputChannelCount: [3],
        processorOptions: {
          pivotNote:          keyboardConfig.audio?.pivotNote,
          spreadUnity:        keyboardConfig.audio?.spreadUnity,
          semitonesPerOctave: keyboardConfig.audio?.semitonesPerOctave,
          retriggerGapMs:     keyboardConfig.audio?.retriggerGapMs
        }
      });
      attachProcessorErrorHandler(this.workletNode, 'keyboard');

      // Separar los 3 canales
      this.splitter = ctx.createChannelSplitter(3);
      this.workletNode.connect(this.splitter);

      // GainNode para Pitch (pass-through, gain=1)
      this.pitchGain = ctx.createGain();
      this.pitchGain.gain.value = 1;
      this.splitter.connect(this.pitchGain, 0);

      // GainNode para Velocity (pass-through, gain=1)
      this.velocityGain = ctx.createGain();
      this.velocityGain.gain.value = 1;
      this.splitter.connect(this.velocityGain, 1);

      // GainNode para Gate (pass-through, gain=1)
      this.gateGain = ctx.createGain();
      this.gateGain.gain.value = 1;
      this.splitter.connect(this.gateGain, 2);

      // Registrar salidas para el sistema de ruteo
      const kindPrefix = this.side === 'upper' ? 'keyboardUpper' : 'keyboardLower';
      this.outputs.push(
        { id: 'pitch',    kind: kindPrefix, node: this.pitchGain,    label: `Keyboard ${this.side} Pitch` },
        { id: 'velocity', kind: kindPrefix, node: this.velocityGain, label: `Keyboard ${this.side} Velocity` },
        { id: 'gate',     kind: kindPrefix, node: this.gateGain,     label: `Keyboard ${this.side} Gate` }
      );

      // Aplicar valores actuales al worklet
      this._sendToWorklet('setPitchSpread', this.values.pitchSpread);
      this._sendToWorklet('setVelocityLevel', this.values.velocityLevel);
      this._sendToWorklet('setGateLevel', this.values.gateLevel);
      this._sendToWorklet('setRetrigger', this.values.retrigger);
      this._porVer.clear();
      this._enviarMemoria();

      log.info(`${this.id}] Audio nodes initialized (3 outputs)`);

    } catch (error) {
      log.error(`${this.id}] Error inicializando nodos:`, error);
    }
  }

  // ─────────────────────────────────────────────────────────────────────────
  // NOTA MIDI → WORKLET
  // ─────────────────────────────────────────────────────────────────────────

  /**
   * Envía un noteOn al worklet.
   * @param {number} note - MIDI note number (0-127)
   * @param {number} velocity - MIDI velocity (1-127)
   * @param {{ ajena?: boolean }} [de] - ajena: la toca otro aparato de la sala
   */
  noteOn(note, velocity, { ajena = false } = {}) {
    if (!esTecla(note)) return;
    this._vista(note);
    // La misma cuenta que hace el worklet (_handleNoteOn)
    const antes = this._nota;
    const ligada = this._teclas.size > 0;
    this._teclas.add(note);
    this._nota = Math.max(...this._teclas);
    if (!ligada || (this.values.retrigger === 1 && this._nota > antes)) this._velocidad = velocity;
    if (!ajena) this._retener();
    if (this._programa) {
      this._enElPrograma.add(note);
      this._programa(`nota ${note} ${velocity}`);
      return;
    }
    if (!this.workletNode) return;
    sendWorkletMessage(this.workletNode, { type: 'noteOn', note, velocity });
  }

  /**
   * Envía un noteOff al worklet.
   * @param {number} note - MIDI note number (0-127)
   * @param {{ ajena?: boolean }} [de] - ajena: la suelta otro aparato de la sala
   */
  noteOff(note, { ajena = false } = {}) {
    this._vista(note);
    this._teclas.delete(note);
    if (this._teclas.size) this._nota = Math.max(...this._teclas);
    if (!ajena) this._retener();
    if (!this._programa) sendWorkletMessage(this.workletNode, { type: 'noteOff', note });
    else if (this._enElPrograma.delete(note)) this._programa(`fuera ${note}`);
    if (ajena) this._ponerRetenida();
  }

  /** ¿Se le pueden entregar notas antes de su hora? Al programa que suena, no: va por órdenes, y sin hora. */
  get conHora() { return !!this.workletNode && !this._programa; }

  /**
   * Solo el sonido de una tecla, dentro de `aSuHora` (utils/aSuHora.js). La cuenta de teclas y la retenida las lleva
   * noteOn o noteOff cuando le toque.
   * @param {number} note @param {number|null} velocity - null, soltarla
   */
  sonarNota(note, velocity) {
    if (!esTecla(note)) return;
    this._porVer.set(note, (this._porVer.get(note) ?? 0) + 1);
    sendWorkletMessage(this.workletNode, velocity === null ? { type: 'noteOff', note } : { type: 'noteOn', note, velocity });
  }

  /** Una orden de una tecla, ya aquí. Si no era de las entregadas, el worklet tira las que tuviera de esa tecla. */
  _vista(note) {
    const quedan = estaCallado() ? (this._porVer.get(note) ?? 0) - 1 : 0;
    if (quedan > 0) this._porVer.set(note, quedan);
    else this._porVer.delete(note);
  }

  /**
   * El worklet, con las teclas y la nota de aquí: tras anular lo que se le había entregado. De una tecla sola, además lo anula, y las
   * demás siguen como vayan.
   * @param {number} [note]
   */
  ponerAlDia(note) {
    if (note === undefined) this._porVer.clear();
    else this._porVer.delete(note);
    if (note === undefined) this._enviarMemoria();
    else if (!this._programa) sendWorkletMessage(this.workletNode, { type: 'anular', note, pulsada: this._teclas.has(note), velocity: this._velocidad });
  }

  // ─────────────────────────────────────────────────────────────────────────
  // DESVÍO AL PROGRAMA QUE SUENA (sonidoNativo.js)
  // ─────────────────────────────────────────────────────────────────────────

  /**
   * Las notas van al programa en vez de al worklet, que se queda con la altura y sin disparo. La cuenta de
   * teclas y la nota retenida siguen igual. Lo que esté pulsado al cambiar se suelta donde sonaba, y no pasa al otro.
   * @param {((orden: string) => void)|null} mandar - null: las notas vuelven al worklet
   */
  desviar(mandar) {
    if (!!mandar === !!this._programa) return;
    if (mandar) {
      // De grave a aguda: manda la más aguda, y así la altura no se mueve al soltar
      for (const note of [...this._teclas].sort((a, b) => a - b)) sendWorkletMessage(this.workletNode, { type: 'noteOff', note });
      this._programa = mandar;
      if (this._porVer.size) {
        sendWorkletMessage(this.workletNode, { type: 'anular' });
        this.ponerAlDia();
      }
      return;
    }
    for (const note of this._enElPrograma) this._programa(`fuera ${note}`);
    this._enElPrograma.clear();
    this._programa = null;
    this._teclas.clear();
    this._ponerRetenida();
    this._enviarMemoria();
  }

  // ─────────────────────────────────────────────────────────────────────────
  // NOTA RETENIDA
  // ─────────────────────────────────────────────────────────────────────────
  //
  // Dos aparatos de la sala que sueltan casi a la vez ven los gestos en distinto
  // orden, y cada uno retendría una nota. Por eso la retenida es un valor más
  // del documento: la escribe quien toca una tecla, y cuando no queda ninguna
  // pulsada todos se quedan con la que diga el documento.

  /** «nota/velocidad», o «-» si aún no se ha tocado nada. */
  get retenida() { return this._retenida; }

  /** Otro aparato ha fijado la nota retenida; con teclas pulsadas, espera a que se suelten. */
  ponerRetenida(texto) {
    this._retenida = texto;
    this._ponerRetenida();
  }

  _retener() {
    this._retenida = this._nota === null ? SIN_NOTA : `${this._nota}/${this._velocidad}`;
  }

  _ponerRetenida() {
    if (this._teclas.size) return;
    const [nota, velocidad] = this._retenida === SIN_NOTA ? [null, 0] : this._retenida.split('/').map(Number);
    if (nota === this._nota && velocidad === this._velocidad) return;
    this._nota = nota;
    this._velocidad = velocidad;
    this._enviarMemoria();
  }

  _enviarMemoria() {
    // Desviado, ninguna: si no, la web sonaría a la vez que el programa
    const teclas = this._programa ? [] : [...this._teclas];
    // Con notas entregadas, el worklet puede ir por delante de esta cuenta: con las que aquí faltan por ver, lo sabe
    const porVer = [...this._porVer.values()].reduce((a, b) => a + b, 0);
    sendWorkletMessage(this.workletNode, { type: 'setMemoria', teclas, nota: this._nota, velocidad: this._velocidad, ...(porVer && { porVer }) });
  }

  // ─────────────────────────────────────────────────────────────────────────
  // CONTROL DE PARÁMETROS (diales del panel)
  // ─────────────────────────────────────────────────────────────────────────

  /**
   * Establece el Pitch Spread (rango de intervalo entre teclas).
   * @param {number} dialValue - Valor del dial (0-10), 9 = 1V/Oct
   */
  setPitchSpread(dialValue) {
    this.values.pitchSpread = Math.max(0, Math.min(10, dialValue));
    if (this._isDormant) return;
    this._sendToWorklet('setPitchSpread', this.values.pitchSpread);
  }

  /**
   * Establece el Velocity Level.
   * @param {number} dialValue - Valor del dial (-5 a +5)
   */
  setVelocityLevel(dialValue) {
    this.values.velocityLevel = Math.max(-5, Math.min(5, dialValue));
    if (this._isDormant) return;
    this._sendToWorklet('setVelocityLevel', this.values.velocityLevel);
  }

  /**
   * Establece el Gate/Envelope Trigger Level.
   * @param {number} dialValue - Valor del dial (-5 a +5)
   */
  setGateLevel(dialValue) {
    this.values.gateLevel = Math.max(-5, Math.min(5, dialValue));
    if (this._isDormant) return;
    this._sendToWorklet('setGateLevel', this.values.gateLevel);
  }

  /**
   * Establece el modo de retrigger.
   * @param {number} mode - 0 = Key Release, 1 = Key Release or New Pitch
   */
  setRetrigger(mode) {
    this.values.retrigger = mode === 1 ? 1 : 0;
    if (this._isDormant) return;
    this._sendToWorklet('setRetrigger', this.values.retrigger);
  }

  // ─────────────────────────────────────────────────────────────────────────
  // SERIALIZACIÓN
  // ─────────────────────────────────────────────────────────────────────────

  /**
   * Serializa el estado del módulo para guardar en patch.
   * @returns {{ pitchSpread: number, velocityLevel: number, gateLevel: number, retrigger: number }}
   */
  serialize() {
    return {
      pitchSpread: this.values.pitchSpread,
      velocityLevel: this.values.velocityLevel,
      gateLevel: this.values.gateLevel,
      retrigger: this.values.retrigger
    };
  }

  /**
   * Restaura el estado del módulo desde un patch guardado.
   * @param {{ pitchSpread?: number, velocityLevel?: number, gateLevel?: number, retrigger?: number }} data
   */
  deserialize(data) {
    if (!data) return;
    if (data.pitchSpread !== undefined) this.setPitchSpread(data.pitchSpread);
    if (data.velocityLevel !== undefined) this.setVelocityLevel(data.velocityLevel);
    if (data.gateLevel !== undefined) this.setGateLevel(data.gateLevel);
    if (data.retrigger !== undefined) this.setRetrigger(data.retrigger);
  }

  // ─────────────────────────────────────────────────────────────────────────
  // GETTERS
  // ─────────────────────────────────────────────────────────────────────────

  /** @returns {GainNode|null} Nodo de salida de Pitch */
  getPitchNode() {
    if (!this.pitchGain) this._initAudioNodes();
    return this.pitchGain;
  }

  /** @returns {GainNode|null} Nodo de salida de Velocity */
  getVelocityNode() {
    if (!this.velocityGain) this._initAudioNodes();
    return this.velocityGain;
  }

  /** @returns {GainNode|null} Nodo de salida de Gate */
  getGateNode() {
    if (!this.gateGain) this._initAudioNodes();
    return this.gateGain;
  }

  /**
   * Obtiene el nodo de salida por identificador.
   * @param {string} outputId - 'pitch', 'velocity' o 'gate'
   * @returns {GainNode|null}
   */
  getOutputNode(outputId) {
    switch (outputId) {
      case 'pitch':    return this.getPitchNode();
      case 'velocity': return this.getVelocityNode();
      case 'gate':     return this.getGateNode();
      default:         return null;
    }
  }

  // ─────────────────────────────────────────────────────────────────────────
  // CICLO DE VIDA
  // ─────────────────────────────────────────────────────────────────────────

  /** Arranca el módulo (lazy init). */
  start() {
    if (this.isStarted) return;
    this._initAudioNodes();
    this.isStarted = true;
    log.info(`${this.id}] Started`);
  }

  /** Detiene y libera todos los nodos de audio. */
  stop() {
    if (!this.isStarted || !this.workletNode) return;
    try {
      sendWorkletMessage(this.workletNode, { type: 'stop' });
      safeDisconnectAll(this.workletNode, this.splitter, this.pitchGain, this.velocityGain, this.gateGain);

      this.workletNode = null;
      this.splitter = null;
      this.pitchGain = null;
      this.velocityGain = null;
      this.gateGain = null;
      this.outputs.length = 0;
      this.isStarted = false;

      log.info(`${this.id}] Stopped`);
    } catch (error) {
      log.error(`${this.id}] Error deteniendo:`, error);
    }
  }

  // ─────────────────────────────────────────────────────────────────────────
  // DORMANCY
  // ─────────────────────────────────────────────────────────────────────────

  /**
   * Callback de cambio de dormancy.
   * Al dormir: silencia las 3 salidas.
   * Al despertar: restaura gains y re-envía parámetros al worklet.
   * @param {boolean} dormant
   * @protected
   */
  _onDormancyChange(dormant) {
    sendWorkletMessage(this.workletNode, { type: 'setDormant', dormant });

    const ctx = this.getAudioCtx();
    if (!ctx) return;

    const rampTime = 0.01;
    const now = ctx.currentTime;

    if (dormant) {
      this._rampGain(this.pitchGain, 0, now, rampTime);
      this._rampGain(this.velocityGain, 0, now, rampTime);
      this._rampGain(this.gateGain, 0, now, rampTime);
    } else {
      // Restaurar pass-through gains
      sinSuavizar(() => {
        this._rampGain(this.pitchGain, 1, now, rampTime);
        this._rampGain(this.velocityGain, 1, now, rampTime);
        this._rampGain(this.gateGain, 1, now, rampTime);
      });

      // Restaurar parámetros del worklet
      this._sendToWorklet('setPitchSpread', this.values.pitchSpread);
      this._sendToWorklet('setVelocityLevel', this.values.velocityLevel);
      this._sendToWorklet('setGateLevel', this.values.gateLevel);
      this._sendToWorklet('setRetrigger', this.values.retrigger);
      // Dormido no se entera de un cambio de Retrigger, y la cuenta de la
      // pulsación depende de él
      this._enviarMemoria();
    }
  }

  // ─────────────────────────────────────────────────────────────────────────
  // HELPERS INTERNOS
  // ─────────────────────────────────────────────────────────────────────────

  /**
   * Envía un mensaje al worklet.
   * @param {string} type - Tipo de mensaje
   * @param {*} value - Valor a enviar
   * @private
   */
  _sendToWorklet(type, value) {
    sendWorkletMessage(this.workletNode, { type, value });
  }

}

