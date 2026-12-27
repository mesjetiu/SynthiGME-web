// Núcleo de audio: contexto WebAudio y clase base Module para el resto del sistema
import { createLogger } from '../utils/logger.js';
import { STORAGE_KEYS } from '../utils/constants.js';
import { attachProcessorErrorHandler, estaParado, reanudar } from '../utils/audio.js';
import { Latido, mantenerVivo } from '../utils/latido.js';
import { isEncendido } from '../utils/corriente.js';
import { trackEvent as telemetryTrackEvent } from '../utils/telemetry.js';
import { outputChannelConfig } from '../configs/index.js';
import { vcaGainToVoltage } from '../utils/voltageConstants.js';

const log = createLogger('AudioEngine');

// ─────────────────────────────────────────────────────────────────────────────
// CONSTANTES DE AUDIO
// ─────────────────────────────────────────────────────────────────────────────
// Valores centralizados para evitar "magic numbers" dispersos en el código.
// ─────────────────────────────────────────────────────────────────────────────
export const AUDIO_CONSTANTS = {
  /** Tiempo de rampa por defecto para cambios de parámetros (30ms, evita clicks) */
  DEFAULT_RAMP_TIME: 0.03,
  /** Tiempo de rampa lento para faders y controles de volumen (60ms) */
  SLOW_RAMP_TIME: 0.06,
  /** Tiempo de rampa rápido para modulaciones (10ms) */
  FAST_RAMP_TIME: 0.01
};

/**
 * Helper para actualizar un AudioParam con rampa suave.
 * Evita clicks cancelando valores programados y usando setTargetAtTime.
 * 
 * @param {AudioParam} param - El parámetro a actualizar
 * @param {number} value - El nuevo valor objetivo
 * @param {AudioContext} ctx - El contexto de audio (para obtener currentTime)
 * @param {Object} [options] - Opciones de rampa
 * @param {number} [options.ramp=0.03] - Tiempo de rampa en segundos
 */
export function setParamSmooth(param, value, ctx, { ramp = AUDIO_CONSTANTS.DEFAULT_RAMP_TIME } = {}) {
  if (!param || !ctx) return;
  // setTargetAtTime sin cancelScheduledValues: el nuevo target reemplaza
  // naturalmente al anterior. Evita IPC costoso en Firefox (~60x/s durante drag).
  param.setTargetAtTime(value, ctx.currentTime, ramp);
}

/** Envíos a equipo externo del panel 2 (D100-10 W1: NODE 1-4) */
export const TREATMENT_SEND_COUNT = 4;

export class AudioEngine {
  /** Reintentos al descargar un worklet: pausas entre intentos y plazo de cada uno (ms) */
  static WORKLET_REINTENTOS = { ESPERAS: [500, 1500, 4000], PLAZO: 12000 };

  constructor(options = {}) {
    const { outputChannels = 8 } = options;
    this.audioCtx = null;
    this.modules = [];
    this.isRunning = false;
    this.muted = false;
    this.masterBaseGain = 1.0;
    this.workletReady = false;
    this._workletLoadPromise = null;
    /** Descargas de los worklets en el contexto actual: ruta → { lista, intentos } */
    this._workletDescargas = new Map();
    this._workletsReadyCallbacks = [];

    // ─────────────────────────────────────────────────────────────────────────
    // DSP (AUDIO ENGINE ON/OFF)
    // ─────────────────────────────────────────────────────────────────────────
    // dspEnabled: si es false, start() es no-op y el audio no se inicializa.
    // Se lee de localStorage al arrancar; se puede cambiar en vivo con
    // suspendDSP() / resumeDSP().
    // ─────────────────────────────────────────────────────────────────────────
    const hasLS = typeof localStorage !== 'undefined';
    const savedDsp = hasLS ? localStorage.getItem(STORAGE_KEYS.DSP_ENABLED) : null;
    // Por defecto el DSP está habilitado (comportamiento histórico)
    this.dspEnabled = savedDsp === null ? true : savedDsp === 'true';

    // ─────────────────────────────────────────────────────────────────────────
    // CONFIGURACIÓN DE CANALES
    // ─────────────────────────────────────────────────────────────────────────
    // outputChannels: número de salidas lógicas del sintetizador (buses)
    // physicalChannels: número de canales físicos del dispositivo (detectado)
    // outputRouting: matriz de ruteo [busIndex][channelIndex] = gain (0.0-1.0)
    // ─────────────────────────────────────────────────────────────────────────
    this.outputChannels = outputChannels;
    this.physicalChannels = 2; // Por defecto estéreo, se actualiza al detectar dispositivo
    this.physicalChannelLabels = ['L', 'R']; // Etiquetas de canales físicos
    this.topeDeCanales = Infinity; // Los que se le creen a la tarjeta
    this.outputLevels = Array.from({ length: this.outputChannels }, () => 0.0);
    this.outputPans = Array.from({ length: this.outputChannels }, () => 0.0);
    // Filtro, en la escala del dial: -5 paso bajo, +5 paso alto
    this.outputFilters = Array.from({ length: this.outputChannels }, () => 0.0);
    // Estado de mute por canal (false = activo, true = muteado)
    this.outputMutes = Array.from({ length: this.outputChannels }, () => false);
    this.outputBuses = [];
    
    // ───────────────────────────────────────────────────────────────────────────
    // STEREO BUSES: Mezclas estéreo con panning
    // ───────────────────────────────────────────────────────────────────────────
    // Dos buses estéreo que mezclan los 8 canales con panning:
    //   - Pan 1-4 (stereoBusA): Mezcla Out 1-4 con sus pans respectivos
    //   - Pan 5-8 (stereoBusB): Mezcla Out 5-8 con sus pans respectivos
    // 
    // Arquitectura por bus estéreo:
    //   channelNode de Out N, salidas 2 y 3 → outputL / outputR → channelGains → masterGains
    // El panorama lo hace el worklet del canal; outputL y outputR suman y topan.
    // 
    // Por defecto ambos buses van a salida física 0,1 (L/R), sumándose.
    // Total de canales disponibles para grabación: 12
    //   - 8 individuales (Out 1-8)
    //   - 4 estéreo (Pan 1-4 L/R, Pan 5-8 L/R)
    // ───────────────────────────────────────────────────────────────────────────
    this.stereoBuses = {
      A: { outputL: null, outputR: null, channels: [0, 1, 2, 3] },
      B: { outputL: null, outputR: null, channels: [4, 5, 6, 7] }
    };
    // Array de 4 salidas de stereo bus, cada una con sus channelGains
    // [0]=Pan1-4L, [1]=Pan1-4R, [2]=Pan5-8L, [3]=Pan5-8R
    this.stereoBusOutputs = [];
    
    // Matriz de routing para stereo buses: [rowIdx][chIdx] = ganancia
    // Se inicializa en _createStereoBuses con el número real de canales
    this._stereoBusRoutingMatrix = null;
    
    // Matriz de ruteo multicanal: [busIndex] = array de ganancias por canal físico
    // Se inicializa en _initOutputRouting() con el número real de canales
    this._outputRoutingMatrix = null;

    // Envíos a equipo externo (panel 2, D100-10): 4 salidas más, cada una con
    // sus channelGains hacia los canales físicos. Por defecto, sin rutear.
    // [i] = { input: GainNode, channelGains: GainNode[] }
    this.treatmentSendOutputs = [];
    this._treatmentSendRoutingMatrix = null;
    
    // Callbacks para notificar cambios de configuración de canales
    this._onPhysicalChannelsChange = null;
    this._onOutputDeviceChange = null;

    this.masterL = null;
    this.masterR = null;
    this.merger = null;
  }

  /**
   * Inicia el motor de audio.
   * @param {Object} [options] - Opciones de inicio
   * @param {AudioContext} [options.audioContext] - AudioContext externo (para tests)
   * @param {string} [options.latencyHint='interactive'] - Hint de latencia: 'interactive', 'balanced', 'playback'
   */
  start(options = {}) {
    // Si DSP está deshabilitado, no crear AudioContext
    if (!this.dspEnabled) {
      log.info('DSP disabled, skipping AudioContext creation');
      return;
    }
    
    if (this.audioCtx) {
      // Si ya existe el contexto, no intentar resume automático.
      // El resume se hará cuando haya un gesto del usuario.
      // Esto evita el warning "AudioContext was not allowed to start"
      return;
    }
    
    // Permitir inyección de AudioContext para testing
    let ctx;
    if (options.audioContext) {
      ctx = options.audioContext;
    } else {
      let latencyHint = options.latencyHint || 'interactive';
      // Convertir valores numéricos de string a número
      if (!isNaN(parseFloat(latencyHint))) {
        latencyHint = parseFloat(latencyHint);
      }
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      ctx = new AudioContextClass({ latencyHint });
      log.info(`AudioContext created with latencyHint: ${typeof latencyHint === 'number' ? latencyHint + 's' : '"' + latencyHint + '"'}, baseLatency: ${ctx.baseLatency?.toFixed(3) || 'N/A'}s`);
    }
    this.audioCtx = ctx;

    // Cargar AudioWorklet para osciladores con fase coherente
    this._loadWorklet();

    // ─────────────────────────────────────────────────────────────────────────
    // INICIALIZACIÓN MULTICANAL
    // ─────────────────────────────────────────────────────────────────────────
    // Tantas salidas como canales da la tarjeta. En Linux el navegador dice los del formato por
    // defecto del servidor de sonido, no los de la tarjeta: de fábrica, 2 (MULTICANAL-WEB.md).
    // ─────────────────────────────────────────────────────────────────────────
    const initialChannels = this._canalesDeLaTarjeta();
    this.physicalChannels = initialChannels;
    this.physicalChannelLabels = this._generateChannelLabels(initialChannels);
    log.info(`Initial physical channels: ${initialChannels}`);

    // Crear nodos master para cada canal físico
    this.masterGains = [];
    for (let ch = 0; ch < initialChannels; ch++) {
      const gain = ctx.createGain();
      gain.gain.value = this._nivelMaestro();
      this.masterGains.push(gain);
    }
    
    // Referencias legacy para compatibilidad con código existente
    this.masterL = this.masterGains[0] || null;
    this.masterR = this.masterGains[1] || null;

    // Inicializar matriz de ruteo si no existe
    this._initOutputRoutingMatrix(initialChannels);

    // Los ocho canales. El circuito entero de cada uno (VCA, filtro, silencio, topes, acoplo y
    // panorama) va en un solo worklet, `channelNode`, que se pone cuando sus módulos han llegado
    // (_initChannelNodes). Estos nodos son los enchufes, que existen desde el principio:
    //
    //   matriz → input → [channelNode] ─┬─ 0 → postVcaNode → de vuelta a la matriz
    //            control (entrada 1) ───┘├─ 1 → outputNode → channelGains → masterGains
    //                                    └─ 2 y 3 → el sumador de su grupo de panorama
    this.outputBuses = [];
    for (let i = 0; i < this.outputChannels; i += 1) {
      const outputNode = ctx.createGain();
      const channelGains = [];
      for (let ch = 0; ch < initialChannels; ch++) {
        const gainNode = ctx.createGain();
        gainNode.gain.value = this._outputRoutingMatrix[i]?.[ch] ?? 0;
        outputNode.connect(gainNode);
        gainNode.connect(this.masterGains[ch]);
        channelGains.push(gainNode);
      }

      const busIndex = i;
      const bus = {
        input: ctx.createGain(),
        postVcaNode: ctx.createGain(),
        outputNode,
        channelNode: null,
        /** Lo que une el worklet con lo que tira de él; al dormir se separa (utils/latido.js) */
        latido: null,
        channelGains,
        _isDormant: false,
        /**
         * Sin nada conectado, el canal se desenchufa de su worklet; y cuando este ha soltado lo
         * que guardaban sus condensadores, se aparta entero.
         * @param {boolean} dormant
         */
        setDormant: (dormant) => {
          if (bus._isDormant === dormant) return;
          bus._isDormant = dormant;
          if (bus.channelNode) {
            if (dormant) {
              bus.input.disconnect(bus.channelNode);
              bus.latido?.dormir();
            } else {
              bus.latido?.despertar();
              bus.input.connect(bus.channelNode, 0, 0);
            }
          }
          console.log(`[Dormancy] Output Bus ${busIndex + 1}: ${dormant ? 'DORMANT (disconnected)' : 'ACTIVE (reconnected)'}`);
        }
      };
      this.outputBuses.push(bus);
    }
    
    // Crear stereo buses (Pan 1-4, Pan 5-8)
    this._createStereoBuses(ctx, initialChannels);

    // Salidas de los envíos a equipo externo (Send 1-4)
    this._createTreatmentSendOutputs(ctx, initialChannels);

    // Crear merger multicanal y conectar masters
    this.merger = ctx.createChannelMerger(initialChannels);
    this.masterGains.forEach((gain, ch) => {
      gain.connect(this.merger, 0, ch);
    });
    this._conectarAlDestino();

    for (const m of this.modules) {
      if (m.start) m.start();
    }
    this.isRunning = true;
  }

  /**
   * Canales de la tarjeta de ahora. Con una sola salida (unos auriculares en modo llamada) se
   * montan dos igual, y el navegador los junta.
   * @returns {number}
   * @private
   */
  _canalesDeLaTarjeta() {
    return Math.max(2, Math.min(this.audioCtx.destination.maxChannelCount || 2, this.topeDeCanales));
  }

  /**
   * Conecta la salida al destino y le pide tantos canales como se han montado. De serie el
   * destino vale 2, y el navegador mezclaba en estéreo todo lo demás.
   * @private
   */
  _conectarAlDestino() {
    const { destination } = this.audioCtx;
    try {
      destination.channelCount = Math.min(this.physicalChannels, destination.maxChannelCount || 2);
      // Cada canal a su toma, sin las mezclas de cine; en estéreo, la de siempre
      destination.channelInterpretation = this.physicalChannels > 2 ? 'discrete' : 'speakers';
    } catch (e) {
      log.warn(`La tarjeta no admite ${this.physicalChannels} canales:`, e);
    }
    this.merger.connect(destination);
  }

  /**
   * Inicializa la matriz de ruteo multicanal con valores por defecto.
   * Por defecto: todo a 0 (el audio fluye por stereo buses, no por routing directo).
   * 
   * @param {number} channelCount - Número de canales físicos
   */
  _initOutputRoutingMatrix(channelCount) {
    if (this._outputRoutingMatrix) return; // Ya inicializada
    
    this._outputRoutingMatrix = [];
    for (let bus = 0; bus < this.outputChannels; bus++) {
      // Por defecto: todo a 0 (el audio fluye por stereo buses, no por routing directo)
      const channelGains = Array(channelCount).fill(0);
      this._outputRoutingMatrix.push(channelGains);
    }
  }

  /**
   * Pone el fader de un canal.
   * @param {number} busIndex - Índice del bus (0-7)
   * @param {number} value - Ganancia respecto al fader a tope (0-1)
   * @param {{ramp?: number}} [options] - Constante de tiempo con que llega (s)
   */
  setOutputLevel(busIndex, value, { ramp = AUDIO_CONSTANTS.DEFAULT_RAMP_TIME } = {}) {
    if (busIndex < 0 || busIndex >= this.outputChannels) return;
    this.outputLevels[busIndex] = value;
    this._ponerMando(busIndex, 'fader', vcaGainToVoltage(value), ramp);
  }

  /**
   * Lleva un mando al worklet del canal. Si aún no está, lo recogerá al nacer.
   * @param {number} busIndex
   * @param {'fader'|'filtro'|'abierto'|'pan'} nombre
   * @param {number} valor
   * @param {number} ramp - s
   * @private
   */
  _ponerMando(busIndex, nombre, valor, ramp) {
    const bus = this.outputBuses[busIndex];
    const param = bus?.channelNode?.parameters.get(nombre);
    if (!param) return;
    if (bus.latido && !bus.latido.late) {
      // Apartado, el navegador no mueve la rampa: la haría al despertar, y se oiría
      const ahora = this.audioCtx.currentTime;
      param.cancelScheduledValues(ahora);
      param.setValueAtTime(valor, ahora);
      return;
    }
    setParamSmooth(param, valor, this.audioCtx, { ramp });
  }

  getOutputLevel(busIndex) {
    return this.outputLevels[busIndex] ?? 0.0;
  }

  /**
   * Conecta una fuente a la columna de control de un canal (CONTROL NODE, D100-08 C1): se suma a
   * la tensión del fader muestra a muestra, así que con un control de audio hay AM.
   *
   * @param {number} busIndex - Índice del bus (0-7)
   * @param {AudioNode} sourceNode
   * @returns {boolean} false si el worklet del canal no está
   */
  connectOutputLevelCV(busIndex, sourceNode) {
    const canal = this.outputBuses[busIndex]?.channelNode;
    if (!canal) {
      log.warn('Worklets not ready for audio-rate CV. Call ensureWorkletReady() first.');
      return false;
    }
    sourceNode.connect(canal, 0, 1);
    return true;
  }

  /**
   * Desconecta una fuente de la columna de control de un canal.
   *
   * @param {number} busIndex - Índice del bus (0-7)
   * @param {AudioNode} sourceNode
   * @returns {boolean} true si estaba y se ha desconectado
   */
  disconnectOutputLevelCV(busIndex, sourceNode) {
    const canal = this.outputBuses[busIndex]?.channelNode;
    if (!canal || !sourceNode) return false;
    try {
      sourceNode.disconnect(canal);
      return true;
    } catch (err) {
      log.warn(`Disconnect CV failed for bus ${busIndex}:`, err);
      return false;
    }
  }

  /**
   * Mutea o desmutea un canal de salida.
   * 
   * @param {number} busIndex - Índice del bus (0-7)
   * @param {boolean} muted - true para mutear, false para activar
   * @param {Object} [options] - Opciones
   * @param {number} [options.ramp] - Tiempo de transición en segundos
   */
  setOutputMute(busIndex, muted, { ramp = AUDIO_CONSTANTS.DEFAULT_RAMP_TIME } = {}) {
    if (busIndex < 0 || busIndex >= this.outputChannels) return;
    this.outputMutes[busIndex] = muted;
    
    // El interruptor pone a masa el nudo de después del filtro: lo que vuelve a la matriz sigue
    this._ponerMando(busIndex, 'abierto', muted ? 0 : 1, ramp);
  }

  /**
   * Obtiene el estado de mute de un canal.
   * @param {number} busIndex - Índice del bus (0-7)
   * @returns {boolean} true si está muteado
   */
  getOutputMute(busIndex) {
    return this.outputMutes[busIndex] ?? false;
  }

  /**
   * Pone el filtro de una salida.
   *
   * @param {number} busIndex - Índice del bus (0-based)
   * @param {number} value - En la escala del dial: de -5 (paso bajo) a +5 (paso alto)
   * @param {{ramp?: number}} [options]
   */
  setOutputFilter(busIndex, value, { ramp = AUDIO_CONSTANTS.DEFAULT_RAMP_TIME } = {}) {
    if (busIndex < 0 || busIndex >= this.outputChannels) return;
    this.outputFilters[busIndex] = Math.max(-5, Math.min(5, value));
    this._ponerMando(busIndex, 'filtro', this.outputFilters[busIndex] / 5, ramp);
  }

  /**
   * Obtiene el valor actual del filtro de una salida.
   * @param {number} busIndex - Índice del bus (0-based)
   * @returns {number} Valor del dial (-5 a +5)
   */
  getOutputFilter(busIndex) {
    return this.outputFilters[busIndex] ?? 0.0;
  }

  // ───────────────────────────────────────────────────────────────────────────
  // STEREO BUSES: Pan 1-4 y Pan 5-8
  // ───────────────────────────────────────────────────────────────────────────

  /**
   * Crea los stereo buses (Pan 1-4 y Pan 5-8).
   * Cada stereo bus mezcla 4 canales con sus respectivos pans.
   * 
   * @param {AudioContext} ctx - Contexto de audio
   * @param {number} channelCount - Número de canales físicos
   * @private
   */
  _createStereoBuses(ctx, channelCount) {
    // Inicializar matriz de routing para stereo buses (4 filas x N canales)
    // Por defecto: todo a 0 (se aplicará routing desde el modal)
    this._stereoBusRoutingMatrix = Array.from({ length: 4 }, () =>
      Array(channelCount).fill(0)
    );
    
    // Limpiar array de salidas
    this.stereoBusOutputs = [];
    
    // Crear nodos sumadores para cada stereo bus
    for (const busId of ['A', 'B']) {
      const stereoBus = this.stereoBuses[busId];
      const rowOffset = busId === 'A' ? 0 : 2; // A: rows 0,1, B: rows 2,3
      
      // Los sumadores de la placa de panorama (D100-20 C1): suman los cuatro canales y topan a
      // ±10 V, que es el 1 de la página: una recta de dos puntos hace las dos cosas
      stereoBus.outputL = ctx.createWaveShaper();
      stereoBus.outputL.curve = new Float32Array([-1, 1]);
      stereoBus.outputR = ctx.createWaveShaper();
      stereoBus.outputR.curve = new Float32Array([-1, 1]);
      // Los canales entran por una ganancia y no en la recta: en Chromium, unir o separar uno de una
      // curva hace saltar el sonido de los demás (un escalón de más del 30 %)
      stereoBus.sumaL = ctx.createGain();
      stereoBus.sumaL.connect(stereoBus.outputL);
      stereoBus.sumaR = ctx.createGain();
      stereoBus.sumaR.connect(stereoBus.outputR);
      
      // Crear channelGains para L (conecta outputL a masterGains)
      const channelGainsL = [];
      for (let ch = 0; ch < channelCount; ch++) {
        const gainNode = ctx.createGain();
        gainNode.gain.value = this._stereoBusRoutingMatrix[rowOffset][ch];
        stereoBus.outputL.connect(gainNode);
        gainNode.connect(this.masterGains[ch]);
        channelGainsL.push(gainNode);
      }
      
      // Crear channelGains para R (conecta outputR a masterGains)
      const channelGainsR = [];
      for (let ch = 0; ch < channelCount; ch++) {
        const gainNode = ctx.createGain();
        gainNode.gain.value = this._stereoBusRoutingMatrix[rowOffset + 1][ch];
        stereoBus.outputR.connect(gainNode);
        gainNode.connect(this.masterGains[ch]);
        channelGainsR.push(gainNode);
      }
      
      // Guardar referencias
      stereoBus.channelGainsL = channelGainsL;
      stereoBus.channelGainsR = channelGainsR;
      
      // Añadir al array de salidas en orden: [0]=Pan1-4L, [1]=Pan1-4R, [2]=Pan5-8L, [3]=Pan5-8R
      this.stereoBusOutputs.push({
        output: stereoBus.outputL,
        channelGains: channelGainsL,
        busId,
        side: 'L'
      });
      this.stereoBusOutputs.push({
        output: stereoBus.outputR,
        channelGains: channelGainsR,
        busId,
        side: 'R'
      });
    }
  }

  /**
   * Configura el routing de una fila de stereo bus a canales físicos.
   * 
   * @param {number} rowIdx - Índice de fila (0=Pan1-4L, 1=Pan1-4R, 2=Pan5-8L, 3=Pan5-8R)
   * @param {number[]} channelGains - Array de ganancias para cada canal físico (0.0 o 1.0)
   */
  setStereoBusRouting(rowIdx, channelGains) {
    if (rowIdx < 0 || rowIdx >= 4) return;
    if (!Array.isArray(channelGains)) return;
    
    const stereoBusOutput = this.stereoBusOutputs[rowIdx];
    if (!stereoBusOutput) return;
    
    const ctx = this.audioCtx;
    
    // Aplicar ganancias a cada channelGain
    channelGains.forEach((gain, ch) => {
      // Guardar en matriz de routing
      if (this._stereoBusRoutingMatrix?.[rowIdx]) {
        this._stereoBusRoutingMatrix[rowIdx][ch] = gain;
      }
      
      // Aplicar al nodo de ganancia si existe
      const gainNode = stereoBusOutput.channelGains?.[ch];
      if (gainNode && ctx) {
        setParamSmooth(gainNode.gain, gain, ctx);
      }
    });
    
    log.debug(`Stereo bus routing row ${rowIdx}: ${channelGains.map(g => g ? 1 : 0).join(',')}`);
  }

  // ───────────────────────────────────────────────────────────────────────────
  // ENVÍOS A EQUIPO EXTERNO (Send 1-4, panel 2)
  // ───────────────────────────────────────────────────────────────────────────
  // El «Cannon plug» de cada envío sale por los canales físicos que se elijan
  // en Ajustes de Audio. Acoplado en continua, como en el plano (D100-10:
  // «control signals may also be sent»): no pasa por el DC blocker de los
  // Output Channels.

  /**
   * Crea las 4 salidas de los envíos y sus channelGains (todo a 0).
   * @param {AudioContext} ctx
   * @param {number} channelCount - Número de canales físicos
   * @private
   */
  _createTreatmentSendOutputs(ctx, channelCount) {
    this._treatmentSendRoutingMatrix = Array.from({ length: TREATMENT_SEND_COUNT }, (_, i) =>
      Array.from({ length: channelCount }, (_, ch) => this._treatmentSendRoutingMatrix?.[i]?.[ch] ?? 0)
    );
    this.treatmentSendOutputs = [];
    for (let i = 0; i < TREATMENT_SEND_COUNT; i++) {
      const input = ctx.createGain();
      input.gain.value = 1.0;
      this.treatmentSendOutputs.push({ input, channelGains: [] });
    }
    this._rebuildTreatmentSendConnections(channelCount);
  }

  /**
   * Reconecta los envíos a los masterGains actuales (cambio de canales).
   * @param {number} channelCount
   * @private
   */
  _rebuildTreatmentSendConnections(channelCount) {
    const ctx = this.audioCtx;
    if (!ctx || !this.treatmentSendOutputs?.length) return;
    this._treatmentSendRoutingMatrix = Array.from({ length: TREATMENT_SEND_COUNT }, (_, i) =>
      Array.from({ length: channelCount }, (_, ch) => this._treatmentSendRoutingMatrix?.[i]?.[ch] ?? 0)
    );
    this.treatmentSendOutputs.forEach((send, i) => {
      send.channelGains.forEach(g => g?.disconnect());
      send.channelGains = [];
      for (let ch = 0; ch < channelCount; ch++) {
        const gainNode = ctx.createGain();
        gainNode.gain.value = this._treatmentSendRoutingMatrix[i][ch];
        send.input.connect(gainNode);
        if (this.masterGains[ch]) gainNode.connect(this.masterGains[ch]);
        send.channelGains.push(gainNode);
      }
    });
  }

  /**
   * Nodo al que conecta su salida el envío `index` (su «Cannon plug»).
   * @param {number} index - 0 a 3
   * @returns {GainNode|null}
   */
  getTreatmentSendOutputNode(index) {
    return this.treatmentSendOutputs?.[index]?.input ?? null;
  }

  /**
   * Rutea un envío a los canales físicos.
   * @param {number} index - 0 a 3
   * @param {number[]} channelGains - Ganancia por canal físico (0 o 1)
   */
  setTreatmentSendRouting(index, channelGains) {
    if (index < 0 || index >= TREATMENT_SEND_COUNT || !Array.isArray(channelGains)) return;
    if (!this._treatmentSendRoutingMatrix) {
      this._treatmentSendRoutingMatrix = Array.from({ length: TREATMENT_SEND_COUNT }, () => []);
    }
    const ctx = this.audioCtx;
    const send = this.treatmentSendOutputs?.[index];
    channelGains.forEach((gain, ch) => {
      this._treatmentSendRoutingMatrix[index][ch] = gain;
      const gainNode = send?.channelGains?.[ch];
      if (gainNode && ctx) setParamSmooth(gainNode.gain, gain, ctx);
    });
  }

  /**
   * @param {number} index - 0 a 3
   * @returns {number[]} Ganancia por canal físico
   */
  getTreatmentSendRouting(index) {
    return this._treatmentSendRoutingMatrix?.[index] ?? [];
  }

  /**
   * Obtiene el routing actual de una fila de stereo bus.
   * 
   * @param {number} rowIdx - Índice de fila (0-3)
   * @returns {number[]} Array de ganancias por canal físico
   */
  getStereoBusRouting(rowIdx) {
    return this._stereoBusRoutingMatrix?.[rowIdx] ?? [];
  }

  /**
   * Obtiene los nodos de salida de los stereo buses para grabación.
   * Retorna 12 canales: 4 estéreo PRIMERO + 8 individuales.
   * ORDEN: stereo (0-3), individual (4-11)
   * 
   * @returns {Object} Objeto con nodos de audio para grabación
   */
  getRecordingNodes() {
    return {
      // 4 canales estéreo PRIMERO (2 por cada stereo bus)
      stereo: {
        A: { L: this.stereoBuses.A?.outputL, R: this.stereoBuses.A?.outputR },
        B: { L: this.stereoBuses.B?.outputL, R: this.stereoBuses.B?.outputR }
      },
      // 8 canales individuales, como salen: tras el switch on/off y el bloqueador de continua
      individual: this.outputBuses.map(bus => bus.outputNode)
    };
  }

  setOutputPan(busIndex, value, { ramp = AUDIO_CONSTANTS.DEFAULT_RAMP_TIME } = {}) {
    if (busIndex < 0 || busIndex >= this.outputChannels) return;
    this.outputPans[busIndex] = value;
    this._ponerMando(busIndex, 'pan', value, ramp);
  }

  /**
   * Establece el ruteo de una salida lógica a los canales físicos.
   * 
   * MODO MULTICANAL (recomendado):
   *   setOutputRouting(busIndex, channelGains)
   *   - channelGains: Array de ganancias [ch0, ch1, ch2, ...] donde cada valor es 0.0-1.0
   * 
   * MODO LEGACY (compatibilidad con estéreo):
   *   setOutputRouting(busIndex, leftGain, rightGain)
   *   - leftGain: Ganancia hacia canal 0 (L)
   *   - rightGain: Ganancia hacia canal 1 (R)
   * 
   * Si se especifica un canal que no existe en el dispositivo actual, se ignora
   * silenciosamente (el valor se guarda en la matriz pero no se aplica al audio).
   * 
   * @param {number} busIndex - Índice de la salida lógica (0-based)
   * @param {number|number[]} leftGainOrChannelGains - Ganancia L o array de ganancias
   * @param {number} [rightGain] - Ganancia R (solo en modo legacy)
   * @returns {{ applied: number[], ignored: number[] }} - Canales aplicados e ignorados
   */
  setOutputRouting(busIndex, leftGainOrChannelGains, rightGain) {
    if (busIndex < 0 || busIndex >= this.outputChannels) {
      return { applied: [], ignored: [] };
    }
    
    // Determinar si es modo multicanal o legacy
    let channelGains;
    if (Array.isArray(leftGainOrChannelGains)) {
      // Modo multicanal: array de ganancias
      channelGains = leftGainOrChannelGains;
    } else {
      // Modo legacy: leftGain, rightGain → convertir a array
      channelGains = [leftGainOrChannelGains ?? 0, rightGain ?? 0];
    }
    
    // Inicializar matriz si no existe
    if (!this._outputRoutingMatrix) {
      this._outputRoutingMatrix = Array.from({ length: this.outputChannels }, () => 
        Array(this.physicalChannels).fill(0)
      );
    }
    
    // Guardar en la matriz de ruteo (para persistencia y reconstrucción)
    const applied = [];
    const ignored = [];
    
    channelGains.forEach((gain, ch) => {
      // Guardar siempre en la matriz (para cuando cambie el dispositivo)
      if (!this._outputRoutingMatrix[busIndex]) {
        this._outputRoutingMatrix[busIndex] = [];
      }
      this._outputRoutingMatrix[busIndex][ch] = gain;
      
      // Aplicar al audio solo si el canal existe
      const bus = this.outputBuses[busIndex];
      const gainNode = bus?.channelGains?.[ch];
      
      if (gainNode && this.audioCtx) {
        setParamSmooth(gainNode.gain, gain, this.audioCtx);
        applied.push(ch);
      } else if (ch < channelGains.length) {
        // Canal especificado pero no existe en el hardware actual
        ignored.push(ch);
      }
    });
    
    // Log de advertencia si hay canales ignorados
    if (ignored.length > 0) {
      log.warn(
        `setOutputRouting: Bus ${busIndex} → canales ${ignored.join(', ')} ` +
        `ignorados (dispositivo actual tiene ${this.physicalChannels} canales)`
      );
    }
    
    return { applied, ignored };
  }

  /**
   * Obtiene el ruteo actual de una salida lógica.
   * 
   * @param {number} busIndex - Índice del bus
   * @returns {{ channels: number[], legacy: { left: number, right: number } } | null}
   *   - channels: Array de ganancias por canal físico
   *   - legacy: Objeto {left, right} para compatibilidad
   */
  getOutputRouting(busIndex) {
    const bus = this.outputBuses[busIndex];
    if (!bus) return null;
    
    // Obtener ganancias de todos los canales
    const channels = (bus.channelGains || []).map(g => g?.gain?.value ?? 0);
    
    // Asegurar que tenemos al menos 2 valores para legacy
    while (channels.length < 2) channels.push(0);
    
    return {
      channels,
      // Compatibilidad legacy
      legacy: {
        left: channels[0] ?? 0,
        right: channels[1] ?? 0
      },
      // Alias directos para compatibilidad
      left: channels[0] ?? 0,
      right: channels[1] ?? 0
    };
  }

  /**
   * Obtiene la matriz completa de ruteo.
   * @returns {number[][]} - Matriz [busIndex][channelIndex] = gain
   */
  getFullRoutingMatrix() {
    return this._outputRoutingMatrix ? 
      this._outputRoutingMatrix.map(row => [...row]) : 
      [];
  }

  /**
   * Establece la matriz completa de ruteo.
   * Útil para restaurar desde localStorage.
   * 
   * @param {number[][]} matrix - Matriz de ruteo
   * @returns {{ warnings: string[] }} - Advertencias sobre canales ignorados
   */
  setFullRoutingMatrix(matrix) {
    const warnings = [];
    
    if (!Array.isArray(matrix)) {
      return { warnings: ['Invalid matrix format'] };
    }
    
    matrix.forEach((channelGains, busIndex) => {
      if (busIndex >= this.outputChannels) return;
      
      const result = this.setOutputRouting(busIndex, channelGains);
      if (result.ignored.length > 0) {
        warnings.push(
          `Bus ${busIndex + 1}: canales ${result.ignored.map(c => c + 1).join(', ')} ignorados`
        );
      }
    });
    
    return { warnings };
  }

  /**
   * Fuerza la arquitectura de salida a N canales.
   * La usa el multicanal de escritorio, que reparte los canales entre dos tarjetas:
   * destination.maxChannelCount solo cuenta los de una.
   * 
   * @param {number} channelCount - Número de canales a forzar
   * @param {string[]} [labels] - Etiquetas opcionales para los canales
   * @param {boolean} [skipDestinationConnect=false] - Si true, no conecta al destination
   * @returns {{ success: boolean, channels: number }}
   */
  forcePhysicalChannels(channelCount, labels = null, skipDestinationConnect = false) {
    if (!this.audioCtx) return { success: false, channels: 2 };
    
    const oldChannels = this.physicalChannels;
    const cambiaDestino = !!this._skipDestinationConnect !== skipDestinationConnect;
    this.physicalChannels = channelCount;
    this.physicalChannelLabels = labels || this._generateChannelLabels(channelCount);
    
    // Guardar flag para _rebuildOutputArchitecture
    this._skipDestinationConnect = skipDestinationConnect;
    
    // Para el multicanal, configurar ruteo 1:1 (bus N → canal N)
    // Esto asegura que cada bus vaya a su canal correspondiente
    if (skipDestinationConnect) {
      this._outputRoutingMatrix = [];
      for (let bus = 0; bus < this.outputChannels; bus++) {
        this._outputRoutingMatrix[bus] = Array(channelCount).fill(0);
        // Cada bus va a su canal correspondiente (1:1)
        if (bus < channelCount) {
          this._outputRoutingMatrix[bus][bus] = 1;
        }
      }
      log.info(`Configured 1:1 routing for ${channelCount} channels`);
    }
    
    // Reconstruir arquitectura si el engine está corriendo
    if (this.isRunning && (channelCount !== oldChannels || cambiaDestino)) {
      log.info(`Forcing physical channels: ${oldChannels} → ${channelCount}${skipDestinationConnect ? ' (skip destination)' : ''}`);
      this._rebuildOutputArchitecture(channelCount);
      
      // Notificar a listeners externos
      if (this._onPhysicalChannelsChange) {
        this._onPhysicalChannelsChange(channelCount, this.physicalChannelLabels);
      }
    }
    
    return { success: true, channels: channelCount };
  }

  /**
   * Cambia el dispositivo de salida de audio.
   * Requiere que el navegador soporte setSinkId (Chrome/Edge).
   * Tras el cambio, detecta el número de canales disponibles y reconfigura
   * la arquitectura de salida si es necesario.
   * 
   * @param {string} deviceId - ID del dispositivo de salida
   * @returns {Promise<{success: boolean, channels: number}>} - Resultado del cambio
   */
  async setOutputDevice(deviceId) {
    if (!this.audioCtx) return { success: false, channels: 2 };
    
    // setSinkId está en el AudioContext en algunos navegadores
    if (typeof this.audioCtx.setSinkId === 'function') {
      try {
        await this.audioCtx.setSinkId(deviceId === 'default' ? '' : deviceId);
        log.info('Output device changed to:', deviceId);
        this._onOutputDeviceChange?.(deviceId);
        
        // Detectar canales disponibles en el nuevo dispositivo
        const detectedChannels = await this._detectPhysicalChannels();
        log.info('Detected physical channels:', detectedChannels);
        
        return { success: true, channels: detectedChannels };
      } catch (e) {
        log.warn('Failed to change output device:', e);
        return { success: false, channels: this.physicalChannels };
      }
    }
    
    log.warn('setSinkId not supported in this browser');
    return { success: false, channels: this.physicalChannels };
  }

  /**
   * Detecta el número máximo de canales físicos del dispositivo de salida actual.
   * Usa destination.maxChannelCount para obtener la capacidad real del hardware.
   * 
   * @returns {Promise<number>} - Número de canales físicos detectados
   */
  async _detectPhysicalChannels() {
    if (!this.audioCtx) return 2;
    
    const maxChannels = this._canalesDeLaTarjeta();
    const oldChannels = this.physicalChannels;
    
    // Actualizar contador de canales físicos
    this.physicalChannels = maxChannels;
    
    // Generar etiquetas para los canales
    this.physicalChannelLabels = this._generateChannelLabels(maxChannels);
    
    // Si cambió el número de canales, reconstruir la arquitectura de salida
    if (maxChannels !== oldChannels && this.isRunning) {
      log.info(`Channel count changed: ${oldChannels} → ${maxChannels}`);
      this._rebuildOutputArchitecture(maxChannels);
      
      // Notificar a listeners externos (como AudioSettingsModal)
      if (this._onPhysicalChannelsChange) {
        this._onPhysicalChannelsChange(maxChannels, this.physicalChannelLabels);
      }
    } else if (this.isRunning && !this._skipDestinationConnect) {
      // La tarjeta es otra aunque tenga los mismos canales
      this._conectarAlDestino();
    }
    
    return maxChannels;
  }

  /**
   * Genera etiquetas descriptivas para los canales físicos.
   * @param {number} count - Número de canales
   * @returns {string[]} - Array de etiquetas
   */
  _generateChannelLabels(count) {
    // Etiquetas estándar para configuraciones comunes
    const labelSets = {
      2: ['L', 'R'],
      4: ['FL', 'FR', 'RL', 'RR'], // Cuadrafónico
      6: ['FL', 'FR', 'C', 'LFE', 'RL', 'RR'], // 5.1
      8: ['FL', 'FR', 'C', 'LFE', 'RL', 'RR', 'SL', 'SR'] // 7.1
    };
    
    if (labelSets[count]) return labelSets[count];
    
    // Para otros casos, generar etiquetas numéricas
    return Array.from({ length: count }, (_, i) => `Ch${i + 1}`);
  }

  /**
   * Reconstruye la arquitectura de salida cuando cambia el número de canales.
   * Reconecta los buses a un nuevo merger con el número correcto de canales.
   * Preserva la matriz de ruteo existente (ignora canales inexistentes).
   * 
   * @param {number} newChannelCount - Nuevo número de canales físicos
   */
  _rebuildOutputArchitecture(newChannelCount) {
    const ctx = this.audioCtx;
    if (!ctx) return;
    
    log.debug(`Rebuilding output architecture for ${newChannelCount} channels`);
    
    // Desconectar merger actual
    if (this.merger) {
      this.merger.disconnect();
    }
    
    // Desconectar masters actuales del merger
    this.masterGains?.forEach(g => g?.disconnect());
    
    // Crear nuevos nodos master para cada canal físico
    this.masterGains = [];
    for (let ch = 0; ch < newChannelCount; ch++) {
      const gain = ctx.createGain();
      gain.gain.value = this._nivelMaestro();
      this.masterGains.push(gain);
    }
    
    // Para compatibilidad con código existente, mantener masterL/masterR
    this.masterL = this.masterGains[0] || null;
    this.masterR = this.masterGains[1] || null;
    
    // Crear nuevo merger con el número correcto de canales
    this.merger = ctx.createChannelMerger(newChannelCount);
    
    // Conectar cada master al canal correspondiente del merger
    this.masterGains.forEach((gain, ch) => {
      gain.connect(this.merger, 0, ch);
    });
    
    // Conectar merger al destino (a menos que se indique lo contrario)
    if (!this._skipDestinationConnect) {
      this._conectarAlDestino();
    } else {
      log.debug('Skipping destination connection (external routing)');
    }
    
    // Reconectar los buses con la nueva matriz de ganancias por canal
    this._rebuildBusConnections(newChannelCount);
    
    // Reconectar stereo buses (Pan 1-4, Pan 5-8) a los nuevos masterGains
    this._rebuildStereoBusConnections(newChannelCount);

    // Reconectar los envíos a equipo externo
    this._rebuildTreatmentSendConnections(newChannelCount);
  }

  /**
   * Reconstruye las conexiones de los buses a los nuevos canales físicos.
   * Crea nodos de ganancia individuales para cada combinación bus→canal.
   * 
   * @param {number} channelCount - Número de canales físicos
   */
  _rebuildBusConnections(channelCount) {
    const ctx = this.audioCtx;
    if (!ctx) return;
    
    // Para cada bus, crear/actualizar los nodos de ganancia por canal
    this.outputBuses.forEach((bus, busIndex) => {
      // Desconectar nodos de ganancia antiguos
      bus.channelGains?.forEach(g => g?.disconnect());
      
      // Crear nuevos nodos de ganancia para cada canal físico
      bus.channelGains = [];
      for (let ch = 0; ch < channelCount; ch++) {
        const gainNode = ctx.createGain();
        // Obtener valor de la matriz de ruteo si existe, sino 0
        const routingValue = this._outputRoutingMatrix?.[busIndex]?.[ch] ?? 0;
        gainNode.gain.value = routingValue;
        
        bus.outputNode.connect(gainNode);
        gainNode.connect(this.masterGains[ch]);
        
        bus.channelGains.push(gainNode);
      }
    });
    
  }

  /**
   * Reconstruye las conexiones de los stereo buses a los nuevos canales físicos.
   * Similar a _rebuildBusConnections pero para los stereo buses (Pan 1-4, Pan 5-8).
   * Crea nuevos nodos channelGain conectados a los masterGains actuales.
   * 
   * @param {number} channelCount - Número de canales físicos
   * @private
   */
  _rebuildStereoBusConnections(channelCount) {
    const ctx = this.audioCtx;
    if (!ctx || !this.stereoBusOutputs?.length) return;
    
    // Redimensionar la matriz de routing para el nuevo número de canales
    if (this._stereoBusRoutingMatrix) {
      for (let row = 0; row < 4; row++) {
        const oldRow = this._stereoBusRoutingMatrix[row] || [];
        this._stereoBusRoutingMatrix[row] = Array.from(
          { length: channelCount },
          (_, ch) => oldRow[ch] ?? 0
        );
      }
    }
    
    // Reconstruir channelGains para cada stereo bus
    let outputIdx = 0;
    for (const busId of ['A', 'B']) {
      const stereoBus = this.stereoBuses[busId];
      if (!stereoBus) continue;
      const rowOffset = busId === 'A' ? 0 : 2;
      
      // --- Canal L ---
      // Desconectar channelGains antiguos
      stereoBus.channelGainsL?.forEach(g => g?.disconnect());
      
      // Crear nuevos channelGains para L
      const channelGainsL = [];
      for (let ch = 0; ch < channelCount; ch++) {
        const gainNode = ctx.createGain();
        gainNode.gain.value = this._stereoBusRoutingMatrix?.[rowOffset]?.[ch] ?? 0;
        stereoBus.outputL.connect(gainNode);
        gainNode.connect(this.masterGains[ch]);
        channelGainsL.push(gainNode);
      }
      stereoBus.channelGainsL = channelGainsL;
      
      // Actualizar referencia en stereoBusOutputs
      if (this.stereoBusOutputs[outputIdx]) {
        this.stereoBusOutputs[outputIdx].channelGains = channelGainsL;
      }
      outputIdx++;
      
      // --- Canal R ---
      stereoBus.channelGainsR?.forEach(g => g?.disconnect());
      
      const channelGainsR = [];
      for (let ch = 0; ch < channelCount; ch++) {
        const gainNode = ctx.createGain();
        gainNode.gain.value = this._stereoBusRoutingMatrix?.[rowOffset + 1]?.[ch] ?? 0;
        stereoBus.outputR.connect(gainNode);
        gainNode.connect(this.masterGains[ch]);
        channelGainsR.push(gainNode);
      }
      stereoBus.channelGainsR = channelGainsR;
      
      if (this.stereoBusOutputs[outputIdx]) {
        this.stereoBusOutputs[outputIdx].channelGains = channelGainsR;
      }
      outputIdx++;
    }
    
    log.info(`Stereo bus connections rebuilt for ${channelCount} channels`);
  }

  /**
   * Registra un callback para ser notificado cuando cambie el número de canales.
   * Útil para que la UI (AudioSettingsModal) actualice la matriz dinámicamente.
   * 
   * @param {Function} callback - (channelCount, labels) => void
   */
  onPhysicalChannelsChange(callback) {
    this._onPhysicalChannelsChange = callback;
  }

  /**
   * Avisa de la tarjeta por la que suena de verdad, antes de contar sus canales.
   * @param {(deviceId: string) => void} callback
   */
  onOutputDeviceChange(callback) {
    this._onOutputDeviceChange = callback;
  }

  /**
   * Obtiene información sobre los canales físicos actuales.
   * @returns {{ count: number, labels: string[] }}
   */
  getPhysicalChannelInfo() {
    return {
      count: this.physicalChannels,
      labels: [...this.physicalChannelLabels]
    };
  }

  getOutputBusNode(busIndex) {
    return this.outputBuses[busIndex]?.input || null;
  }

  connectNodeToOutput(busIndex, node) {
    const busNode = this.getOutputBusNode(busIndex);
    if (!busNode || !node) return null;
    node.connect(busNode);
    return busNode;
  }

  addModule(module) {
    this.modules.push(module);
  }

  findModule(id) {
    return this.modules.find(m => m.id === id) || null;
  }

  /**
   * Activa o desactiva el mute global de todas las salidas.
   * En modo multicanal, mutea todos los canales físicos.
   * 
   * @param {boolean} flag - true para mutear, false para desmutear
   */
  setMute(flag) {
    this.muted = flag;
    if (!this.audioCtx) return;
    
    const value = this._nivelMaestro();
    
    // Mutear todos los canales físicos
    if (this.masterGains && this.masterGains.length > 0) {
      this.masterGains.forEach(gain => {
        if (gain) setParamSmooth(gain.gain, value, this.audioCtx);
      });
    } else {
      // Fallback legacy para compatibilidad
      if (this.masterL) setParamSmooth(this.masterL.gain, value, this.audioCtx);
      if (this.masterR) setParamSmooth(this.masterR.gain, value, this.audioCtx);
    }
  }

  toggleMute() {
    this.setMute(!this.muted);
  }

  /** Lo que sale por cada canal físico: nada, si está en silencio o apagado. */
  _nivelMaestro() {
    return this.muted || !isEncendido() ? 0 : this.masterBaseGain;
  }

  /** ¿Puede sonar? Hacen falta el motor (Ajustes) y la llave. */
  get puedeSonar() {
    return this.dspEnabled && isEncendido();
  }

  /** Al girar la llave (encendido.js): el sonido entra en cosa de un segundo, y se va en un cuarto. */
  seguirLaLlave() {
    const ctx = this.audioCtx;
    if (!ctx) return;
    const valor = this._nivelMaestro();
    const [cuando, constante] = isEncendido() ? [ctx.currentTime + 0.3, 0.25] : [ctx.currentTime, 0.05];
    for (const { gain } of this.masterGains ?? []) {
      gain.cancelScheduledValues(ctx.currentTime);
      gain.setValueAtTime(gain.value, ctx.currentTime);
      gain.setTargetAtTime(valor, cuando, constante);
    }
  }

  /**
   * Que siga sonando, si puede: el navegador no deja hasta el primer toque, y el sistema lo para cuando quiere. Con el
   * Synthi apagado no hace nada.
   */
  despertar() {
    if (this.puedeSonar && estaParado(this.audioCtx)) this.audioCtx.resume().catch(() => {});
  }

  /**
   * Hace un cambio grande (cargar un patch, reiniciar) con el sonido bajado un momento. Quitar y poner todos los pines de
   * golpe es un gesto que el Synthi no tiene, y sonaba un chasquido más fuerte que la propia señal.
   * @param {Function} cambiar
   * @returns {Promise<*>} lo que devuelva `cambiar`; el sonido vuelve poco después
   */
  async conElSonidoBajado(cambiar) {
    const { audioCtx: ctx, masterGains } = this;
    if (ctx?.state !== 'running' || !this._nivelMaestro() || !masterGains?.length) return cambiar();
    const llevar = (valor, ramp) => { for (const g of this.masterGains) setParamSmooth(g.gain, valor, ctx, { ramp }); };
    const espera = (ms) => new Promise((r) => { setTimeout(r, ms); });
    const vez = this._vezBajado = (this._vezBajado ?? 0) + 1;
    llevar(0, 0.003);
    await espera(25);
    try {
      return await cambiar();
    } finally {
      // Los pines acaban de conectarse un poco después. Si entretanto empieza otro cambio, sube el último
      espera(60).then(() => { if (vez === this._vezBajado) llevar(this._nivelMaestro(), 0.01); });
    }
  }

  /**
   * Carga los AudioWorklets del sistema.
   * Se llama automáticamente en start(), pero puede llamarse antes si se necesita.
   * @returns {Promise<void>}
   */
  async _loadWorklet() {
    if (this._workletLoadPromise) return this._workletLoadPromise;
    if (!this.audioCtx) return Promise.resolve();

    this._workletLoadPromise = (async () => {
      try {
        // Cargar todos los worklets necesarios
        const worklets = [
          './assets/js/worklets/synthOscillator.worklet.js',
          './assets/js/worklets/scopeCapture.worklet.js',
          './assets/js/worklets/noiseGenerator.worklet.js',
          './assets/js/worklets/synthiFilter.worklet.js',
          './assets/js/worklets/outputChannel.worklet.js',
          './assets/js/worklets/randomCV.worklet.js',
          './assets/js/worklets/keyboard.worklet.js',
          './assets/js/worklets/springReverb.worklet.js',
          './assets/js/worklets/echoADL.worklet.js',
          './assets/js/worklets/slewLimiter.worklet.js',
          './assets/js/worklets/envelopeFollower.worklet.js',
          './assets/js/worklets/ringModulator.worklet.js',
          './assets/js/worklets/envelopeShaper.worklet.js',
          './assets/js/worklets/sequencer.worklet.js',
          './assets/js/worklets/pitchToVoltageConverter.worklet.js',
          './assets/js/worklets/frequencyMeter.worklet.js'
        ];
        
        const ctx = this.audioCtx;
        await Promise.all(worklets.map(path => this._cargarModuloWorklet(ctx, path)));
        if (ctx !== this.audioCtx) return; // se cerró mientras cargaba
        
        this.workletReady = true;
        log.info('All worklets loaded:', worklets.length);
        
        // Crear nodos AudioWorklet ahora que los módulos están disponibles
        this._initChannelNodes();
        for (const cb of this._workletsReadyCallbacks) cb();
      } catch (err) {
        log.error('Failed to load worklet:', err);
        this.workletReady = false;
        // Que la próxima llamada vuelva a intentarlo: guardar el fallo dejaba el
        // Synthi mudo hasta recargar la página aunque la red hubiera vuelto
        this._workletLoadPromise = null;
        telemetryTrackEvent('worklet_fail', { message: err?.message || String(err) });
      }
    })();

    return this._workletLoadPromise;
  }

  /**
   * Descarga un worklet, con reintentos: con que falle uno de los veinte, no suena nada.
   * Los reintentos llevan otra dirección porque el contexto recuerda el fallo de la
   * primera, y se miran también las descargas anteriores por si la que tardaba llega.
   *
   * @param {AudioContext} ctx
   * @param {string} path
   * @returns {Promise<void>}
   * @private
   */
  async _cargarModuloWorklet(ctx, path) {
    const { ESPERAS, PLAZO } = AudioEngine.WORKLET_REINTENTOS;
    const descargas = this._workletDescargas;
    if (!descargas.has(path)) descargas.set(path, { lista: false, intentos: [] });
    const descarga = descargas.get(path);
    
    for (let ronda = 0; !descarga.lista; ronda++) {
      const n = descarga.intentos.length;
      const intento = ctx.audioWorklet.addModule(n ? `${path}?reintento=${n}` : path);
      descarga.intentos.push(intento);
      Promise.resolve(intento).then(() => { descarga.lista = true; }, () => {});
      
      let reloj;
      const plazo = new Promise((_, rechazar) => {
        reloj = setTimeout(() => rechazar(new Error(`Timeout loading ${path}`)), PLAZO);
      });
      try {
        await Promise.race([Promise.any(descarga.intentos), plazo]);
        return;
      } catch (err) {
        const motivo = err?.errors?.at(-1) ?? err;
        if (ronda >= ESPERAS.length) throw motivo;
        log.warn(`Worklet ${path} failed, retrying:`, motivo);
        await new Promise(r => setTimeout(r, ESPERAS[ronda]));
      } finally {
        clearTimeout(reloj);
      }
    }
  }

  /**
   * Avisa cuando los worklets están cargados (también si es tras un fallo o en un
   * contexto nuevo). Si ya lo están, llama en el momento.
   * @param {Function} callback
   */
  onWorkletsReady(callback) {
    this._workletsReadyCallbacks.push(callback);
    if (this.workletReady) callback();
  }

  /**
   * Pone el worklet de cada canal entre sus enchufes, con los mandos como estén. Va después de
   * cargar los módulos: hasta entonces no se puede crear.
   * @private
   */
  _initChannelNodes() {
    const ctx = this.audioCtx;
    if (!ctx) return;
    this.outputBuses.forEach((bus, i) => {
      if (bus.channelNode) return;
      try {
        const canal = new AudioWorkletNode(ctx, 'output-channel', {
          numberOfInputs: 2,
          numberOfOutputs: 4,
          outputChannelCount: [1, 1, 1, 1],
          channelCount: 1,
          channelCountMode: 'explicit',
          parameterData: {
            fader: vcaGainToVoltage(this.outputLevels[i]),
            filtro: this.outputFilters[i] / 5,
            abierto: this.outputMutes[i] ? 0 : 1,
            pan: this.outputPans[i]
          },
          processorOptions: outputChannelConfig.circuito
        });
        attachProcessorErrorHandler(canal, `output-channel[bus ${i}]`);
        if (!bus._isDormant) bus.input.connect(canal, 0, 0);
        const grupo = this.stereoBuses[i < 4 ? 'A' : 'B'];
        // Lo que vuelve a la matriz no se quita nunca: sin pin, es el cable a ninguna parte
        canal.connect(bus.postVcaNode, 0);
        const cables = [[bus.outputNode, 1], [grupo.sumaL, 2], [grupo.sumaR, 3]];
        bus.latido = new Latido(canal, {
          // Con el canal se aparta su reparto por las salidas, que en silencio también se recorría
          poner: () => {
            bus.channelGains.forEach(g => bus.outputNode.connect(g));
            cables.forEach(([a, salida]) => canal.connect(a, salida));
          },
          quitar: () => {
            cables.forEach(([a, salida]) => canal.disconnect(a, salida));
            bus.channelGains.forEach(g => { try { bus.outputNode.disconnect(g); } catch { /* ya estaba suelto */ } });
          },
          pregunta: true
        });
        if (bus._isDormant) bus.latido.dormir();
        bus.channelNode = canal;
      } catch (err) {
        log.error(`Failed to create channel node for bus ${i}:`, err);
      }
    });
  }

  /**
   * Espera a que el worklet esté listo antes de crear nodos.
   * @returns {Promise<boolean>} true si el worklet está disponible
   */
  async ensureWorkletReady() {
    if (this.workletReady) return true;
    
    // Si no hay contexto de audio, iniciarlo primero
    if (!this.audioCtx) {
      this.start();
    }
    
    // Si no hay promesa de carga, iniciar carga
    if (!this._workletLoadPromise) {
      this._loadWorklet();
    }
    
    // Esperar a que termine la carga
    if (this._workletLoadPromise) {
      await this._workletLoadPromise;
      return this.workletReady;
    }
    return false;
  }

  /**
   * Crea un nodo SynthOscillator con fase coherente.
   * @param {Object} options - Opciones iniciales
   * @param {string} [options.waveform='pulse'] - Tipo de onda: 'pulse' o 'sine'
   * @param {number} [options.frequency=440] - Frecuencia inicial
   * @param {number} [options.pulseWidth=0.5] - Fracción del ciclo arriba, para pulse
   * @param {number} [options.symmetry=0.5] - Mando de forma (0-1), para sine
   * @param {number} [options.gain=1.0] - Ganancia inicial
   * @returns {AudioWorkletNode|null} El nodo o null si worklet no disponible
   */
  createSynthOscillator(options = {}) {
    if (!this.audioCtx || !this.workletReady) {
      log.warn('Worklet not ready, cannot create SynthOscillator');
      return null;
    }

    const { 
      waveform = 'pulse',
      frequency = 440, 
      pulseWidth = 0.5, 
      symmetry = 0.5,
      gain = 1.0 
    } = options;

    const node = new AudioWorkletNode(this.audioCtx, 'synth-oscillator', {
      numberOfInputs: 1,  // Input para sync
      numberOfOutputs: 1,
      outputChannelCount: [1],
      channelCount: 1,             // Importante para que el input reciba señal mono
      channelCountMode: 'explicit', // No cambiar automáticamente el channel count
      processorOptions: { waveform, frequency }
    });
    attachProcessorErrorHandler(node, 'synth-oscillator[single]');

    // Establecer valores iniciales
    node.parameters.get('frequency').value = frequency;
    node.parameters.get('pulseWidth').value = pulseWidth;
    node.parameters.get('symmetry').value = symmetry;
    node.parameters.get('gain').value = gain;

    // Métodos de conveniencia
    // ramp = 0 → instantáneo (CV de matriz), ramp > 0 → setTargetAtTime con τ
    // El worklet interpola per-sample entre bloques para evitar zipper noise
    node.setFrequency = (value, ramp = 0) => {
      const param = node.parameters.get('frequency');
      const now = this.audioCtx.currentTime;
      if (ramp > 0) {
        // Knob: setTargetAtTime para que el AudioParam cambie gradualmente
        param.cancelScheduledValues(now);
        param.setTargetAtTime(value, now, ramp / 3);
      } else {
        // CV/programático: salto instantáneo
        param.cancelScheduledValues(now);
        param.setValueAtTime(value, now);
      }
    };

    node.setPulseWidth = (value, ramp = 0.01) => {
      const param = node.parameters.get('pulseWidth');
      param.setTargetAtTime(value, this.audioCtx.currentTime, ramp);
    };

    node.setSymmetry = (value, ramp = 0.01) => {
      const param = node.parameters.get('symmetry');
      param.setTargetAtTime(value, this.audioCtx.currentTime, ramp);
    };

    node.setGain = (value, ramp = 0.01) => {
      const param = node.parameters.get('gain');
      param.setTargetAtTime(value, this.audioCtx.currentTime, ramp);
    };

    node.setWaveform = (wf) => {
      node.port.postMessage({ type: 'setWaveform', waveform: wf });
    };

    node.resetPhase = () => {
      node.port.postMessage({ type: 'resetPhase' });
    };

    node.stop = () => {
      node.port.postMessage({ type: 'stop' });
    };

    return node;
  }
  
  /**
   * Crea un oscilador multi-waveform con fase maestra unificada.
   * 
   * Todas las formas de onda (sine, saw, tri, pulse) se generan desde
   * una única fase maestra (rampa 0→1), garantizando coherencia perfecta.
   * 
   * SALIDAS:
   * - Output 0: sine + sawtooth
   * - Output 1: triangle + pulse
   * 
   * SINCRONISMO:
   * La entrada 0. Un flanco de la señal le da la vuelta a la onda, como hace el
   * CEM 3340: no la pone a cero.
   * 
   * @param {Object} options - Opciones iniciales
   * @param {number} [options.frequency=10] - Frecuencia inicial
   * @param {{min: number, max: number}} [options.limits] - Hz entre los que da de sí su margen
   * @param {number} [options.pulseWidth=0.5] - Fracción del ciclo arriba; fuera de 0-1 no hay onda
   * @param {number} [options.symmetry=0.5] - Mando de forma del seno (0-1)
   * @param {number} [options.sineLevel=0] - Nivel sine (0-1)
   * @param {number} [options.sawLevel=0] - Nivel sawtooth (0-1)
   * @param {number} [options.triLevel=0] - Nivel triangle (0-1)
   * @param {number} [options.pulseLevel=0] - Nivel pulse (0-1)
   * @returns {AudioWorkletNode|null} El nodo o null si worklet no disponible
   */
  createMultiOscillator(options = {}) {
    if (!this.audioCtx || !this.workletReady) {
      log.warn('Worklet not ready, cannot create MultiOscillator');
      return null;
    }

    const {
      frequency = 10,
      pulseWidth = 0.5,
      symmetry = 0.5,
      sineLevel = 0,
      sawLevel = 0,
      triLevel = 0,
      pulseLevel = 0,
      limits = { min: 0, max: 22050 },
      // Tiempo de suavizado para cambios de parámetros (oscillator.config.js)
      smoothingTime = AUDIO_CONSTANTS.FAST_RAMP_TIME,
    } = options;

    const node = new AudioWorkletNode(this.audioCtx, 'synth-oscillator', {
      numberOfInputs: 1,  // Input 0: sync signal
      numberOfOutputs: 2, // Output 0: sine+saw, Output 1: tri+pulse
      outputChannelCount: [1, 1],
      channelCount: 1,             // Importante para que el input reciba señal mono
      channelCountMode: 'explicit', // No cambiar automáticamente el channel count
      processorOptions: { 
        mode: 'multi', 
        frequency
      }
    });
    attachProcessorErrorHandler(node, 'synth-oscillator[multi]');

    // Establecer valores iniciales
    node.parameters.get('frequency').value = frequency;
    node.parameters.get('minFrequency').value = limits.min;
    node.parameters.get('maxFrequency').value = limits.max;
    node.parameters.get('pulseWidth').value = pulseWidth;
    node.parameters.get('symmetry').value = symmetry;
    node.parameters.get('sineLevel').value = sineLevel;
    node.parameters.get('sawLevel').value = sawLevel;
    node.parameters.get('triLevel').value = triLevel;
    node.parameters.get('pulseLevel').value = pulseLevel;

    const ctx = this.audioCtx;

    // Métodos de conveniencia
    // ramp = 0 → instantáneo (CV de matriz), ramp > 0 → setTargetAtTime con τ
    // El worklet interpola per-sample entre bloques para evitar zipper noise
    node.setFrequency = (value, ramp = 0) => {
      const param = node.parameters.get('frequency');
      const now = ctx.currentTime;
      if (ramp > 0) {
        // Knob: setTargetAtTime para que el AudioParam cambie gradualmente
        param.cancelScheduledValues(now);
        param.setTargetAtTime(value, now, ramp / 3);
      } else {
        // CV/programático: salto instantáneo
        param.cancelScheduledValues(now);
        param.setValueAtTime(value, now);
      }
    };

    // Suelo y techo del margen en que está (HI o LO)
    node.setFrequencyLimits = ({ min, max }) => {
      node.parameters.get('minFrequency').setValueAtTime(min, ctx.currentTime);
      node.parameters.get('maxFrequency').setValueAtTime(max, ctx.currentTime);
    };

    node.setPulseWidth = (value, ramp = smoothingTime) => {
      const param = node.parameters.get('pulseWidth');
      param.setTargetAtTime(value, ctx.currentTime, ramp);
    };

    node.setSymmetry = (value, ramp = smoothingTime) => {
      const param = node.parameters.get('symmetry');
      param.setTargetAtTime(value, ctx.currentTime, ramp);
    };

    node.setSineLevel = (value, ramp = smoothingTime) => {
      const param = node.parameters.get('sineLevel');
      param.setTargetAtTime(value, ctx.currentTime, ramp);
    };

    node.setSawLevel = (value, ramp = smoothingTime) => {
      const param = node.parameters.get('sawLevel');
      param.setTargetAtTime(value, ctx.currentTime, ramp);
    };

    node.setTriLevel = (value, ramp = smoothingTime) => {
      const param = node.parameters.get('triLevel');
      param.setTargetAtTime(value, ctx.currentTime, ramp);
    };

    node.setPulseLevel = (value, ramp = smoothingTime) => {
      const param = node.parameters.get('pulseLevel');
      param.setTargetAtTime(value, ctx.currentTime, ramp);
    };

    node.resetPhase = () => {
      node.port.postMessage({ type: 'resetPhase' });
    };

    node.stop = () => {
      node.port.postMessage({ type: 'stop' });
    };

    /**
     * Conecta una señal a la entrada de sincronismo.
     * @param {AudioNode} syncSource - Nodo fuente de sync (típicamente otro oscilador)
     */
    node.connectSync = (syncSource) => {
      syncSource.connect(node, 0, 0);
    };

    return node;
  }

  // ───────────────────────────────────────────────────────────────────────────
  // DSP ON/OFF: Suspender y reanudar el motor de audio en vivo
  // ───────────────────────────────────────────────────────────────────────────

  /**
   * Suspende el DSP: congela el AudioContext (CPU ~0%) sin destruir el grafo.
   * Los nodos mantienen su estado y se reanudan con resumeDSP().
   * Si el AudioContext no existe aún, simplemente marca dspEnabled = false.
   * @returns {Promise<void>}
   */
  async suspendDSP() {
    this.dspEnabled = false;
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(STORAGE_KEYS.DSP_ENABLED, 'false');
    }
    if (this.audioCtx && this.audioCtx.state !== 'closed') {
      try {
        await this.audioCtx.suspend();
        log.info('DSP suspended (AudioContext frozen)');
      } catch (e) {
        log.warn('Error suspending AudioContext:', e);
      }
    }
  }

  /**
   * Reanuda el DSP: descongela el AudioContext si estaba suspendido.
   * Si el AudioContext no existía, lo marca para ser creado en el próximo
   * ensureAudio() (al interactuar con un control).
   * @returns {Promise<void>}
   */
  async resumeDSP() {
    this.dspEnabled = true;
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(STORAGE_KEYS.DSP_ENABLED, 'true');
    }
    if (isEncendido() && estaParado(this.audioCtx)) {
      if (await reanudar(this.audioCtx)) log.info('DSP resumed (AudioContext running)');
    }
  }

  /**
   * Cierra el AudioContext actual. 
   * Usado antes de reiniciar con diferente latencyHint.
   * @returns {Promise<void>}
   */
  async closeAudioContext() {
    if (this.audioCtx) {
      // Detener todos los módulos primero para que liberen recursos
      for (const m of this.modules) {
        if (m.stop) {
          try {
            m.stop();
          } catch (e) {
            log.warn('Error stopping module:', e);
          }
        }
      }
      
      try {
        await this.audioCtx.close();
        log.info('AudioContext closed');
      } catch (e) {
        log.warn('Error closing AudioContext:', e);
      }
      this.audioCtx = null;
      this.workletReady = false;
      this._workletLoadPromise = null;
      this._workletDescargas = new Map();
      this.isRunning = false;
      // Limpiar buses de salida (se recrearán al reiniciar)
      this.outputBuses = [];
      this.masterGains = [];
    }
  }
  
  /**
   * @returns {string} El latencyHint actual del AudioContext
   */
  getLatencyInfo() {
    const ctx = this.audioCtx;
    if (!ctx) return { baseLatency: null, outputLatency: null };
    return {
      baseLatency: ctx.baseLatency ?? null,
      outputLatency: ctx.outputLatency ?? null
    };
  }
}

export class Module {
  constructor(engine, id, name) {
    this.engine = engine;
    this.id = id;
    this.name = name;
    this.inputs = [];
    this.outputs = [];
    
    // ─────────────────────────────────────────────────────────────────────────
    // DORMANCY SYSTEM
    // ─────────────────────────────────────────────────────────────────────────
    // Módulos en estado "dormant" están desactivados para ahorrar CPU cuando
    // no tienen conexiones relevantes en la matriz.
    // ─────────────────────────────────────────────────────────────────────────
    this._isDormant = false;
  }

  getAudioCtx() {
    return this.engine.audioCtx;
  }
  
  /**
   * Indica si el módulo está en estado dormant (desactivado).
   * @returns {boolean}
   */
  get isDormant() {
    return this._isDormant;
  }
  
  /**
   * Activa o desactiva el modo dormant del módulo.
   * Las subclases deben sobrescribir _onDormancyChange() para implementar
   * la lógica específica de desconexión/reconexión.
   * 
   * @param {boolean} dormant - true para desactivar, false para activar
   */
  setDormant(dormant) {
    if (this._isDormant === dormant) return;
    this._isDormant = dormant;
    this._onDormancyChange(dormant);
    if (dormant) this._latido?.dormir();
    else this._latido?.despertar();
  }
  
  /**
   * Para los worklets que han de correr aunque de su salida no tire nadie. Dormido el módulo,
   * dejan de hacerlo (utils/latido.js).
   * @param {AudioWorkletNode} nodo
   * @param {{pregunta?: boolean}} [opciones] - `pregunta`: el worklet avisa de cuándo se queda quieto
   * @returns {GainNode} La ganancia a cero que lo une a la salida
   * @protected
   */
  _mantenerVivo(nodo, opciones) {
    const { latido, ganancia } = mantenerVivo(this.getAudioCtx(), nodo, opciones);
    this._latido = latido;
    if (this._isDormant) latido.dormir();
    return ganancia;
  }

  /**
   * Hook para que las subclases implementen la lógica de dormancy.
   * @param {boolean} dormant - true si entrando en dormancy, false si saliendo
   * @protected
   */
  _onDormancyChange(dormant) {
    // Override en subclases
  }

  /**
   * Aplica una rampa suave de ganancia a un GainNode.
   * Cancela valores pendientes y rampa al objetivo con setTargetAtTime.
   * Usado en _onDormancyChange para silenciar/restaurar sin clicks.
   *
   * @param {GainNode|null} gainNode - Nodo de ganancia a modificar
   * @param {number} targetGain - Valor objetivo de ganancia
   * @param {number} now - AudioContext.currentTime
   * @param {number} rampTime - Constante de tiempo de la rampa en segundos
   * @protected
   */
  _rampGain(gainNode, targetGain, now, rampTime) {
    if (!gainNode) return;
    try {
      gainNode.gain.cancelScheduledValues(now);
      gainNode.gain.setTargetAtTime(targetGain, now, rampTime);
    } catch { /* Ignorar errores de AudioParam */ }
  }
}
