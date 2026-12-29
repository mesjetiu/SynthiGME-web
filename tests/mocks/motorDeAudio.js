/**
 * Un WebAudio pequeño para Node: corre los worklets, los módulos y el encaminado DE VERDAD, bloque a bloque y sin
 * navegador. Lo usan los tests que siguen la señal entera y el banco de lo que gasta el sonido (design/coste).
 *
 * Lo que tiene es lo que usa el Synthi: Gain, ConstantSource, WaveShaper (sin sobremuestreo), Biquad, Splitter, Merger,
 * AudioWorkletNode y AudioParam con sus rampas. Un lazo entre nodos da la vuelta un bloque después, como en el navegador.
 * El azar es siempre el mismo.
 */
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';

export const FS = 48000;
export const BLOQUE = 128;
const SRC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../src');

class Param {
  constructor(ctx, valor, { minValue = -3.4e38, maxValue = 3.4e38, automationRate = 'a-rate' } = {}) {
    Object.assign(this, { ctx, actual: valor, minValue, maxValue, automationRate, defaultValue: valor, eventos: [], entradas: [], uno: new Float32Array(1), muchos: new Float32Array(BLOQUE) });
  }
  get value() { return this.actual; }
  set value(v) { this.eventos = []; this.meta = null; this.actual = v; }
  _apunta(e) { this.eventos.push(e); this.eventos.sort((a, b) => a.t - b.t); return this; }
  setValueAtTime(v, t) { return this._apunta({ clase: 'salto', v, t }); }
  setTargetAtTime(v, t, tau) { return this._apunta({ clase: 'meta', v, t, tau }); }
  linearRampToValueAtTime(v, t) { return this._apunta({ clase: 'recta', v, t }); }
  cancelScheduledValues(t) { this.eventos = this.eventos.filter(e => e.t < t); return this; }

  /** El valor de este bloque: una muestra si no se mueve, 128 si sí. */
  bloque() {
    const { eventos, ctx } = this;
    const entra = ctx._sumar(this.entradas)[0];
    if (!eventos.length && !this.meta && !entra) { this.uno[0] = Math.max(this.minValue, Math.min(this.maxValue, this.actual)); return this.uno; }
    const sale = this.muchos;
    for (let i = 0; i < BLOQUE; i++) {
      const t = (ctx.cuadro + i) / FS;
      while (eventos.length && eventos[0].t <= t + 1e-9) {
        const e = eventos.shift();
        this.meta = e.clase === 'meta' ? { v: e.v, k: e.tau > 0 ? 1 - Math.exp(-1 / (e.tau * FS)) : 1 } : null;
        if (e.clase !== 'meta') this.actual = e.v;
        this.desde = null;
      }
      if (eventos[0]?.clase === 'recta') {
        this.desde ??= { v: this.actual, t };
        const e = eventos[0];
        this.actual = this.desde.v + (e.v - this.desde.v) * (t - this.desde.t) / (e.t - this.desde.t);
      } else if (this.meta) {
        this.actual += this.meta.k * (this.meta.v - this.actual);
        if (Math.abs(this.meta.v - this.actual) < 1e-7 * Math.max(1, Math.abs(this.meta.v))) { this.actual = this.meta.v; this.meta = null; }
      }
      sale[i] = Math.max(this.minValue, Math.min(this.maxValue, this.actual + (entra ? entra[i] : 0)));
    }
    if (this.automationRate === 'k-rate') { this.uno[0] = sale[0]; return this.uno; }
    return sale;
  }
}
globalThis.AudioParam ??= Param;

class Nodo {
  constructor(ctx, entradas = 1, salidas = 1) {
    this.context = ctx;
    this.entradas = Array.from({ length: entradas }, () => []);
    this.salidas = Array.from({ length: salidas }, () => [new Float32Array(BLOQUE)]);
    this.cuadro = -1;
    this.van = [];
  }
  connect(a, sale = 0, entra = 0) {
    const lista = a instanceof Param ? a.entradas : a.entradas[entra];
    if (!lista) throw new Error('esa entrada no existe');
    if (!lista.some(c => c.nodo === this && c.sale === sale)) lista.push({ nodo: this, sale });
    this.van.push(lista);
    return a;
  }
  disconnect(a, sale, entra) {
    if (typeof a === 'number') { sale = a; a = undefined; }
    const suyas = a === undefined ? this.van : a instanceof Param ? [a.entradas] : entra === undefined ? a.entradas : [a.entradas[entra]];
    let habia = false;
    for (const l of suyas) for (let i = l.length; i--;) if (l[i].nodo === this && (sale === undefined || l[i].sale === sale)) { l.splice(i, 1); habia = true; }
    if (a !== undefined && !habia) throw new Error('no estaba conectado');
  }
  /** Lo calcula, si no está hecho ya en este bloque. En un lazo se lee lo del bloque anterior. */
  _al_dia() {
    if (this.cuadro === this.context.cuadro) return;
    this.cuadro = this.context.cuadro;
    this._hacer();
  }
  _una(n = 0) { return this.context._sumar(this.entradas[n])[0]; }
}

class Gain extends Nodo {
  constructor(ctx) { super(ctx); this.gain = new Param(ctx, 1); }
  _hacer() {
    const g = this.gain.bloque().slice(), entran = this.context._sumar(this.entradas[0]);
    // Sin nada que le entre da un canal en silencio, no «nada»: es lo que ve un worklet en una toma sin pin
    if (!entran.length) { this.salidas[0] = [new Float32Array(BLOQUE)]; return; }
    this.salidas[0] = entran.map(x => x.map((v, i) => v * g[g.length > 1 ? i : 0]));
  }
}
class Constante extends Nodo {
  constructor(ctx) { super(ctx, 0); this.offset = new Param(ctx, 1); }
  start() { this.anda = true; }
  stop() { this.anda = false; }
  _hacer() { const o = this.offset.bloque(); const s = this.salidas[0][0]; for (let i = 0; i < BLOQUE; i++) s[i] = this.anda ? o[o.length > 1 ? i : 0] : 0; }
}
class Forma extends Nodo {
  _hacer() {
    const x = this._una(), s = this.salidas[0][0], c = this.curve, n = c?.length - 1;
    for (let i = 0; i < BLOQUE; i++) {
      const v = x ? x[i] : 0;
      if (!c) { s[i] = v; continue; }
      const p = Math.max(0, Math.min(n, (v + 1) / 2 * n)), k = Math.min(n - 1, Math.floor(p));
      s[i] = c[k] + (c[k + 1] - c[k]) * (p - k);
    }
  }
}
class Biquad extends Nodo {
  constructor(ctx) { super(ctx); this.type = 'lowpass'; this.frequency = new Param(ctx, 350); this.Q = new Param(ctx, 1); this.gain = new Param(ctx, 0); this.z = [0, 0]; }
  _hacer() {
    const w = 2 * Math.PI * this.frequency.value / FS, alfa = Math.sin(w) / (2 * this.Q.value), a0 = 1 + alfa;
    if (this.type !== 'bandpass') throw new Error(`motorDeAudio no tiene el filtro ${this.type}`);
    const b0 = alfa / a0, a1 = -2 * Math.cos(w) / a0, a2 = (1 - alfa) / a0;
    const x = this._una(), s = this.salidas[0][0];
    let [z1, z2] = this.z;
    for (let i = 0; i < BLOQUE; i++) { const v = x ? x[i] : 0, y = b0 * v + z1; z1 = z2 - a1 * y; z2 = -b0 * v - a2 * y; s[i] = y; }
    this.z = [z1, z2];
  }
}
class Separa extends Nodo {
  constructor(ctx, n) { super(ctx, 1, n); }
  _hacer() { const e = this.context._sumar(this.entradas[0]); this.salidas.forEach((s, i) => { if (e[i]) s[0].set(e[i]); else s[0].fill(0); }); }
}
class Junta extends Nodo {
  constructor(ctx, n) { super(ctx, n); this.salidas = [Array.from({ length: n }, () => new Float32Array(BLOQUE))]; }
  _hacer() { this.salidas[0].forEach((s, i) => { const x = this._una(i); if (x) s.set(x); else s.fill(0); }); }
}
class Destino extends Nodo {
  constructor(ctx) { super(ctx, 1, 0); this.maxChannelCount = 2; }
  _hacer() { this.salida = this.context._sumar(this.entradas[0]); }
}

let puertoDelQueNace = null;
globalThis.AudioWorkletProcessor = class { constructor() { this.port = puertoDelQueNace; } };
globalThis.sampleRate = FS;
const cargados = new Map();   // fichero → { nombre: clase }

/** Las clases de worklet de un fichero. Con `carpeta` se cargan las de otra versión, para comparar. */
export async function clasesDe(fichero) {
  if (!cargados.has(fichero)) {
    const suyas = {}, antes = globalThis.registerProcessor;
    cargados.set(fichero, suyas);
    globalThis.registerProcessor = (nombre, clase) => { suyas[nombre] = clase; };
    await import(pathToFileURL(fichero));
    globalThis.registerProcessor = antes;
  }
  return cargados.get(fichero);
}

class Worklet extends Nodo {
  constructor(ctx, nombre, o = {}) {
    super(ctx, o.numberOfInputs ?? 1, o.numberOfOutputs ?? 1);
    const Clase = ctx.clases[nombre];
    if (!Clase) throw new Error(`no se ha cargado el worklet ${nombre}`);
    this.nombre = nombre;
    this.ns = 0;
    this.salidas = this.salidas.map((_, i) => Array.from({ length: o.outputChannelCount?.[i] ?? 1 }, () => new Float32Array(BLOQUE)));
    this.parameters = new Map((Clase.parameterDescriptors ?? []).map(d => [d.name, new Param(ctx, o.parameterData?.[d.name] ?? d.defaultValue ?? 0, d)]));
    this.mono = o.channelCountMode === 'explicit' && o.channelCount === 1;
    const alla = { onmessage: null, postMessage: (data) => this.port.onmessage?.({ data }) };
    this.port = { onmessage: null, postMessage: (data) => alla.onmessage?.({ data: structuredClone(data) }) };
    puertoDelQueNace = alla;
    this.azar = s;
    this.procesador = new Clase({ ...o, processorOptions: structuredClone(o.processorOptions) });
    if (ctx.gemelas[nombre]) this._gemelo(ctx.gemelas[nombre], o, alla);
    ctx.worklets.push(this);
  }
  /** El mismo worklet en otra versión, con las mismas entradas, mandos y mensajes: `resto` y `señal` dicen cuánto se aparta. */
  _gemelo(Clase, o, alla) {
    const suyo = puertoDelQueNace = { onmessage: null, postMessage() {} };
    s = this.azar;
    const otro = new Clase({ ...o, processorOptions: structuredClone(o.processorOptions) });
    const { postMessage } = this.port;
    this.port.postMessage = (data) => { postMessage(data); suyo.onmessage?.({ data: structuredClone(data) }); };
    puertoDelQueNace = alla;
    Object.assign(this, { resto: 0, señal: 0, peor: 0 });
    this._comparar = (entran, params) => {
      const suyas = this.salidas.map(s => s.map(() => new Float32Array(BLOQUE)));
      s = this.azar;
      otro.process(entran, suyas, params);
      suyas.forEach((canales, k) => canales.forEach((c, j) => c.forEach((v, i) => {
        const mia = this.salidas[k][j][i], d = v - mia;
        this.resto += d * d; this.señal += mia * mia; this.peor = Math.max(this.peor, Math.abs(d));
      })));
    };
  }
  _hacer() {
    const { context: ctx } = this;
    if (this.muerto) { this.salidas.forEach(s => s.forEach(c => c.fill(0))); return; }
    const entran = this.entradas.map(e => ctx._sumar(e, true)).map(e => (this.mono ? e.slice(0, 1) : e));
    const params = {};
    for (const [k, p] of this.parameters) params[k] = p.bloque();
    this.salidas = this.salidas.map(s => s.map(() => new Float32Array(BLOQUE)));
    globalThis.currentFrame = ctx.cuadro; globalThis.currentTime = ctx.currentTime;
    if (ctx.azarPropio) s = this.suyo ??= [...this.nombre].reduce((t, l) => t * 31 + l.charCodeAt(0) | 0, 7) + ctx.worklets.filter(w => w.nombre === this.nombre).indexOf(this);
    this.azar = s;
    const t = ctx.medir ? process.hrtime.bigint() : 0n;
    this.muerto = this.procesador.process(entran, this.salidas, params) === false;
    this._comparar?.(entran, params);
    if (ctx.temblor && this.nombre === 'synth-oscillator') for (const s of this.salidas) for (let i = 0; i < BLOQUE; i += ctx.temblor) s[0][i] *= 1 + 2 ** -23;
    if (ctx.medir) this.ns += Number(process.hrtime.bigint() - t);
    if (ctx.azarPropio) this.suyo = s;
  }
}

export class Contexto {
  /**
   * @param {{worklets?: string, gemelas?: Object, temblor?: number}} [o] - `gemelas`: { nombre: clase } de otra versión,
   *   que corre al lado con las mismas entradas; `temblor`: mover el último bit de una de cada tantas muestras de los osciladores;
   *   `azarPropio`: cada worklet lleva su azar, y lo que tire otro no se lo mueve
   */
  constructor({ worklets = path.join(SRC, 'assets/js/worklets'), gemelas = {}, temblor = 0, azarPropio = false } = {}) {
    Object.assign(this, { cuadro: 0, sampleRate: FS, state: 'running', baseLatency: 0, worklets: [], clases: {}, medir: false, gemelas, temblor, azarPropio });
    this.destination = new Destino(this);
    this.audioWorklet = { addModule: async (url) => { Object.assign(this.clases, await clasesDe(path.join(worklets, path.basename(url)))); } };
  }
  get currentTime() { return this.cuadro / FS; }
  createGain() { return new Gain(this); }
  createConstantSource() { return new Constante(this); }
  createWaveShaper() { return new Forma(this); }
  createBiquadFilter() { return new Biquad(this); }
  createChannelSplitter(n = 6) { return new Separa(this, n); }
  createChannelMerger(n = 6) { return new Junta(this, n); }
  addEventListener() {}
  async resume() {}
  async close() {}

  /** Lo que llega por una entrada, canal a canal. Sin cables, ninguno. */
  _sumar(cables) {
    if (!cables.length) return [];
    let sale = null;
    for (const { nodo, sale: n } of cables) {
      nodo._al_dia();
      const s = nodo.salidas[n];
      if (!sale) { sale = s.map(c => c.slice()); continue; }
      s.forEach((c, k) => { if (sale[k]) for (let i = 0; i < BLOQUE; i++) sale[k][i] += c[i]; else sale[k] = c.slice(); });
    }
    return sale;
  }

  /**
   * Deja pasar un rato y devuelve lo que ha pasado por cada nodo que se le pide, además de por los altavoces.
   * @param {number} segundos
   * @param {Object<string, Nodo|[Nodo, number]|Param>} [oir] - nodo, [nodo, salida] o parámetro
   * @returns {Object<string, Float32Array>}
   */
  pasar(segundos, oir = {}) {
    const bloques = Math.max(1, Math.round(segundos * FS / BLOQUE));
    const quien = Object.entries(oir).map(([k, v]) => [k, ...(Array.isArray(v) ? v : [v, 0])]);
    const r = Object.fromEntries([...quien.map(([k]) => k), 'izq', 'der'].map(k => [k, new Float32Array(bloques * BLOQUE)]));
    for (let b = 0; b < bloques; b++) {
      this.destination._al_dia();
      // Lo que nadie escucha no se calcula en el navegador; aquí, solo si se pide
      for (const [k, n, s] of quien) {
        if (n instanceof Param) { const v = n.bloque(); for (let i = 0; i < BLOQUE; i++) r[k][b * BLOQUE + i] = v[v.length > 1 ? i : 0]; continue; }
        n._al_dia(); r[k].set(n.salidas[s][0], b * BLOQUE);
      }
      const [i, d] = this.destination.salida;
      if (i) r.izq.set(i, b * BLOQUE);
      if (d) r.der.set(d, b * BLOQUE);
      this.cuadro += BLOQUE;
    }
    return r;
  }
}

let s = 1;   // por dónde va el azar
/** El mismo azar siempre: dos versiones de un módulo se pueden restar. */
export function azarFijo(semilla = 1) {
  s = semilla >>> 0;
  Math.random = () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

const NADA = () => {};
globalThis.localStorage ??= { getItem: () => null, setItem: NADA, removeItem: NADA };
globalThis.window ??= { addEventListener: NADA, removeEventListener: NADA };
globalThis.requestAnimationFrame ??= (f) => setTimeout(f, 0);
globalThis.cancelAnimationFrame ??= clearTimeout;

/**
 * El Synthi entero sin pantalla: el motor, los módulos y el encaminado de la aplicación, sobre el audio de arriba. Mandos y
 * pines, con los nombres de los tutoriales (sala/mandos.js y tutoriales/filas.js).
 */
export async function synthiQueSuena(opciones = {}) {
  azarFijo();
  globalThis.AudioWorkletNode = Worklet;
  const js = (f) => import(pathToFileURL(path.join(SRC, 'assets/js', f)));
  const callar = console.log; console.log = NADA;
  const [{ AudioEngine }, rutas, { celdaDe }, { compilePanelBlueprintMappings }, p5, p6, { DormancyManager }, { estadoDesdeMandos, getOrCreateOscState, applyOscStateImmediate }, { oscillatorConfig }] = await Promise.all([
    js('core/engine.js'), js('panelRouting.js'), js('tutoriales/filas.js'), js('core/blueprintMapper.js'), js('panelBlueprints/panel5.audio.blueprint.js'),
    js('panelBlueprints/panel6.control.blueprint.js'), js('core/dormancyManager.js'), js('core/oscillatorState.js'), js('configs/index.js')]);
  const M = Object.fromEntries(await Promise.all(['synthiFilter', 'springReverb', 'echoADL', 'ringModulator', 'envelopeShaper', 'octaveFilterBank', 'noise', 'randomCV', 'keyboard', 'slewLimiter', 'envelopeFollower',
    'invertorBuffer', 'pitchToVoltageConverter', 'frequencyMeter', 'joystick', 'sequencerModule', 'oscilloscope', 'treatment', 'inputAmplifier'].map(async f => [f, Object.values(await js(`modules/${f}.js`)).filter(c => typeof c === 'function' && /^class/.test(c))])));
  const de = (f, nombre) => M[f].find(c => c.name.includes(nombre)) ?? M[f][0];
  const ctx = new Contexto(opciones);
  const engine = new AudioEngine();
  engine.start({ audioContext: ctx });
  await engine.ensureWorkletReady();
  // Como sale de fábrica: los dos grupos, a los altavoces
  [[1, 0], [0, 1], [1, 0], [0, 1]].forEach((g, i) => engine.setStereoBusRouting(i, g));
  const n = (k) => Array.from({ length: k }, (_, i) => i + 1);
  const mapas = (p) => ({ connections: {}, ...(({ sourceMap, destMap }) => ({ sourceMap, destMap }))(compilePanelBlueprintMappings(p.default)) });
  const app = {
    engine, ensureAudio: async () => {}, _panelAudios: { 3: { nodes: [], state: [] } },
    _getPanelAudio: () => app._panelAudios[3], _getOscConfig: () => oscillatorConfig.defaults,
    _ensurePanel3Nodes: (i) => rutas.ensurePanelNodes(3, i, app),
    _getPanel5PinGain: (r, c, d, color) => rutas.getPanel5PinGain(r, c, app, d, color), _getPanel6PinGain: (r, c, d, color) => rutas.getPanel6PinGain(r, c, app, d, color),
    _ensureSystemAudioInput: async () => {}, _panel3Routing: mapas(p5), _panel6Routing: mapas(p6),
    _panel1FilterModules: Object.fromEntries(['lowpass', 'highpass'].flatMap(mode => n(4).map(i => [`f${mode === 'lowpass' ? 'lp' : 'hp'}${i}`, new (de('synthiFilter', 'Filter'))(engine, `${mode}-${i}`, { mode, index: i })]))),
    _panel1ReverbModule: new (de('springReverb', 'Reverb'))(engine, 'reverb'), _panel1EchoModule: new (de('echoADL', 'Echo'))(engine, 'eco'),
    _panel1RingModModules: n(3).map(i => new (de('ringModulator', 'Ring'))(engine, `anillo-${i}`, { index: i })), _envelopeShaperModules: n(3).map(i => new (de('envelopeShaper', 'Envelope'))(engine, `env-${i}`)),
    octaveFilterBank: new (de('octaveFilterBank', 'Octave'))(engine, 'panel2-octave-filter-bank'),
    _panel3LayoutData: { noiseAudioModules: { noise1: new (de('noise', 'Noise'))(engine, 'ruido-1'), noise2: new (de('noise', 'Noise'))(engine, 'ruido-2') }, randomCVAudio: new (de('randomCV', 'Random'))(engine, 'azar') },
    _keyboardModules: { upper: new (de('keyboard', 'Keyboard'))(engine, 'kb-u', 'upper'), lower: new (de('keyboard', 'Keyboard'))(engine, 'kb-l', 'lower') },
    _slewLimiterModules: n(3).map(i => new (de('slewLimiter', 'Slew'))(engine, `slew-${i}`, i - 1)), _envelopeFollowerModules: n(2).map(i => new (de('envelopeFollower', 'Follower'))(engine, `seg-${i}`, i - 1)),
    _invertorBufferModule: new (de('invertorBuffer', 'Invertor'))(engine), _pvcModule: new (de('pitchToVoltageConverter', 'Pitch'))(engine, 'pvc'), _frequencyMeterModule: new (de('frequencyMeter', 'FrequencyMeterModule'))(engine, 'frec'),
    _joystickModules: { left: new (de('joystick', 'Joystick'))(engine, 'joy-l'), right: new (de('joystick', 'Joystick'))(engine, 'joy-r') }, _sequencerModule: new (de('sequencerModule', 'Sequencer'))(engine, 'sec'),
    oscilloscope: new (de('oscilloscope', 'OscilloscopeModule'))(engine, 'osc'), inputAmplifiers: new (de('inputAmplifier', 'InputAmplifier'))(engine, 'entradas'),
    _treatmentSendModules: n(4).map(i => new (de('treatment', 'Send'))(engine, `envio-${i}`, i - 1)), _treatmentReturnModules: n(4).map(i => new (de('treatment', 'Return'))(engine, `retorno-${i}`, i - 1))
  };
  app._panel3Audio = app._panelAudios[3];
  engine.addModule(app.octaveFilterBank);   // el único que el gestor busca por su nombre en el motor
  // Los que la aplicación enciende al abrir
  for (const m of [app.oscilloscope, app._sequencerModule, ...app._envelopeShaperModules]) m.start();
  const reposo = app.dormancyManager = new DormancyManager(app);
  console.log = callar;

  const mudo = async (f) => { const c = console.log; console.log = NADA; try { return await f(); } finally { console.log = c; } };
  const diales = n(12).map(() => ['pulseLevel', 'pulseWidth', 'sineLevel', 'sineSymmetry', 'triangleLevel', 'sawtoothLevel', 'frequency'].map(k => oscillatorConfig.defaults.knobs[k].initial).concat(false));
  const CLAVES = ['pulseLevel', 'pulseWidth', 'sineLevel', 'sineSymmetry', 'triangleLevel', 'sawtoothLevel', 'frequency', 'range'];
  const { vcaDialToVoltage, vcaVoltageToGain } = await js('utils/voltageConstants.js');
  const modulos = (k, i) => ({
    lp: app._panel1FilterModules[`flp${i}`], hp: app._panel1FilterModules[`fhp${i}`], env: app._envelopeShaperModules[i - 1], anillo: app._panel1RingModModules[i - 1], reverb: app._panel1ReverbModule, eco: app._panel1EchoModule,
    ruido: app._panel3LayoutData.noiseAudioModules[`noise${i}`], azar: app._panel3LayoutData.randomCVAudio, slew: app._slewLimiterModules[i - 1], seguidor: app._envelopeFollowerModules[i - 1], invertor: app._invertorBufferModule,
    pvc: app._pvcModule, teclado: app._keyboardModules[i], joystick: app._joystickModules[i]
  })[k];
  return {
    app, ctx, engine, reposo, modulos,
    /** Un mando, en su dial. Los del oscilador van de 0 a 1, menos la frecuencia, como en la aplicación. */
    poner(mando, v) {
      const p = mando.split('/'), que = p.at(-1), Que = que[0].toUpperCase() + que.slice(1);
      if (p[0] === 'osc') {
        const i = p[1] - 1; diales[i][CLAVES.indexOf(que)] = que === 'range' ? v === 'lo' : v;
        const d = diales[i];
        Object.assign(getOrCreateOscState(app._panelAudios[3], i), estadoDesdeMandos(d.slice(0, 7), d[7]));
        const nodo = app._panelAudios[3].nodes[i];
        if (nodo) { applyOscStateImmediate(nodo, app._panelAudios[3].state[i], ctx); const s = app._panelAudios[3].state[i], o = nodo.multiOsc; o.setSineLevel(s.oscLevel); o.setSawLevel(s.sawLevel); o.setTriLevel(s.triLevel); o.setPulseLevel(s.pulseLevel); o.setPulseWidth(s.pulseWidth); o.setSymmetry(s.sineSymmetry); }
      } else if (p[0] === 'salida') {
        const i = p[1] - 1;
        if (que === 'level') engine.setOutputLevel(i, vcaVoltageToGain(vcaDialToVoltage(v)));
        else if (que === 'power') engine.setOutputMute(i, !v); else engine[`setOutput${Que}`](i, v);
      } else if (p[0] === 'octava') app.octaveFilterBank.setBandLevel(p[1] - 1, v);
      else if (p[0] === 'secuenciador') { if (p[1] === 'palanca') app._sequencerModule.setSwitch(que, v); else if (que === 'clockRate') app._sequencerModule.setClockRate(v); else app._sequencerModule.setKnob(que, v); }
      else if (p[0] === 'joystick' && que.length === 1) { const m = modulos(p[0], p[1]); m.setPosition(que === 'x' ? v : m.getX(), que === 'y' ? v : m.getY()); }
      else { const m = modulos(p[0], p[1]); const pone = m[`set${Que}`] ?? m[`set${Que}Level`]; if (!pone) throw new Error(`no hay mando ${mando}`); pone.call(m, v); }
    },
    /** Pone un pin, o lo quita. */
    async pin(matriz, origen, destino, { color = null, poner = true } = {}) {
      const c = celdaDe([matriz, origen, destino]);
      if (!c) throw new Error(`no hay pin ${matriz} ${origen} → ${destino}`);
      const bien = await mudo(() => rutas[matriz === 'audio' ? 'handlePanel5AudioToggle' : 'handlePanel6ControlToggle'](c.r, c.c, poner, color, app));
      if (!bien) throw new Error(`el pin ${matriz} ${origen} → ${destino} no se ha podido conectar`);
      await mudo(() => reposo.flushPendingUpdate());
    },
    async montar({ mandos, pines }) {
      for (const [k, v] of Object.entries(mandos)) this.poner(k, v);
      for (const [m, a, b, color] of pines) await this.pin(m, a, b, { color });
      for (const [k, v] of Object.entries(mandos)) this.poner(k, v);
    }
  };
}
