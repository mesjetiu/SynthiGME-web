/**
 * Un formador de envolvente del Synthi 100 de Cuenca (planos D100-17 y D100-08, de 1982): el módulo
 * de audio. Todo el circuito está en worklets/envelopeShaper.worklet.js; aquí solo se le ponen las
 * tomas de la matriz y se le mandan los mandos.
 *
 *   panel 5   señal (9 a 11), disparo de señal (12 a 14)              ─┐
 *   panel 6   puerta y Delay, Attack, Decay, Sustain y Release (4-21) ─┴→ worklet ─┬→ envolvente (filas 97-99 del 6)
 *                                                                                 └→ señal (118-120 del 5)
 *
 * @module modules/envelopeShaper
 */

import { Module } from '../core/engine.js';
import { createLogger } from '../utils/logger.js';
import { attachProcessorErrorHandler, sendWorkletMessage, safeDisconnectAll } from '../utils/audio.js';
import { Toma } from '../utils/tomas.js';
import { Mirilla } from '../utils/mirilla.js';
import { envelopeShaperConfig } from '../configs/index.js';

const log = createLogger('EnvelopeShaperModule');

/** Las entradas del worklet, en su orden */
const ENTRADAS = [
  { id: 'signal', label: 'Signal In' },
  { id: 'trigger', label: 'Trigger In' },
  { id: 'key', label: 'Key CV' },
  { id: 'delay', label: 'Delay CV' },
  { id: 'attack', label: 'Attack CV' },
  { id: 'decay', label: 'Decay CV' },
  { id: 'sustain', label: 'Sustain CV' },
  { id: 'release', label: 'Release CV' }
];

export class EnvelopeShaperModule extends Module {

  /**
   * @param {Object} engine - Instancia del AudioEngine
   * @param {string} id - Identificador único del módulo
   */
  constructor(engine, id) {
    super(engine, id, 'Envelope Shaper');

    // Nodos de audio
    this.workletNode = null;
    this.entradas = {};           // una Toma por entrada de la matriz
    this.envGain = null;          // Salida de envolvente
    this.audioGain = null;        // Salida de señal
    this._keepaliveGain = null;   // Conexión silenciosa al destination (mantiene process() vivo)

    // Lo llama el piloto: encendido mientras la puerta está abierta
    this.onActiveChange = null;
    // Por dónde va la envolvente, mientras un rótulo la enseña
    this.mirilla = new Mirilla();

    // Gate manual (botón en panel)
    this._manualGateActive = false;

    // Valores actuales de los diales
    this.values = {
      mode: 2,          // GATED
      delay: 0,
      attack: 0,
      decay: 5,
      sustain: 7,
      release: 3,
      envelopeLevel: 5,
      signalLevel: 0
    };

    this.isStarted = false;
  }

  // ─────────────────────────────────────────────────────────────────────────
  // INICIALIZACIÓN DE AUDIO
  // ─────────────────────────────────────────────────────────────────────────

  _initAudioNodes() {
    const ctx = this.getAudioCtx();
    if (!ctx || this.workletNode) return;

    try {
      this.workletNode = new AudioWorkletNode(ctx, 'envelope-shaper', {
        numberOfInputs: ENTRADAS.length,
        numberOfOutputs: 2,
        outputChannelCount: [1, 1],
        channelCount: 1,
        channelCountMode: 'explicit',
        processorOptions: {
          circuito: envelopeShaperConfig.circuito,
          logBase: envelopeShaperConfig.signalLevelCurve.logBase,
          ramps: envelopeShaperConfig.ramps
        }
      });
      attachProcessorErrorHandler(this.workletNode, 'envelope-shaper');

      // Escuchar mensajes del worklet (estado de actividad para LED)
      this.workletNode.port.onmessage = (e) => {
        const msg = e.data;
        if (msg?.type === 'active' && this.onActiveChange) {
          this.onActiveChange(msg.value);
        }
      };

      this.mirilla.enchufar(ctx, this.workletNode);

      // Las tomas de la matriz
      ENTRADAS.forEach(({ id }, i) => {
        this.entradas[id] = new Toma(this.workletNode, i);
      });
      this.envGain = ctx.createGain();
      this.envGain.gain.value = 1;
      this.workletNode.connect(this.envGain, 0);
      this.audioGain = ctx.createGain();
      this.audioGain.gain.value = 1;
      this.workletNode.connect(this.audioGain, 1);

      // Sin pines también late, mientras tenga algo que hacer: el pulsador y Free Run encienden
      // el piloto sin que nadie la escuche
      this._keepaliveGain = this._mantenerVivo(this.workletNode, { pregunta: true });

      // Registrar salidas para el sistema de ruteo
      this.outputs.push(
        { id: 'envelope', kind: 'envelopeShaper', node: this.envGain, label: 'Envelope CV' },
        { id: 'audio',    kind: 'envelopeShaper', node: this.audioGain, label: 'Envelope Audio' }
      );

      // Registrar entradas
      for (const { id, label } of ENTRADAS) {
        this.inputs.push({ id, kind: 'envelopeShaper', node: this.entradas[id], label });
      }

      // Aplicar valores actuales al worklet
      this._sendToWorklet('setMode', this.values.mode);
      this._sendToWorklet('setDelay', this.values.delay);
      this._sendToWorklet('setAttack', this.values.attack);
      this._sendToWorklet('setDecay', this.values.decay);
      this._sendToWorklet('setSustain', this.values.sustain);
      this._sendToWorklet('setRelease', this.values.release);
      this._sendToWorklet('setEnvelopeLevel', this.values.envelopeLevel);
      this._sendToWorklet('setSignalLevel', this.values.signalLevel);
      this._sendToWorklet('gate', this._manualGateActive);

      log.info(`${this.id}] Audio nodes initialized`);

    } catch (error) {
      log.error(`${this.id}] Error inicializando nodos:`, error);
    }
  }

  // ─────────────────────────────────────────────────────────────────────────
  // CONTROL DE PARÁMETROS
  // ─────────────────────────────────────────────────────────────────────────

  setMode(value) {
    this.values.mode = Math.max(0, Math.min(4, Math.round(value)));
    this._sendToWorklet('setMode', this.values.mode);
  }

  setDelay(value) {
    this.values.delay = Math.max(0, Math.min(10, value));
    this._sendToWorklet('setDelay', this.values.delay);
  }

  setAttack(value) {
    this.values.attack = Math.max(0, Math.min(10, value));
    this._sendToWorklet('setAttack', this.values.attack);
  }

  setDecay(value) {
    this.values.decay = Math.max(0, Math.min(10, value));
    this._sendToWorklet('setDecay', this.values.decay);
  }

  setSustain(value) {
    this.values.sustain = Math.max(0, Math.min(10, value));
    this._sendToWorklet('setSustain', this.values.sustain);
  }

  setRelease(value) {
    this.values.release = Math.max(0, Math.min(10, value));
    this._sendToWorklet('setRelease', this.values.release);
  }

  setEnvelopeLevel(value) {
    this.values.envelopeLevel = Math.max(-5, Math.min(5, value));
    this._sendToWorklet('setEnvelopeLevel', this.values.envelopeLevel);
  }

  setSignalLevel(value) {
    this.values.signalLevel = Math.max(0, Math.min(10, value));
    this._sendToWorklet('setSignalLevel', this.values.signalLevel);
  }

  setGate(active) {
    this._manualGateActive = !!active;
    this._sendToWorklet('gate', active);
  }

  /** Solo el sonido del pulsador, dentro de `aSuHora` (utils/aSuHora.js). */
  sonarGate(active) { this._sendToWorklet('gate', active); }

  // ─────────────────────────────────────────────────────────────────────────
  // GETTERS
  // ─────────────────────────────────────────────────────────────────────────

  getEnvelopeNode() {
    if (!this.envGain) this._initAudioNodes();
    return this.envGain;
  }

  getAudioNode() {
    if (!this.audioGain) this._initAudioNodes();
    return this.audioGain;
  }

  getOutputNode(outputId) {
    switch (outputId) {
      case 'envelope': return this.getEnvelopeNode();
      case 'audio':    return this.getAudioNode();
      default:         return null;
    }
  }

  /** @param {'signal'|'trigger'|'key'|'delay'|'attack'|'decay'|'sustain'|'release'} inputId */
  getInputNode(inputId) {
    if (!this.workletNode) this._initAudioNodes();
    return this.entradas[inputId] ?? null;
  }

  getMode()          { return this.values.mode; }
  getDelay()         { return this.values.delay; }
  getAttack()        { return this.values.attack; }
  getDecay()         { return this.values.decay; }
  getSustain()       { return this.values.sustain; }
  getRelease()       { return this.values.release; }
  getEnvelopeLevel() { return this.values.envelopeLevel; }
  getSignalLevel()   { return this.values.signalLevel; }

  // ─────────────────────────────────────────────────────────────────────────
  // CICLO DE VIDA
  // ─────────────────────────────────────────────────────────────────────────

  start() {
    if (this.isStarted) return;
    this._initAudioNodes();
    if (!this.workletNode) return; // AudioContext no disponible aún
    this.isStarted = true;
    log.info(`${this.id}] Started`);
  }

  stop() {
    if (!this.isStarted || !this.workletNode) return;
    try {
      this.mirilla.desenchufar();
      sendWorkletMessage(this.workletNode, { type: 'stop' });
      safeDisconnectAll(this.workletNode, this.envGain, this.audioGain, this._keepaliveGain);

      this.workletNode = null;
      this.envGain = null;
      this.audioGain = null;
      this.entradas = {};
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
  // HELPERS
  // ─────────────────────────────────────────────────────────────────────────

  _sendToWorklet(type, value) {
    sendWorkletMessage(this.workletNode, { type, value });
  }
}
