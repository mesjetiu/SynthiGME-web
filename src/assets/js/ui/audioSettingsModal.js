/**
 * Ajustes → Audio: las tarjetas, la latencia y las conexiones entre el Synthi y el sistema.
 *
 * Las conexiones son nueve tablas de sí o no (fila → columna), descritas en `_tabla()`:
 * qué sale por cada canal de la tarjeta (canales, mezclas estéreo y envíos) y a dónde llega cada
 * canal que entra (amplificadores de entrada, retornos y micrófonos), en estéreo y en multicanal.
 * Son las mismas que enseñan y cambian los enchufes de la regleta (regleta/conexiones.js): cualquier
 * cambio se anuncia con el suceso `synth:conexionesChange`, y se puede deshacer.
 *
 * Cómo se guardan:
 * - Lo de estéreo, por tarjeta: la clave de siempre para la de por defecto, y `clave@id` para las
 *   demás. Una tarjeta sin nada propio parte de lo que hubiera en la de siempre.
 * - Lo de multicanal, una vez: las tomas son las del Synthi, no las de una tarjeta.
 * - Si la tarjeta tiene menos canales que lo guardado, lo de los que faltan no se pierde. Y los
 *   canales que nunca se habían visto nacen como de serie.
 *
 * El nombre viene de cuando era una ventana aparte. Lo que se ve lo coloca SettingsModal.
 */

import { t, getLocale, onLocaleChange, rotular } from '../i18n/index.js';
import { createLogger } from '../utils/logger.js';
import { latenciaElegida } from '../utils/audio.js';
import { COLCHONES, buscarLatencia } from '../utils/pruebaLatencia.js';
import { TOMAS, esTarjetaNuestra, hayMulticanal } from '../multicanal.js';
import { STORAGE_KEYS, OUTPUT_CHANNELS, INPUT_CHANNELS, DEFAULT_PHYSICAL_CHANNELS } from '../utils/constants.js';
import { el, grupo, fila, interruptor, desplegable, filaBoton, filaSigue, subpagina, boton, parrafo, detalleDe, escribir } from './ajustes/piezas.js';
import { crearMatriz } from './ajustes/matrizConexiones.js';
import { showToast } from './toast.js';

const log = createLogger('AudioSettingsModal');

/** Las cuatro mezclas estéreo, en el orden de STEREO_BUS_ROUTING. */
export const MEZCLAS = ['Pan 1-4 L', 'Pan 1-4 R', 'Pan 5-8 L', 'Pan 5-8 R'];
const ENVIOS = 4;
/** Los de MIC AMP. De serie, el 1 va al INPUT 1 y el 2 al 2 (Handbook, PDF 17). */
const MICROS = 2;
const numeradas = (nombre, n) => Array.from({ length: n }, (_, i) => `${nombre} ${i + 1}`);

/** El rótulo de un búfer: sus ms, o su nombre si los pone el navegador (`interactive`; y `balanced` y `playback`, de cuando se ofrecían). */
const rotuloDeLatencia = (valor) => Number(valor) ? `${Math.round(1000 * valor)} ms` : t(`audio.latency.${valor}`);
/** Dos colchones que se llevan menos que esto son el mismo, para quien toca */
const CASI_IGUAL_MS = 3;

const nunca = () => false;

/** Una opción del desplegable del búfer. Los rótulos los pone `_refrescar`, que cambian con el idioma. */
function opcionDeLatencia(valor) {
  const o = el('option');
  o.value = valor;
  return o;
}

export class AudioSettingsModal {
  /**
   * @param {Object} options
   * @param {number} [options.outputCount=8] - Canales de salida del Synthi
   * @param {number} [options.inputCount=8] - Amplificadores de entrada
   * @param {number} [options.physicalChannels=2] - Canales de la tarjeta de salida
   * @param {string[]} [options.channelLabels]
   * @param {number} [options.physicalInputChannels=2]
   * @param {string[]} [options.inputChannelLabels]
   * @param {Function} [options.onRoutingChange] - (canal, ganancias[]) al motor. Los demás `on…RoutingChange`, igual
   * @param {Function} [options.onOutputDeviceChange] - (deviceId)
   * @param {Function} [options.onOutputModeChange] - ('stereo' | 'multichannel')
   * @param {Function} [options.onInputDeviceChange] - (deviceId)
   * @param {Function} [options.onMicrophoneGranted]
   * @param {Function} [options.onMicDestinationChange] - (micro, entrada) del MIC AMP
   * @param {{apuntarAccion: Function}} [options.historial]
   * @param {() => AudioContext|null} [options.contexto] - El del Synthi, para decir lo que tarda de verdad
   * @param {Function} [options.buscarLatencia] - La prueba (utils/pruebaLatencia.js)
   */
  constructor(options = {}) {
    this.outputCount = options.outputCount ?? OUTPUT_CHANNELS;
    this.inputCount = options.inputCount ?? INPUT_CHANNELS;
    this.physicalChannels = options.physicalChannels ?? DEFAULT_PHYSICAL_CHANNELS;
    this.channelLabels = options.channelLabels ?? ['L', 'R'];
    this.physicalInputChannels = options.physicalInputChannels ?? 2;
    this.inputChannelLabels = options.inputChannelLabels ?? ['L', 'R'];
    for (const aviso of ['onRoutingChange', 'onStereoBusRoutingChange', 'onTreatmentSendRoutingChange',
      'onInputRoutingChange', 'onTreatmentReturnRoutingChange', 'onInputMultichannelRoutingChange',
      'onTreatmentReturnMultichannelRoutingChange', 'onMicRoutingChange', 'onMicMultichannelRoutingChange',
      'onMicDestinationChange', 'onOutputDeviceChange', 'onOutputModeChange',
      'onInputDeviceChange', 'onMicrophoneGranted']) this[aviso] = options[aviso];
    /** Donde se apuntan los cambios para deshacerlos (state/undoRedoManager.js), o nada */
    this.historial = options.historial ?? null;
    this._contexto = options.contexto ?? (() => null);
    this._buscarLatencia = options.buscarLatencia ?? buscarLatencia;
    /** La prueba en marcha (AbortController), por dónde va, y lo último que ha dicho */
    this._prueba = this._avance = this._resultado = null;

    // El modo elegido; el que hay de verdad se sabe al detectar los canales
    this.outputMode = this.savedOutputMode = localStorage.getItem(STORAGE_KEYS.OUTPUT_MODE) || 'stereo';
    this.multichannelAvailable = false;

    this.selectedOutputDevice = localStorage.getItem(STORAGE_KEYS.OUTPUT_DEVICE) || 'default';
    this.selectedInputDevice = localStorage.getItem(STORAGE_KEYS.INPUT_DEVICE) || 'default';
    this.availableOutputDevices = [];
    this.availableInputDevices = [];
    /** De qué tarjeta son las conexiones que hay puestas */
    this._tarjetaSalida = this.selectedOutputDevice;
    this._tarjetaEntrada = this.selectedInputDevice;

    // Solo vale para esta sesión: el permiso se cambia fuera, y no avisa a nadie
    this._micDenegado = false;
    localStorage.removeItem(STORAGE_KEYS.MIC_PERMISSION_DENIED);

    this.inputMultichannelLabels = TOMAS.entradas;
    this._latenciaAlArrancar = latenciaElegida();

    // Las de salida, al saber qué canales hay (updatePhysicalChannels)
    this.outputRouting = null;
    this.stereoBusRouting = this._leer('stereoBusRouting');
    this.treatmentSendRouting = this._leer('treatmentSendRouting');
    for (const nombre of [...DE_ENTRADA, ...DE_TOMAS]) this[nombre] = this._leer(nombre);
    this.micDestinos = this._leerDestinos();

    this._unsubscribeLocale = onLocaleChange(() => this._refrescar());
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // LAS CONEXIONES
  // ═══════════════════════════════════════════════════════════════════════════

  /**
   * Cómo es una tabla: dónde se guarda, cuánto mide, cómo es de serie y a quién se avisa.
   * @param {string} nombre - El de la propiedad que la lleva
   */
  _tabla(nombre) {
    const K = STORAGE_KEYS;
    const multi = this.outputMode === 'multichannel';
    const salida = { columnas: this.physicalChannels, tarjeta: multi ? null : this._tarjetaSalida };
    const entrada = { filas: this.physicalInputChannels, tarjeta: this._tarjetaEntrada };
    const tomasEntrada = { filas: this.inputMultichannelLabels.length, tarjeta: null };
    switch (nombre) {
      case 'outputRouting': return {
        ...salida, filas: this.outputCount, aviso: 'onRoutingChange',
        clave: multi ? K.AUDIO_ROUTING_MULTICHANNEL : K.AUDIO_ROUTING,
        // En estéreo se oye por las mezclas: los canales sueltos, sin conectar
        deSerie: multi ? (bus, ch) => ch === MEZCLAS.length + bus : nunca
      };
      case 'stereoBusRouting': return {
        ...salida, filas: MEZCLAS.length, aviso: 'onStereoBusRoutingChange',
        clave: multi ? K.STEREO_BUS_ROUTING_MULTICHANNEL : K.STEREO_BUS_ROUTING,
        deSerie: multi ? (bus, ch) => ch === bus : (bus, ch) => ch === bus % 2
      };
      case 'treatmentSendRouting': return {
        ...salida, filas: ENVIOS, aviso: 'onTreatmentSendRoutingChange',
        clave: multi ? K.TREATMENT_SEND_ROUTING_MULTICHANNEL : K.TREATMENT_SEND_ROUTING,
        // Los envíos tienen toma propia cuando hay dieciséis
        deSerie: multi ? (envio, ch) => ch === MEZCLAS.length + this.outputCount + envio : nunca
      };
      case 'inputRouting': return {
        ...entrada, columnas: this.inputCount, aviso: 'onInputRoutingChange',
        clave: K.INPUT_ROUTING, deSerie: (ch, amp) => ch === amp
      };
      case 'treatmentReturnRouting': return {
        ...entrada, columnas: ENVIOS, aviso: 'onTreatmentReturnRoutingChange',
        clave: K.TREATMENT_RETURN_ROUTING, deSerie: nunca
      };
      case 'inputMultichannelRouting': return {
        ...tomasEntrada, columnas: this.inputCount, aviso: 'onInputMultichannelRoutingChange',
        clave: K.INPUT_ROUTING_MULTICHANNEL, deSerie: (toma, amp) => toma === amp
      };
      case 'treatmentReturnMultichannelRouting': return {
        ...tomasEntrada, columnas: ENVIOS, aviso: 'onTreatmentReturnMultichannelRoutingChange',
        clave: K.TREATMENT_RETURN_ROUTING_MULTICHANNEL, deSerie: (toma, retorno) => toma === this.inputCount + retorno
      };
      case 'micRouting': return {
        ...entrada, columnas: MICROS, aviso: 'onMicRoutingChange', clave: K.MIC_ROUTING, deSerie: nunca
      };
      case 'micMultichannelRouting': return {
        ...tomasEntrada, columnas: MICROS, aviso: 'onMicMultichannelRoutingChange',
        clave: K.MIC_ROUTING_MULTICHANNEL, deSerie: (toma, micro) => toma === this.inputCount + ENVIOS + micro
      };
      default: throw new Error(`no hay ninguna tabla «${nombre}»`);
    }
  }

  /** La clave de una tabla para la tarjeta que toca. */
  _clave({ clave, tarjeta }) {
    return tarjeta && tarjeta !== 'default' ? `${clave}@${tarjeta}` : clave;
  }

  /** Lo guardado en una clave, o null si no hay nada que valga. */
  _guardado(clave) {
    try {
      const matriz = JSON.parse(localStorage.getItem(clave));
      if (!Array.isArray(matriz)) return null;
      // Las de antes de haber más de dos canales: { left, right }
      return matriz.map(f => Array.isArray(f) ? f : typeof f?.left === 'boolean' ? [f.left, f.right] : null);
    } catch (e) {
      log.warn(` ${clave}: no se entiende lo guardado, se parte de cero`, e);
      return null;
    }
  }

  _deSerie(nombre) {
    const { filas, columnas, deSerie } = this._tabla(nombre);
    return Array.from({ length: filas }, (_, f) => Array.from({ length: columnas }, (_, c) => deSerie(f, c)));
  }

  _leer(nombre) {
    const tabla = this._tabla(nombre);
    const guardada = this._guardado(this._clave(tabla)) ?? this._guardado(tabla.clave);
    return this._deSerie(nombre).map((deSerie, f) =>
      deSerie.map((v, c) => c < (guardada?.[f]?.length ?? 0) ? guardada[f][c] === true : v));
  }

  _guardar(nombre) {
    const clave = this._clave(this._tabla(nombre));
    const matriz = this[nombre];
    // Lo de los canales que ahora no hay, detrás
    const antes = this._guardado(clave) ?? [];
    const entera = Array.from({ length: Math.max(matriz.length, antes.length) }, (_, f) =>
      matriz[f] ? [...matriz[f], ...(antes[f] ?? []).slice(matriz[f].length)] : antes[f] ?? []);
    this._escribir(clave, JSON.stringify(entera));
  }

  _escribir(clave, valor) {
    try {
      localStorage.setItem(clave, valor);
    } catch (e) {
      log.warn(` ${clave}: no se ha podido guardar`, e);
    }
  }

  /** Vuelve a leer unas tablas. Lo que una tarjeta hereda pasa a ser suyo, para que no cambie con la otra. */
  _cargar(...nombres) {
    for (const nombre of nombres) {
      const tabla = this._tabla(nombre);
      const suya = this._clave(tabla);
      if (suya !== tabla.clave && !this._guardado(suya) && this._guardado(tabla.clave)) {
        this._escribir(suya, localStorage.getItem(tabla.clave));
      }
      this[nombre] = this._leer(nombre);
    }
  }

  _ganancias(filaDeTabla) {
    return (filaDeTabla ?? []).map(puesta => puesta ? 1.0 : 0.0);
  }

  /** Manda una tabla al motor. */
  _aplicar(nombre, aviso = this[this._tabla(nombre).aviso]) {
    if (typeof aviso !== 'function') return;
    this[nombre]?.forEach((f, i) => aviso(i, this._ganancias(f)));
  }

  /** Pone o quita un cruce, lo guarda y lo aplica. @returns {boolean} cómo queda */
  _cambiar(nombre, f, c) {
    this.conHistorial(() => {
      this[nombre][f][c] = !this[nombre][f][c];
      this._guardar(nombre);
      this[this._tabla(nombre).aviso]?.(f, this._ganancias(this[nombre][f]));
    });
    this._avisar();
    return this[nombre][f][c];
  }

  /** Lo mismo desde fuera de la matriz: que quede así, y que se vea. @returns {boolean} si ha cambiado algo */
  ponerCruce(nombre, f, c, puesto) {
    if (!this[nombre]?.[f] || this[nombre][f][c] === undefined || this[nombre][f][c] === puesto) return false;
    this._cambiar(nombre, f, c);
    this._pintarMatrices();
    return true;
  }

  /** Lo que venga de serie en un cruce. */
  esDeSerie(nombre, f, c) { return this._tabla(nombre).deSerie(f, c); }

  _avisar() { document.dispatchEvent(new CustomEvent('synth:conexionesChange')); }

  // ─── Deshacer ───
  // Las conexiones son de cada tarjeta y no van en el patch: el paso guarda lo escrito en cada clave,
  // y así se puede deshacer aunque entretanto se haya cambiado de tarjeta.

  _claves() {
    const claves = [...DE_SALIDA, ...DE_ENTRADA, ...DE_TOMAS].map(nombre => this._clave(this._tabla(nombre)));
    return [...claves, STORAGE_KEYS.MIC_DESTINATIONS];
  }

  /** Hace un cambio en las conexiones y lo apunta como un solo paso, si cambia algo. */
  conHistorial(hacer) {
    if (!this.historial || this._apuntando) return hacer();
    this._apuntando = true;
    const claves = this._claves();
    const leer = () => new Map(claves.map(clave => [clave, localStorage.getItem(clave)]));
    const antes = leer();
    try {
      return hacer();
    } finally {
      this._apuntando = false;
      const despues = leer();
      const cambiadas = claves.filter(clave => antes.get(clave) !== despues.get(clave));
      if (cambiadas.length) {
        const volver = (foto) => () => this._ponerLoGuardado(new Map(cambiadas.map(clave => [clave, foto.get(clave)])));
        this.historial.apuntarAccion({ deshacer: volver(antes), rehacer: volver(despues) });
      }
    }
  }

  _ponerLoGuardado(foto) {
    for (const [clave, valor] of foto) {
      if (valor === null) localStorage.removeItem(clave);
      else this._escribir(clave, valor);
    }
    for (const nombre of [...DE_SALIDA, ...DE_ENTRADA, ...DE_TOMAS]) {
      if (!this[nombre] || !foto.has(this._clave(this._tabla(nombre)))) continue;
      this[nombre] = this._leer(nombre);
      this._aplicar(nombre);
    }
    if (foto.has(STORAGE_KEYS.MIC_DESTINATIONS)) {
      this.micDestinos = this._leerDestinos();
      this.applyMicDestinationsToEngine();
    }
    this._refrescar();
  }

  // ─── MIC AMP: a qué INPUT va cada amplificador ───

  _leerDestinos() {
    const guardados = this._guardadoSuelto(STORAGE_KEYS.MIC_DESTINATIONS);
    return Array.from({ length: MICROS }, (_, i) => {
      const d = guardados?.[i];
      return Number.isInteger(d) && d >= 0 && d < this.inputCount ? d : i;
    });
  }

  _guardadoSuelto(clave) {
    try { return JSON.parse(localStorage.getItem(clave)); } catch { return null; }
  }

  ponerDestinoDeMicro(micro, entrada) {
    if (this.micDestinos[micro] === entrada || !(entrada >= 0 && entrada < this.inputCount)) return;
    this.conHistorial(() => {
      this.micDestinos[micro] = entrada;
      this._escribir(STORAGE_KEYS.MIC_DESTINATIONS, JSON.stringify(this.micDestinos));
      this.onMicDestinationChange?.(micro, entrada);
    });
    this._refrescar();
  }

  applyMicDestinationsToEngine() { this.micDestinos.forEach((entrada, i) => this.onMicDestinationChange?.(i, entrada)); }

  /** Vuelve a lo de serie, también en los canales que ahora no hay. */
  _restablecer(...nombres) {
    this.conHistorial(() => {
      for (const nombre of nombres) {
        localStorage.removeItem(this._clave(this._tabla(nombre)));
        this[nombre] = this._deSerie(nombre);
        this._guardar(nombre);
        this._aplicar(nombre);
      }
      if (nombres.some(nombre => nombre.startsWith('mic'))) {
        localStorage.removeItem(STORAGE_KEYS.MIC_DESTINATIONS);
        this.micDestinos = this._leerDestinos();
        this.applyMicDestinationsToEngine();
      }
    });
    this._refrescar();
  }

  resetRoutingToDefaults() { this._restablecer(...DE_SALIDA); }
  resetInputRoutingToDefaults() { this._restablecer(...DE_ENTRADA); }
  resetInputMultichannelRoutingToDefaults() { this._restablecer(...DE_TOMAS); }
  /** Las conexiones de los enchufes de un panel de la regleta (A, B o C). */
  resetPanelRoutingToDefaults(panelId) { this._restablecer(...DE_PLACA[panelId]); }

  // ─── Lo que cambia por fuera: canales, modo y tarjeta ───

  /**
   * La tarjeta de salida tiene estos canales. Carga sus conexiones, o las del multicanal.
   * No las aplica: el motor se está rehaciendo, y quien llama lo hace después.
   */
  updatePhysicalChannels(channelCount, labels, isMultichannel = false) {
    const primera = !this.outputRouting;
    const modo = isMultichannel ? 'multichannel' : 'stereo';
    // Al arrancar no se toca el modo guardado: aún no se sabe qué aparato hay
    if (!primera && modo !== this._modoPuesto) localStorage.setItem(STORAGE_KEYS.OUTPUT_MODE, modo);
    this.outputMode = this._modoPuesto = modo;
    this.physicalChannels = channelCount;
    this.channelLabels = labels || this._nombresDeCanales(channelCount);
    this._cargar(...DE_SALIDA);
    this._refrescar();
  }

  /** La entrada del sistema tiene estos canales. Las conexiones las aplica quien llama. */
  updatePhysicalInputChannels(channelCount, labels) {
    this.physicalInputChannels = channelCount;
    this.inputChannelLabels = labels || (channelCount === 1 ? ['Mono'] : channelCount === 2 ? ['L', 'R'] : numeradas('In', channelCount));
    this._cargar(...DE_ENTRADA);
    this._refrescar();
  }

  /**
   * Suena por esta tarjeta (la elegida, o la de por defecto si la elegida no está): sus conexiones.
   * @param {string} deviceId
   */
  ponerTarjetaSalida(deviceId) {
    const id = deviceId || 'default';
    if (id === this._tarjetaSalida) return;
    this._tarjetaSalida = id;
    if (this.outputMode === 'multichannel' || !this.outputRouting) return;
    this._cargar(...DE_SALIDA);
    DE_SALIDA.forEach(nombre => this._aplicar(nombre));
    this._refrescar();
  }

  /** Lo mismo para la entrada. */
  ponerTarjetaEntrada(deviceId) {
    const id = deviceId || 'default';
    if (id === this._tarjetaEntrada) return;
    this._tarjetaEntrada = id;
    this._cargar(...DE_ENTRADA);
    DE_ENTRADA.forEach(nombre => this._aplicar(nombre));
    this._refrescar();
  }

  _nombresDeCanales(count) {
    const conocidas = {
      1: ['Mono'],
      2: ['L', 'R'],
      4: ['FL', 'FR', 'RL', 'RR'],
      6: ['FL', 'FR', 'C', 'LFE', 'RL', 'RR'],
      8: ['FL', 'FR', 'C', 'LFE', 'RL', 'RR', 'SL', 'SR']
    };
    return conocidas[count] || numeradas('Ch', count);
  }

  // ─── Para el motor ───

  /**
   * @param {(bus: number, ganancias: number[]) => ({ignored?: number[]}|void)} applyFn
   * @returns {{warnings: string[]}} los canales que el motor no tiene
   */
  applyRoutingToEngine(applyFn) {
    const warnings = [];
    this._aplicar('outputRouting', (bus, ganancias) => {
      const ignorados = applyFn(bus, ganancias)?.ignored ?? [];
      if (ignorados.length) warnings.push(`Out ${bus + 1}: canales ${ignorados.map(c => this.channelLabels[c] || c + 1).join(', ')} ignorados`);
    });
    return { warnings };
  }

  applyStereoBusRoutingToEngine(applyFn) { this._aplicar('stereoBusRouting', applyFn); }
  applyTreatmentSendRoutingToEngine(applyFn) { this._aplicar('treatmentSendRouting', applyFn); }
  applyInputRoutingToEngine() { this._aplicar('inputRouting'); }
  applyTreatmentReturnRoutingToEngine() { this._aplicar('treatmentReturnRouting'); }
  applyInputMultichannelRoutingToEngine() { this._aplicar('inputMultichannelRouting'); }
  applyTreatmentReturnMultichannelRoutingToEngine() { this._aplicar('treatmentReturnMultichannelRouting'); }
  applyMicRoutingToEngine(multichannel = false) { this._aplicar(multichannel ? 'micMultichannelRouting' : 'micRouting'); }

  /** ¿Le llega algo a este retorno? */
  isTreatmentReturnRouted(index, multichannel = false) {
    const tabla = multichannel ? this.treatmentReturnMultichannelRouting : this.treatmentReturnRouting;
    return tabla.some(f => f?.[index] === true);
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // MODO Y TARJETAS
  // ═══════════════════════════════════════════════════════════════════════════

  /**
   * Estéreo por una tarjeta, o multicanal: cada salida del Synthi por su toma (Electron en Linux).
   * @param {'stereo'|'multichannel'} mode
   * @param {boolean} [notify=true] - false si es para deshacer un intento
   */
  setOutputMode(mode, notify = true) {
    if (mode === this.outputMode || (mode === 'multichannel' && !this.multichannelAvailable)) {
      this._refrescar();
      return;
    }
    this.savedOutputMode = mode;
    localStorage.setItem(STORAGE_KEYS.OUTPUT_MODE, mode);
    log.info(` Output mode changed to: ${mode}`);
    this.outputMode = mode;
    // Las conexiones llegan con los canales; mientras, las de ese modo con los que hay
    if (this.outputRouting) this._cargar(...DE_SALIDA);
    this._refrescar();
    if (notify) this.onOutputModeChange?.(mode);
  }

  /** Lo que ha quedado puesto, aunque no se haya elegido aquí. */
  setSelectedOutputDevice(deviceId) {
    this.selectedOutputDevice = deviceId;
    localStorage.setItem(STORAGE_KEYS.OUTPUT_DEVICE, deviceId);
    this.ponerTarjetaSalida(deviceId);
    this._refrescar();
  }

  isMicrophonePermissionDenied() {
    return this._micDenegado;
  }

  markMicrophonePermissionDenied() {
    this._micDenegado = true;
    this._refrescar();
  }

  clearMicrophonePermissionDenied() {
    this._micDenegado = false;
    this._refrescar();
  }

  /** Mira qué tarjetas hay. */
  async refreshDevices() {
    try {
      const todas = await navigator.mediaDevices.enumerateDevices();
      // Sin permiso vienen sin identificador ni nombre: no se puede elegir ninguna. La «default» ya
      // está la primera, y las del Synthi son para el multicanal
      const elegibles = todas.filter(d => d.deviceId && d.deviceId !== 'default' && !esTarjetaNuestra(d.label));
      this.availableOutputDevices = elegibles.filter(d => d.kind === 'audiooutput');
      this.availableInputDevices = elegibles.filter(d => d.kind === 'audioinput');
      this._hasMediaPermission = todas.some(d => d.label);
      this.multichannelAvailable = hayMulticanal();
    } catch (e) {
      log.warn(' Error enumerating devices:', e);
    }
    this._refrescar();
  }

  /**
   * Pide el micrófono: hace falta para la entrada y para saber cómo se llaman las tarjetas.
   * Se pregunta con getUserMedia y no con la Permissions API, que en algunos Android dice
   * «denegado» cuando se acaba de conceder.
   */
  async pedirMicrofono() {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.getTracks().forEach(pista => pista.stop());
      this._micDenegado = false;
      this.onMicrophoneGranted?.();
    } catch (err) {
      log.warn(' getUserMedia error:', err.name, err.message);
      // Que no haya micrófono no es que se haya denegado
      this._micDenegado = err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError';
    }
    await this.refreshDevices();
  }

  _elegirSalida(deviceId) {
    this.selectedOutputDevice = deviceId;
    localStorage.setItem(STORAGE_KEYS.OUTPUT_DEVICE, deviceId);
    this.ponerTarjetaSalida(deviceId);
    this._refrescar();
    this.onOutputDeviceChange?.(deviceId);
  }

  _elegirEntrada(deviceId) {
    this.selectedInputDevice = deviceId;
    localStorage.setItem(STORAGE_KEYS.INPUT_DEVICE, deviceId);
    this.ponerTarjetaEntrada(deviceId);
    this._refrescar();
    this.onInputDeviceChange?.(deviceId);
  }

  /** ¿Toca el teclado superior el programa aparte? De fábrica, no. */
  get sonidoNativo() { return localStorage.getItem(STORAGE_KEYS.SONIDO_NATIVO) === 'true'; }

  ponerSonidoNativo(si) {
    localStorage.setItem(STORAGE_KEYS.SONIDO_NATIVO, String(si));
    this.onSonidoNativoChange?.(si);
  }

  /** Se ha quedado sin programa. Va por el control, que así se entera también el menú de escritorio. */
  apagarSonidoNativo() {
    const control = this._vista?.nativo?.control;
    if (!control) return this.ponerSonidoNativo(false);
    control.checked = false;
    control.dispatchEvent(new window.Event('change', { bubbles: true }));
  }

  /** Los bloques de sonido cortos: los guarda la aplicación de escritorio, y valen al volver a abrirla. */
  _ponerBloquesCortos(control) {
    const si = control.checked;
    if (si === this._bloquesCortos) return;
    const motivo = window.bloquesCortosAPI.poner(si);
    if (!motivo) {
      this._bloquesCortos = si;
      return;
    }
    showToast(t('audio.shortBlocks.error', { reason: motivo }), { level: 'error', duration: 10000 });
    control.checked = !si;
    // Para el menú de escritorio, que ya la tiene cambiada
    control.dispatchEvent(new window.Event('change', { bubbles: true }));
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // LO QUE SE VE
  // ═══════════════════════════════════════════════════════════════════════════

  /** Las filas de Ajustes → Audio, con sus dos páginas de conexiones. */
  createEmbeddableContent() {
    const modo = desplegable({
      id: 'output-mode',
      nombre: 'audio.mode.title',
      opciones: [['stereo', 'audio.mode.stereo'], ['multichannel', 'audio.mode.multichannel']]
    });
    modo.control.addEventListener('change', () => this.setOutputMode(modo.control.value));
    const salida = desplegable({ id: 'output-device', nombre: 'audio.device.output' });
    salida.control.addEventListener('change', () => this._elegirSalida(salida.control.value));
    // Solo en el escritorio, y si el programa está: en los demás sitios no hay ni fila
    const nativo = window.sonidoNativoAPI?.posible
      ? interruptor({ id: 'sonidoNativoCheckbox', nombre: 'audio.native.title', detalle: 'audio.native.description' })
      : null;
    nativo?.control.addEventListener('change', () => this.ponerSonidoNativo(nativo.control.checked));
    const entrada = desplegable({ id: 'input-device', nombre: 'audio.device.input' });
    entrada.control.addEventListener('change', () => this._elegirEntrada(entrada.control.value));
    const permiso = filaBoton({
      nombre: 'audio.inputs.enable',
      detalle: 'audio.inputs.permission',
      boton: 'audio.inputs.allow',
      alPulsar: () => this.pedirMicrofono()
    });

    const latencia = desplegable({
      id: 'webAudioLatencySelect',
      nombre: 'audio.latency.webAudio',
      detalle: 'audio.latency.description'
    });
    latencia.control.append(...COLCHONES.map(opcionDeLatencia));
    this._ensenarLatencia(latencia.control, latenciaElegida());
    latencia.control.addEventListener('change', () => {
      localStorage.setItem(STORAGE_KEYS.LATENCY_MODE, latencia.control.value);
      this._refrescar();
    });
    // Solo en el escritorio con Linux
    const cortos = window.bloquesCortosAPI?.posible
      ? interruptor({ id: 'bloquesCortosCheckbox', nombre: 'audio.shortBlocks.title', detalle: 'audio.shortBlocks.description' })
      : null;
    if (cortos) {
      this._bloquesCortos ??= window.bloquesCortosAPI.activo;
      cortos.control.checked = this._bloquesCortos;
      cortos.control.addEventListener('change', () => this._ponerBloquesCortos(cortos.control));
    }
    const total = el('span', 'settings-row__value');
    const ahora = el('span', 'settings-row__value');
    const prueba = filaBoton({
      nombre: 'audio.latency.test',
      detalle: 'audio.latency.test.description',
      boton: 'audio.latency.test.start',
      alPulsar: () => this._prueba ? this.cancelarPrueba() : this.probarLatencia()
    });
    prueba.control.id = 'latencyTestButton';
    const barra = el('progress', 'settings-progress');
    barra.max = 1;
    const usar = boton('audio.latency.test.use', () => this._usarLaPropuesta());
    usar.id = 'latencyTestUse';
    const resultado = fila({ control: [barra, usar], clase: 'settings-row--result' });
    detalleDe(resultado).setAttribute('role', 'status');

    const irSalida = filaSigue({ nombre: 'audio.outputs.title', subpagina: 'conexiones-salida' });
    const irEntrada = filaSigue({ nombre: 'audio.inputs.title', subpagina: 'conexiones-entrada' });
    const tarjetaSalida = el('p', 'settings-connections__device');
    const tarjetaEntrada = el('p', 'settings-connections__device');
    const micros = Array.from({ length: MICROS }, (_, i) => {
      const d = desplegable({ id: `mic-destino-${i + 1}`, nombre: `audio.mic.${i + 1}` });
      d.control.replaceChildren(...numeradas('INPUT', this.inputCount).map((nombre, n) => {
        const o = el('option', '', nombre);
        o.value = String(n);
        return o;
      }));
      d.control.addEventListener('change', () => this.ponerDestinoDeMicro(i, Number(d.control.value)));
      return d;
    });
    this.matrixContainer = el('div', 'settings-connections');
    this.inputMatrixContainer = el('div', 'settings-connections');

    this._vista = {
      modo, salida, nativo, entrada, permiso, latencia, total, ahora, prueba, barra, usar, resultado,
      ahoraFila: fila({ nombre: 'audio.latency.now', control: [ahora] }),
      totalFila: fila({ nombre: 'audio.latency.total', control: [total] }),
      irSalida, irEntrada, tarjetaSalida, tarjetaEntrada, micros
    };
    const v = this._vista;
    const contenido = el('div', 'audio-settings-content',
      grupo('audio.group.output', modo.fila, salida.fila, nativo?.fila, irSalida),
      grupo('audio.group.input', permiso.fila, entrada.fila, irEntrada),
      grupo('audio.latency.title', latencia.fila, v.ahoraFila, v.totalFila, prueba.fila, resultado, cortos?.fila),
      subpagina('conexiones-salida', 'audio.outputs.title',
        tarjetaSalida, parrafo('audio.outputs.description'), this.matrixContainer,
        el('div', 'settings-actions', boton('audio.outputs.reset', () => this.resetRoutingToDefaults()))),
      subpagina('conexiones-entrada', 'audio.inputs.title',
        tarjetaEntrada, parrafo('audio.inputs.description'), this.inputMatrixContainer,
        grupo('audio.mic.title', ...micros.map(m => m.fila)),
        el('div', 'settings-actions', boton('audio.inputs.reset', () => {
          if (this.outputMode === 'multichannel') this.resetInputMultichannelRoutingToDefaults();
          else this.resetInputRoutingToDefaults();
        }))));
    this._refrescar();
    this.refreshDevices();
    return contenido;
  }

  /** Pone lo que se ve como está lo de dentro. */
  _refrescar() {
    this._avisar();
    const v = this._vista;
    if (!v) return;
    const multi = this.outputMode === 'multichannel';

    // En la web no hay multicanal que ofrecer; en el escritorio sale aunque falte algo, y lo dice
    v.modo.fila.hidden = !multi && !window.multicanalAPI;
    v.modo.control.value = this.outputMode;
    v.modo.control.options[1].disabled = !this.multichannelAvailable && !multi;
    escribir(detalleDe(v.modo.fila), multi ? t('audio.mode.multichannel.desc') : this.multichannelAvailable ? '' : t('audio.mode.unavailable'));

    if (v.nativo) v.nativo.control.checked = this.sonidoNativo;

    this._ponerTarjetas(v.salida, this.availableOutputDevices, this.selectedOutputDevice);
    this._ponerTarjetas(v.entrada, this.availableInputDevices, this.selectedInputDevice);
    v.salida.fila.hidden = v.entrada.fila.hidden = multi;
    v.permiso.fila.hidden = multi || (this._hasMediaPermission && !this._micDenegado);
    escribir(detalleDe(v.permiso.fila), t(this._micDenegado ? 'audio.permission.denied.message' : 'audio.inputs.permission'));
    detalleDe(v.permiso.fila).classList.toggle('settings-row__detail--warning', this._micDenegado);

    const ms = this._pintarLoQueTarda();
    this._pintarPrueba();
    for (const o of v.latencia.control.options) o.textContent = rotuloDeLatencia(o.value);
    // El contexto de audio ya nació con la otra
    const pendiente = v.latencia.control.value !== this._latenciaAlArrancar;
    escribir(detalleDe(v.latencia.fila), t(!pendiente ? 'audio.latency.description'
      : window.electronAPI ? 'audio.latency.restartRequired' : 'audio.latency.reloadRequired'));
    detalleDe(v.latencia.fila).classList.toggle('settings-row__detail--warning', pendiente);
    v.totalFila.hidden = !multi || !ms;
    // Lo que se tarda en pasar de una tarjeta a la otra
    v.total.textContent = `~${Math.round(2 * ms) + 3} ms`;

    const salida = `${this._nombreDeTarjeta(this.availableOutputDevices, this._tarjetaSalida)} · ${t('audio.channels', { n: this.physicalChannels })}`;
    const entrada = `${this._nombreDeTarjeta(this.availableInputDevices, this._tarjetaEntrada)} · ${t('audio.channels', { n: multi ? this.inputMultichannelLabels.length : this.physicalInputChannels })}`;
    escribir(detalleDe(v.irSalida), salida);
    escribir(detalleDe(v.irEntrada), entrada);
    escribir(v.tarjetaSalida, salida);
    escribir(v.tarjetaEntrada, entrada);
    v.micros.forEach(({ control }, i) => { control.value = String(this.micDestinos[i]); });
    this._pintarMatrices();
  }

  // ─── La latencia ───

  /** Pone el desplegable en ese valor. El que no es de los que se ofrecen, guardado de otra versión, se añade: sigue valiendo. */
  _ensenarLatencia(control, valor) {
    if (![...control.options].some(o => o.value === valor)) control.append(opcionDeLatencia(valor));
    control.value = valor;
  }

  /** Lo que dice el contexto en marcha, no lo elegido. Devuelve su colchón en ms, o 0 si no lo dice. */
  _pintarLoQueTarda() {
    const v = this._vista, ctx = this._contexto();
    // Con los 16 canales hay tarjetas virtuales y otra detrás, que el contexto no cuenta: decía 39 ms y eran 77
    const colchon = 1000 * (ctx?.baseLatency || 0), hastaSonar = this.outputMode === 'multichannel' ? 0 : 1000 * (ctx?.outputLatency || 0);
    v.ahoraFila.hidden = !colchon && !hastaSonar;
    // Hay navegadores que no cuentan lo que pone el aparato, y dicen menos que el colchón
    const entero = hastaSonar > colchon;
    v.ahora.textContent = `~${Math.round(entero ? hastaSonar : colchon)} ms`;
    // El navegador redondea lo que se le pide: aquí, lo que ha dado
    const khz = ((ctx?.sampleRate || 0) / 1000).toLocaleString(getLocale());
    escribir(detalleDe(v.ahoraFila), !colchon ? `${khz} kHz`
      : t(`audio.latency.now.${entero ? 'buffer' : 'onlyBuffer'}`, { ms: Math.round(colchon), n: Math.round(ctx.baseLatency * ctx.sampleRate), khz }));
    return colchon;
  }

  /** Busca la latencia más corta que aguanta este aparato, y la propone: no cambia nada sola. */
  async probarLatencia() {
    if (this._prueba) return;
    const prueba = this._prueba = new AbortController();
    this._avance = this._resultado = null;
    this._pintarPrueba();
    const ctx = this._contexto();
    // Sin salida elegida es '', y puede ser un objeto si no suena por ninguna
    const sinkId = typeof ctx?.sinkId === 'string' && ctx.sinkId ? ctx.sinkId : undefined;
    const r = await this._buscarLatencia({
      señal: prueba.signal, sinkId, sampleRate: ctx?.sampleRate,
      alAvanzar: (p) => { this._avance = p; this._pintarPrueba(); }
    }).catch(e => {
      log.error('La prueba de la latencia ha fallado:', e);
      return { estado: 'noSeSabe', motivo: 'fallo' };
    });
    this._prueba = null;
    this._resultado = r;
    this._pintarPrueba();
  }

  /** También al cerrar Ajustes: nadie la vería, y gasta. */
  cancelarPrueba() {
    this._prueba?.abort();
  }

  /** Si lo que ha salido es lo que ya hay: el mismo valor, o el mismo colchón con otro nombre. */
  _yaLaTiene({ valor, ms }) {
    const elegida = latenciaElegida();
    const colchon = 1000 * (this._contexto()?.baseLatency || 0);
    return elegida === valor || (elegida === this._latenciaAlArrancar && Math.abs(colchon - ms) < CASI_IGUAL_MS);
  }

  _usarLaPropuesta() {
    const { valor } = this._resultado;
    const { control } = this._vista.latencia;
    this._resultado = null;
    this._ensenarLatencia(control, valor);
    // Como si se hubiera elegido a mano: por aquí se guarda, y se entera el menú del escritorio
    control.dispatchEvent(new window.Event('change', { bubbles: true }));
    control.focus({ preventScroll: true });
  }

  _pintarPrueba() {
    const v = this._vista;
    if (!v) return;
    const r = this._resultado, p = this._avance, enMarcha = !!this._prueba;
    const propone = r?.estado === 'bien' && !this._yaLaTiene(r);
    rotular(v.prueba.control, `audio.latency.test.${enMarcha ? 'cancel' : 'start'}`);
    v.resultado.hidden = !enMarcha && !r;
    v.barra.hidden = !enMarcha;
    v.barra.value = p?.hecho ?? 0;
    v.usar.hidden = !propone;
    const clave = !enMarcha ? (r?.estado === 'bien' ? (propone ? 'found' : 'already') : r?.motivo ?? r?.estado)
      : !p ? 'preparing' : p.vuelta === 2 ? 'trying2' : 'trying';
    const dice = clave ? t(`audio.latency.test.${clave}`, { ms: Math.round((enMarcha ? p?.ms : r.ms) ?? 0) }) : '';
    // Solo si cambia: se lee en voz alta
    if (detalleDe(v.resultado).textContent !== dice) escribir(detalleDe(v.resultado), dice);
    detalleDe(v.resultado).classList.toggle('settings-row__detail--warning', !enMarcha && !!r && !['bien', 'cancelada'].includes(r.estado));
  }

  // ─── Para la caja de conexiones de la regleta (ui/cajaDeConexiones.js) ───

  /** Una lista de tarjetas como la de aquí, para elegirla desde otro sitio. */
  ponerTarjetasEn(control, salida) {
    if (salida) this._ponerTarjetas({ control }, this.availableOutputDevices, this.selectedOutputDevice);
    else this._ponerTarjetas({ control }, this.availableInputDevices, this.selectedInputDevice);
  }

  elegirTarjeta(salida, deviceId) {
    if (salida) this._elegirSalida(deviceId);
    else this._elegirEntrada(deviceId);
  }

  /** En estéreo, lo que entra pasa por el permiso del micrófono. */
  get faltaElMicrofono() {
    return this.outputMode !== 'multichannel' && (!this._hasMediaPermission || this._micDenegado);
  }

  _ponerTarjetas({ control }, tarjetas, elegida) {
    const opcion = (valor, rotulo) => {
      const o = el('option', '', rotulo);
      o.value = valor;
      return o;
    };
    const lista = tarjetas.map(d => opcion(d.deviceId, d.label || `${t('audio.device.system')} ${d.deviceId.slice(0, 8)}…`));
    // La elegida está desenchufada: que no parezca que se ha elegido otra
    if (elegida !== 'default' && !tarjetas.some(d => d.deviceId === elegida)) lista.push(opcion(elegida, t('audio.device.missing')));
    control.replaceChildren(opcion('default', t('audio.device.default')), ...lista);
    control.value = elegida;
  }

  /** La que suena, o por la que entra el sonido. */
  nombreDeLaTarjeta(salida) {
    return salida ? this._nombreDeTarjeta(this.availableOutputDevices, this._tarjetaSalida)
      : this._nombreDeTarjeta(this.availableInputDevices, this._tarjetaEntrada);
  }

  _nombreDeTarjeta(tarjetas, id) {
    if (this.outputMode === 'multichannel') return t('audio.mode.multichannel');
    if (id === 'default') return t('audio.device.default');
    return tarjetas.find(d => d.deviceId === id)?.label || t('audio.device.missing');
  }

  _pintarMatrices() {
    if (!this._vista) return;
    if (this.outputRouting) {
      this._pintarMatriz(this.matrixContainer, {
        filas: [
          { tabla: 'stereoBusRouting', titulo: 'audio.matrix.mixes', nombres: MEZCLAS },
          { tabla: 'outputRouting', titulo: 'audio.matrix.outs', nombres: numeradas('Out', this.outputCount) },
          { tabla: 'treatmentSendRouting', titulo: 'audio.matrix.sends', nombres: numeradas('Send', ENVIOS) }
        ],
        columnas: [{ nombres: this.channelLabels.slice(0, this.physicalChannels) }]
      });
    }
    const multi = this.outputMode === 'multichannel';
    this._pintarMatriz(this.inputMatrixContainer, {
      filas: [{ nombres: multi ? this.inputMultichannelLabels.map(n => n.replace(/_/g, ' ')) : this.inputChannelLabels }],
      columnas: [
        { tabla: multi ? 'inputMultichannelRouting' : 'inputRouting', titulo: 'audio.matrix.amps', nombres: numeradas('In', this.inputCount) },
        { tabla: multi ? 'treatmentReturnMultichannelRouting' : 'treatmentReturnRouting', titulo: 'audio.matrix.returns', nombres: numeradas('Ret', ENVIOS) },
        { tabla: multi ? 'micMultichannelRouting' : 'micRouting', titulo: 'audio.matrix.mics', nombres: numeradas('Mic', MICROS) }
      ]
    });
  }

  /** Una matriz en su sitio. Las tablas van en las filas o en las columnas, una detrás de otra. */
  _pintarMatriz(sitio, { filas, columnas }) {
    const cruce = (f, c) => {
      for (const g of filas) {
        if (f < g.nombres.length) {
          if (g.tabla) return [g.tabla, f, c];
          break;
        }
        f -= g.nombres.length;
      }
      for (const g of columnas) {
        if (c < g.nombres.length) return [g.tabla, f, c];
        c -= g.nombres.length;
      }
      return null;
    };
    const { tabla } = crearMatriz({
      filas,
      columnas,
      puesta: (f, c) => {
        const [nombre, i, j] = cruce(f, c);
        return this[nombre][i]?.[j] === true;
      },
      alPulsar: (f, c) => this._cambiar(...cruce(f, c))
    });
    sitio.replaceChildren(tabla);
  }
}

const DE_SALIDA = ['outputRouting', 'stereoBusRouting', 'treatmentSendRouting'];
const DE_ENTRADA = ['inputRouting', 'treatmentReturnRouting', 'micRouting'];
const DE_TOMAS = ['inputMultichannelRouting', 'treatmentReturnMultichannelRouting', 'micMultichannelRouting'];
/** Las de los enchufes de cada panel de la regleta: las salidas, el tratamiento externo y las entradas. */
const DE_PLACA = {
  'panel-a': ['outputRouting', 'stereoBusRouting'],
  'panel-b': ['treatmentSendRouting', 'treatmentReturnRouting', 'treatmentReturnMultichannelRouting'],
  'panel-c': ['inputRouting', 'inputMultichannelRouting', 'micRouting', 'micMultichannelRouting']
};
