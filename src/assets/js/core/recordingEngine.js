import { createLogger } from '../utils/logger.js';
import { MAX_RECORDING_TRACKS } from '../utils/constants.js';
import { attachProcessorErrorHandler } from '../utils/audio.js';
import { trackEvent as telemetryTrackEvent } from '../utils/telemetry.js';
import {
  loadRecordingTracks, saveRecordingTracks,
  loadRecordingFormat, saveRecordingFormat,
  loadRecordingBitrate, saveRecordingBitrate,
  loadRecordingRouting, saveRecordingRouting
} from '../state/storage.js';

const log = createLogger('RecordingEngine');

/**
 * RecordingEngine - Audio recording system with multi-format export.
 * 
 * Supports two recording modes:
 * - WAV (16-bit PCM): Uses AudioWorklet for multi-track capture (1-12 tracks)
 * - WebM/Opus: Uses native MediaRecorder for stereo capture (efficient, lossy)
 * 
 * Default: WebM/Opus at 192kbps stereo.
 */

/** @type {Object<string, {extension: string, mimeType: string, lossy: boolean, maxTracks: number}>} */
const RECORDING_FORMATS = {
  'wav': { extension: 'wav', mimeType: 'audio/wav', lossy: false, maxTracks: 12 },
  'webm-opus': { extension: 'webm', mimeType: 'audio/webm;codecs=opus', lossy: true, maxTracks: 2 }
};

const DEFAULT_FORMAT = 'webm-opus';
const DEFAULT_BITRATE = 192000; // 192 kbps

export class RecordingEngine {
  /** Lo que se espera a que el worklet confirme la parada antes de guardar sin él (ms) */
  static ESPERA_PARADA = 1500;

  /**
   * @param {import('./engine.js').AudioEngine} audioEngine - The main audio engine
   */
  constructor(audioEngine) {
    this.engine = audioEngine;
    this.isRecording = false;
    this.workletNode = null;
    this.workletReady = false;
    this._workletLoadPromise = null;
    
    // Lo grabado en modo WAV: PCM de 16 bits ya entrelazado, por trozos (ver _handleSamples)
    this._wav = null;
    this._sampleRate = 44100;
    this._arrancando = false;
    // Promesa de la parada en curso, y cómo resolverla cuando el fichero está listo
    this._parada = null;
    this._alAcabar = null;
    
    // MediaRecorder — WebM/Opus mode
    this._mediaRecorder = null;
    this._mediaChunks = [];
    this._mediaStreamDest = null;
    
    // Número de fuentes: 4 stereo (Pan 1-4 L/R, Pan 5-8 L/R) + 8 individuales = 12
    // ORDEN: stereo primero (0-3), luego individuales (4-11)
    this._stereoSourceCount = 4; // Pan 1-4 L, Pan 1-4 R, Pan 5-8 L, Pan 5-8 R
    this._individualOutputCount = audioEngine?.outputChannels || 8;
    this._totalSourceCount = this._stereoSourceCount + this._individualOutputCount;
    
    // Recording configuration
    this._trackCount = this._loadTrackCount();
    this._format = this._loadFormat();
    this._bitrate = this._loadBitrate();
    // Routing matrix: [sourceIndex][trackIndex] = gain (0 or 1)
    // sourceIndex 0-3: stereo buses, sourceIndex 4-11: Out 1-8
    this._routingMatrix = this._loadRoutingMatrix();
    
    // Mixer nodes for routing outputs to tracks
    this._trackMixers = [];
    this._trackMerger = null; // Merger for routing to worklet
    this._outputGains = []; // [busIndex][trackIndex]
    
    // Callbacks
    this.onRecordingStart = null;
    this.onRecordingStop = null;
  }

  /**
   * Load track count from storage or return default
   */
  _loadTrackCount() {
    return loadRecordingTracks(MAX_RECORDING_TRACKS);
  }

  /**
   * Save track count to storage
   */
  _saveTrackCount(count) {
    saveRecordingTracks(count);
  }

  /**
   * Load recording format from storage
   */
  _loadFormat() {
    return loadRecordingFormat(RECORDING_FORMATS);
  }

  /**
   * Save recording format to storage
   */
  _saveFormat(format) {
    saveRecordingFormat(format);
  }

  /**
   * Load bitrate from storage (for lossy formats)
   */
  _loadBitrate() {
    return loadRecordingBitrate();
  }

  /**
   * Save bitrate to storage
   */
  _saveBitrate(bitrate) {
    saveRecordingBitrate(bitrate);
  }

  /**
   * Get current recording format
   */
  get format() {
    return this._format;
  }

  /**
   * Set recording format
   */
  set format(fmt) {
    if (!RECORDING_FORMATS[fmt]) return;
    this._format = fmt;
    this._saveFormat(fmt);
    
    // Si el formato es lossy y tiene más tracks del máximo, ajustar
    const maxTracks = RECORDING_FORMATS[fmt].maxTracks;
    if (this._trackCount > maxTracks) {
      this.trackCount = maxTracks;
    }
  }

  /**
   * Get current bitrate (bps)
   */
  get bitrate() {
    return this._bitrate;
  }

  /**
   * Set bitrate (bps)
   */
  set bitrate(bps) {
    this._bitrate = bps;
    this._saveBitrate(bps);
  }

  /**
   * Get format info object
   */
  get formatInfo() {
    return RECORDING_FORMATS[this._format] || RECORDING_FORMATS[DEFAULT_FORMAT];
  }

  /**
   * Get all available formats
   * @returns {Object}
   */
  static get FORMATS() {
    return RECORDING_FORMATS;
  }

  /**
   * Load routing matrix from storage or create default
   * Default: out1 → track1, out2 → track2, etc.
   */
  _loadRoutingMatrix() {
    return loadRecordingRouting() ?? this._createDefaultRoutingMatrix();
  }

  /**
   * Create default routing matrix.
   * ORDEN: stereo buses primero (0-3), luego individual outputs (4-11).
   * Default: stereo buses L→track0, R→track1. Individual outputs off.
   */
  _createDefaultRoutingMatrix() {
    const matrix = [];
    
    // 4 stereo sources PRIMERO: Pan 1-4 L, Pan 1-4 R, Pan 5-8 L, Pan 5-8 R
    // Default: L channels (0, 2) → track 0, R channels (1, 3) → track 1
    for (let i = 0; i < this._stereoSourceCount; i++) {
      const trackGains = Array(this._trackCount).fill(0);
      const targetTrack = i % 2; // 0, 1, 0, 1
      if (targetTrack < this._trackCount) {
        trackGains[targetTrack] = 1;
      }
      matrix.push(trackGains);
    }
    
    // 8 individual outputs DESPUÉS (default: all off)
    for (let bus = 0; bus < this._individualOutputCount; bus++) {
      matrix.push(Array(this._trackCount).fill(0));
    }
    
    return matrix;
  }

  /**
   * Save routing matrix to storage
   */
  _saveRoutingMatrix() {
    saveRecordingRouting(this._routingMatrix);
  }

  /**
   * Get current track count
   */
  get trackCount() {
    return this._trackCount;
  }

  /**
   * Set track count and update routing matrix
   */
  set trackCount(count) {
    const maxForFormat = this.formatInfo.maxTracks;
    const newCount = Math.max(1, Math.min(Math.min(MAX_RECORDING_TRACKS, maxForFormat), count));
    if (newCount === this._trackCount) return;
    
    this._trackCount = newCount;
    this._saveTrackCount(newCount);
    
    // Adjust routing matrix columns for all sources (12 total)
    for (let source = 0; source < this._totalSourceCount; source++) {
      if (!this._routingMatrix[source]) {
        this._routingMatrix[source] = Array(newCount).fill(0);
        // Default for stereo buses (indices 0-3): L→track0, R→track1
        if (source < this._stereoSourceCount) {
          const targetTrack = source % 2; // 0, 1, 0, 1
          if (targetTrack < newCount) {
            this._routingMatrix[source][targetTrack] = 1;
          }
        }
      } else {
        // Expand or shrink
        while (this._routingMatrix[source].length < newCount) {
          this._routingMatrix[source].push(0);
        }
        this._routingMatrix[source] = this._routingMatrix[source].slice(0, newCount);
      }
    }
    this._saveRoutingMatrix();
    
    // Rebuild audio graph if already initialized
    if (this.workletReady) {
      this._rebuildRoutingGraph();
    }
  }

  /**
   * Get routing matrix
   */
  get routingMatrix() {
    return this._routingMatrix;
  }

  /**
   * Set routing value for a specific output → track connection
   */
  setRouting(busIndex, trackIndex, value) {
    if (!this._routingMatrix[busIndex]) return;
    if (trackIndex < 0 || trackIndex >= this._trackCount) return;
    
    const gain = value ? 1 : 0;
    this._routingMatrix[busIndex][trackIndex] = gain;
    this._saveRoutingMatrix();
    
    // Update live gain if graph exists
    if (this._outputGains[busIndex]?.[trackIndex]) {
      const ctx = this.engine.audioCtx;
      if (ctx) {
        this._outputGains[busIndex][trackIndex].gain.setTargetAtTime(
          gain, ctx.currentTime, 0.01
        );
      }
    }
  }

  /**
   * Get routing value for a specific connection
   */
  getRouting(busIndex, trackIndex) {
    return this._routingMatrix[busIndex]?.[trackIndex] ?? 0;
  }

  /**
   * Load the recording AudioWorklet
   */
  async ensureWorkletReady() {
    if (this.workletReady) return;
    if (this._workletLoadPromise) return this._workletLoadPromise;
    
    const ctx = this.engine.audioCtx;
    if (!ctx) throw new Error('AudioContext not available');
    
    this._workletLoadPromise = (async () => {
      try {
        const n = this._descargas = (this._descargas ?? 0) + 1;
        const ruta = './assets/js/worklets/recordingCapture.worklet.js';
        await ctx.audioWorklet.addModule(n > 1 ? `${ruta}?reintento=${n - 1}` : ruta);
        this.workletReady = true;
        log.info(' Worklet loaded');
      } catch (e) {
        log.error(' Failed to load worklet:', e);
        this._workletLoadPromise = null; // que el siguiente intento vuelva a descargarlo
        throw e;
      }
    })();
    
    return this._workletLoadPromise;
  }

  /**
   * Build the routing graph: outputs → gains → merger → worklet
   */
  async _buildRoutingGraph() {
    const ctx = this.engine.audioCtx;
    if (!ctx) return;
    
    await this.ensureWorkletReady();
    
    this._sampleRate = ctx.sampleRate;
    
    // Clean up existing nodes
    this._cleanupRoutingGraph();
    
    // Create merger for all tracks
    const merger = ctx.createChannelMerger(this._trackCount);
    
    // Create track mixers (one per track, sums all routed outputs)
    this._trackMixers = [];
    for (let track = 0; track < this._trackCount; track++) {
      const mixer = ctx.createGain();
      mixer.gain.value = 1.0;
      mixer.connect(merger, 0, track);
      this._trackMixers.push(mixer);
    }
    
    // Create gain nodes for each output → track connection
    // ORDEN: stereo buses primero (0-3), luego individual outputs (4-11)
    this._outputGains = [];
    
    // 4 stereo bus sources PRIMERO: Pan 1-4 L/R, Pan 5-8 L/R (índices 0-3)
    const stereoSources = [
      this.engine.stereoBuses?.A?.outputL,  // index 0
      this.engine.stereoBuses?.A?.outputR,  // index 1
      this.engine.stereoBuses?.B?.outputL,  // index 2
      this.engine.stereoBuses?.B?.outputR   // index 3
    ];
    
    for (let i = 0; i < stereoSources.length; i++) {
      const sourceNode = stereoSources[i];
      this._outputGains[i] = [];
      
      if (!sourceNode) continue;
      
      for (let track = 0; track < this._trackCount; track++) {
        const gain = ctx.createGain();
        const routingValue = this._routingMatrix[i]?.[track] ?? 0;
        gain.gain.value = routingValue;
        sourceNode.connect(gain);
        gain.connect(this._trackMixers[track]);
        this._outputGains[i][track] = gain;
      }
    }
    
    // 8 individual outputs DESPUÉS (índices 4-11)
    // Lo mismo que sale por los altavoces: tras el switch on/off y el bloqueador de continua
    // Cadena: busInput → VCA → postVca → filters → muteNode → dcBlocker → dcBlockerOut → out
    // (tomado antes del bloqueador, un pulso estrecho se grababa corrido -0,53)
    for (let bus = 0; bus < this._individualOutputCount; bus++) {
      const sourceIndex = this._stereoSourceCount + bus; // 4, 5, 6, 7, 8, 9, 10, 11
      this._outputGains[sourceIndex] = [];
      const busNode = this.engine.outputBuses[bus]?.dcBlockerOut;
      if (!busNode) continue;
      
      for (let track = 0; track < this._trackCount; track++) {
        const gain = ctx.createGain();
        const routingValue = this._routingMatrix[sourceIndex]?.[track] ?? 0;
        gain.gain.value = routingValue;
        busNode.connect(gain);
        gain.connect(this._trackMixers[track]);
        this._outputGains[sourceIndex][track] = gain;
      }
    }
    
    // Store merger for later connection to worklet (when recording starts)
    this._trackMerger = merger;
  }

  /**
   * Rebuild routing graph (when track count changes)
   */
  async _rebuildRoutingGraph() {
    if (this.isRecording) {
      log.warn(' Cannot rebuild while recording');
      return;
    }
    await this._buildRoutingGraph();
  }

  /**
   * Clean up existing routing nodes
   */
  _cleanupRoutingGraph() {
    // Disconnect output gains
    for (const busGains of this._outputGains) {
      if (busGains) {
        for (const gain of busGains) {
          if (gain) gain.disconnect();
        }
      }
    }
    this._outputGains = [];
    
    // Disconnect track mixers
    for (const mixer of this._trackMixers) {
      if (mixer) mixer.disconnect();
    }
    this._trackMixers = [];
    
    // Disconnect merger
    if (this._trackMerger) {
      this._trackMerger.disconnect();
      this._trackMerger = null;
    }
    
    // Disconnect worklet
    if (this.workletNode) {
      this._soltarWorklet();
    }
  }

  /** Suelta el nodo de captura y deja que su procesador se acabe. */
  _soltarWorklet() {
    this.workletNode.disconnect();
    this.workletNode.port.onmessage = null;
    this.workletNode.port.postMessage({ command: 'dispose' });
    this.workletNode = null;
  }

  /**
   * Pasa un bloque a PCM de 16 bits entrelazado. Los trozos llenos van a Blobs, que el
   * navegador puede llevar a disco: en coma flotante y todo en memoria, doce pistas eran
   * más de 2 MB por segundo y el fichero final, otro tanto de golpe.
   */
  _handleSamples(channels) {
    const wav = this._wav;
    if (!wav) return;
    const n = channels[0].length;
    for (let i = 0; i < n; i++) {
      for (let ch = 0; ch < wav.canales; ch++) {
        const v = Math.max(-1, Math.min(1, channels[ch]?.[i] || 0));
        wav.trozo[wav.pos++] = Math.round(v < 0 ? v * 32768 : v * 32767);
      }
      if (wav.pos === wav.trozo.length) this._cerrarTrozo();
    }
    // El tamaño va en 32 bits en la cabecera: al llenarse se guarda, no se estropea
    if (wav.bytes >= wav.maximo && this.isRecording) this.stopRecording();
  }

  _cerrarTrozo() {
    const wav = this._wav;
    if (!wav.pos) return;
    wav.trozos.push(new Blob([wav.trozo.subarray(0, wav.pos)]));
    wav.bytes += wav.pos * 2;
    wav.pos = 0;
  }

  /**
   * Start recording
   */
  async startRecording() {
    log.info(' startRecording() called, isRecording:', this.isRecording, 'format:', this._format);
    if (this.isRecording || this._arrancando) {
      log.warn(' Already recording, ignoring');
      return;
    }
    this._arrancando = true; // arrancar tarda: un segundo toque montaba dos grabadoras
    try {
      await this._parada;
      await this._empezar();
    } finally {
      this._arrancando = false;
    }
  }

  async _empezar() {
    const ctx = this.engine.audioCtx;
    if (!ctx) {
      log.warn(' No AudioContext available');
      return;
    }
    
    // Wait for AudioContext to be running
    if (ctx.state !== 'running') {
      log.info(' Waiting for AudioContext to start...');
      try {
        await ctx.resume();
      } catch (e) {
        log.error(' Could not resume AudioContext:', e);
        return;
      }
    }
    
    if (this._format === 'webm-opus') {
      await this._startMediaRecording(ctx);
    } else {
      await this._startWavRecording(ctx);
    }
  }

  /**
   * Start WAV recording using AudioWorklet pipeline
   */
  async _startWavRecording(ctx) {
    log.info(' Building routing graph...');
    // Build/rebuild routing graph (creates mixers and merger, but NOT worklet)
    await this._buildRoutingGraph();
    
    // NOW create and connect the worklet (only when actually recording)
    await this.ensureWorkletReady();
    
    this.workletNode = new AudioWorkletNode(ctx, 'recording-capture-processor', {
      numberOfInputs: 1,
      numberOfOutputs: 0,
      channelCount: this._trackCount,
      channelCountMode: 'explicit',
      channelInterpretation: 'discrete',
      processorOptions: {
        channelCount: this._trackCount
      }
    });
    attachProcessorErrorHandler(this.workletNode, 'recording-capture-processor');
    
    // Connect merger to worklet
    this._trackMerger.connect(this.workletNode);
    
    // Handle messages from worklet
    this.workletNode.port.onmessage = (event) => {
      // También las que venían de camino al pulsar parar: si no, se perdía el final
      if (event.data.type === 'samples') {
        this._handleSamples(event.data.channels);
      } else if (event.data.type === 'stopped') {
        log.info(' Worklet confirmed stop, finalizing...');
        this._finalizeWavRecording();
      } else {
        log.warn(' Unknown worklet message:', event.data);
      }
    };
    
    // Las pistas quedan fijadas aquí: cambiar los ajustes a media grabación vale para la siguiente
    const canales = this._trackCount;
    this._wav = {
      canales, sampleRate: ctx.sampleRate, trozos: [], bytes: 0, pos: 0,
      trozo: new Int16Array(canales * 65536), maximo: 0xFFFFFFFF - 44 - canales * 65536 * 4
    };
    
    // Start recording
    this.isRecording = true;
    log.info(' Sending start command to worklet...');
    this.workletNode.port.postMessage({ command: 'start' });
    
    if (this.onRecordingStart) this.onRecordingStart();
    log.info(' WAV recording started successfully');
  }

  /**
   * Start WebM/Opus recording using native MediaRecorder
   */
  async _startMediaRecording(ctx) {
    log.info(' Starting MediaRecorder (WebM/Opus)...');
    
    // Build routing graph to get the stereo mix through the merger
    await this._buildRoutingGraph();
    
    // Create a MediaStreamDestination to capture the stereo output
    this._mediaStreamDest = ctx.createMediaStreamDestination();
    this._trackMerger.connect(this._mediaStreamDest);
    
    // Find best supported MIME type
    const mimeType = this._getBestOpusMimeType();
    if (!mimeType) {
      log.error(' No supported WebM/Opus MIME type found');
      this._cleanupMediaRecording();
      throw new Error('WebM/Opus recording not supported in this browser');
    }
    
    // Create MediaRecorder
    const options = { mimeType, audioBitsPerSecond: this._bitrate };
    this._mediaRecorder = new MediaRecorder(this._mediaStreamDest.stream, options);
    this._mediaChunks = [];
    
    this._mediaRecorder.ondataavailable = (e) => {
      if (e.data.size > 0) {
        this._mediaChunks.push(e.data);
      }
    };
    
    this._mediaRecorder.onstop = () => {
      log.info(' MediaRecorder stopped, finalizing...');
      this.isRecording = false;
      this._finalizeMediaRecording();
    };
    
    this._mediaRecorder.onerror = (e) => {
      // Detrás llega siempre onstop, que guarda lo que hubiera
      log.error(' MediaRecorder error:', e.error);
      this.isRecording = false;
    };
    
    // Start recording - request data every second for smooth progress
    this._mediaRecorder.start(1000);
    this.isRecording = true;
    
    if (this.onRecordingStart) this.onRecordingStart();
    log.info(' WebM/Opus recording started successfully');
  }

  /**
   * Find best supported Opus MIME type
   * @returns {string|null}
   */
  _getBestOpusMimeType() {
    const candidates = [
      'audio/webm;codecs=opus',
      'audio/webm',
      'audio/ogg;codecs=opus',
      'audio/mp4' // Safari anterior a 18.4: sin esto, el formato de serie no grababa nada
    ];
    for (const mime of candidates) {
      if (MediaRecorder.isTypeSupported(mime)) {
        log.info(` Using MIME type: ${mime}`);
        return mime;
      }
    }
    return null;
  }

  /**
   * Stop recording and export
   * @returns {Promise<void>} Se cumple cuando el fichero está hecho (o no se pudo)
   */
  stopRecording() {
    log.info(' stopRecording() called, isRecording:', this.isRecording);
    if (!this.isRecording) {
      log.warn(' Not recording, ignoring');
      return this._parada ?? Promise.resolve();
    }
    
    this.isRecording = false;
    this._parada = new Promise(resolver => { this._alAcabar = resolver; });
    
    if (this._mediaRecorder && this._mediaRecorder.state !== 'inactive') {
      // WebM/Opus mode: stop MediaRecorder (triggers onstop → _finalizeMediaRecording)
      log.info(' Stopping MediaRecorder...');
      this._mediaRecorder.stop();
    } else if (this.workletNode) {
      // WAV mode: stop worklet (triggers 'stopped' message → _finalizeWavRecording)
      log.info(' Sending stop command to worklet...');
      this.workletNode.port.postMessage({ command: 'stop' });
      // Con el contexto parado por el sistema el worklet puede no contestar: se guarda igual
      const reloj = setTimeout(() => {
        log.warn(' Worklet did not confirm stop, finalizing anyway');
        this._finalizeWavRecording();
      }, RecordingEngine.ESPERA_PARADA);
      this._parada.then(() => clearTimeout(reloj));
    } else {
      log.error(' No recording mechanism to stop!');
      this._terminar(null);
    }
    return this._parada;
  }

  /** Avisa del resultado y da por acabada la parada. */
  _terminar(filename) {
    if (this.onRecordingStop) this.onRecordingStop(filename);
    this._alAcabar?.();
    this._alAcabar = null;
    this._parada = null;
  }

  /** synthigme-AAAA-MM-DDTHH-MM-SS, en la hora del aparato (antes, en UTC). */
  _nombreFichero(extension, ahora = new Date()) {
    const local = new Date(ahora.getTime() - ahora.getTimezoneOffset() * 60000);
    return `synthigme-${local.toISOString().replace(/[:.]/g, '-').slice(0, 19)}.${extension}`;
  }

  /**
   * Finalize WAV recording and trigger download
   */
  _finalizeWavRecording() {
    log.info(' Finalizing WAV recording...');
    
    // Disconnect and destroy worklet (to free resources)
    if (this.workletNode) this._soltarWorklet();
    
    const wav = this._wav;
    if (!wav) return; // ya guardada
    this._cerrarTrozo();
    this._wav = null;
    
    if (wav.bytes === 0) {
      log.warn(' No audio recorded');
      this._terminar(null);
      return;
    }
    
    try {
      const wavBlob = new Blob([this._cabeceraWAV(wav), ...wav.trozos], { type: 'audio/wav' });
      const filename = this._nombreFichero('wav');
      
      // Notificar ANTES de descargar (en móviles el download puede interferir)
      this._terminar(filename);
      log.info(` Recording saved: ${filename}`);
      
      // Trigger download (con pequeño delay para permitir que el toast se muestre)
      setTimeout(() => this._downloadBlob(wavBlob, filename), 100);
    } catch (err) {
      log.error(' Export failed:', err);
      telemetryTrackEvent('export_fail', { message: err?.message || String(err) });
      this._terminar(null);
    }
  }

  /**
   * Finalize WebM/Opus recording and trigger download
   */
  _finalizeMediaRecording() {
    log.info(' Finalizing WebM/Opus recording...');
    
    if (this._mediaChunks.length === 0) {
      log.warn(' No audio recorded');
      this._cleanupMediaRecording();
      this._terminar(null);
      return;
    }
    
    try {
      const blob = new Blob(this._mediaChunks, { type: this._mediaRecorder?.mimeType || 'audio/webm' });
      
      // Determine extension from actual MIME type
      const mimeType = this._mediaRecorder?.mimeType || '';
      const extension = mimeType.includes('ogg') ? 'ogg' : mimeType.includes('mp4') ? 'm4a' : 'webm';
      
      const filename = this._nombreFichero(extension);
      
      // Cleanup before notifying
      this._cleanupMediaRecording();
      
      // Notificar ANTES de descargar
      this._terminar(filename);
      log.info(` Recording saved: ${filename}`);
      
      // Trigger download
      setTimeout(() => this._downloadBlob(blob, filename), 100);
    } catch (err) {
      log.error(' Export failed:', err);
      telemetryTrackEvent('export_fail', { message: err?.message || String(err) });
      this._cleanupMediaRecording();
      this._terminar(null);
    }
  }

  /**
   * Clean up MediaRecorder resources
   */
  _cleanupMediaRecording() {
    if (this._mediaStreamDest) {
      this._mediaStreamDest.disconnect();
      this._mediaStreamDest = null;
    }
    this._mediaRecorder = null;
    this._mediaChunks = [];
  }

  /**
   * Cabecera de 44 bytes de un WAV PCM de 16 bits
   * @param {{canales: number, sampleRate: number, bytes: number}} wav
   * @returns {ArrayBuffer}
   */
  _cabeceraWAV({ canales: numChannels, sampleRate, bytes: dataSize }) {
    const bitsPerSample = 16;
    const blockAlign = numChannels * bitsPerSample / 8;
    const byteRate = sampleRate * blockAlign;
    const totalSize = 44 + dataSize;
    
    const buffer = new ArrayBuffer(44);
    const view = new DataView(buffer);
    
    // RIFF header
    this._writeString(view, 0, 'RIFF');
    view.setUint32(4, totalSize - 8, true);
    this._writeString(view, 8, 'WAVE');
    
    // fmt chunk
    this._writeString(view, 12, 'fmt ');
    view.setUint32(16, 16, true); // chunk size
    view.setUint16(20, 1, true); // audio format (PCM)
    view.setUint16(22, numChannels, true);
    view.setUint32(24, sampleRate, true);
    view.setUint32(28, byteRate, true);
    view.setUint16(32, blockAlign, true);
    view.setUint16(34, bitsPerSample, true);
    
    // data chunk
    this._writeString(view, 36, 'data');
    view.setUint32(40, dataSize, true);
    
    return buffer;
  }

  /**
   * Write string to DataView
   */
  _writeString(view, offset, string) {
    for (let i = 0; i < string.length; i++) {
      view.setUint8(offset + i, string.charCodeAt(i));
    }
  }

  /**
   * Trigger file download
   */
  _downloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    // Con margen: en un móvil lento, o si pregunta dónde guardarlo, 1 s no bastaba
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  }

  /**
   * Toggle recording state
   */
  async toggle() {
    if (this.isRecording) {
      await this.stopRecording();
    } else {
      await this.startRecording();
    }
  }
}
