// El contexto de mentira: lo que el Synthi usa de AudioContext y nada más (la lista, en apunta/LEEME.md), sin navegador debajo. No suena: cada cosa sale
// como una orden de apunta/formato.js. Lo que se le pida y no esté, error que dice qué es. Va todo dentro de la función porque a la página viaja como texto.
//   const c = CONTEXTO({ mandar, hora });  c.poner(window);     desde ahí, `new AudioContext()` es este
//   mandar(lineas)       una tanda: la primera, «@ bloque»; se llama al acabar cada tarea de JavaScript, con sus promesas
//   hora()               la del motor, en segundos. Aquí no corre ningún reloj
//   c.aviso(id, datos)   lo que contesta un módulo: le llega a su `port` como `e.data`
//   c.orden(linea)       una que no es del grafo («! tomas no»), en su sitio de la tanda
//   c.vaciar()           manda ya lo que haya;  c.piezas(), las que siguen vivas

export function CONTEXTO({ mandar, hora, frecuencia = 48000, canales = 2, latencia = 0, hastaSonar = 0, modulos = (url) => import(new URL(url, globalThis.document?.baseURI).href) }) {
  const nada = (que) => { throw new Error(`el motor no tiene ${que}`); };
  const fichas = globalThis.__fichas ??= new Map(), datos = new Map(), nudos = new Map();   // nudos: id → lo que se sabe de la pieza, sin sujetarla
  let ctx = null, nacidas = 0, tanda = null;

  // --- Las órdenes
  const canal = new MessageChannel(), vaciar = () => { const t = tanda; tanda = null; if (t) mandar(t); };
  canal.port1.onmessage = vaciar; canal.port1.unref?.();
  const di = (linea) => {
    if (!tanda) { tanda = [`@ ${Math.round(hora() * frecuencia / 128)}`]; canal.port2.postMessage(0); }
    tanda.push(linea);
  };
  const num = (x) => (Object.is(x, -0) ? '-0' : String(x));
  const TIPOS = { Float32Array: 'f32', Float64Array: 'f64', Uint8Array: 'u8', Int32Array: 'i32', Uint32Array: 'u32' };
  const tabla = (v) => {
    const t = TIPOS[v.constructor.name] ?? nada(`datos de tipo ${v.constructor.name}`), b = new Uint8Array(v.buffer, v.byteOffset, v.byteLength); let s = '';
    for (let i = 0; i < b.length; i += 4096) s += String.fromCharCode(...b.subarray(i, i + 4096));
    const k = `${t} ${btoa(s)}`;
    if (!datos.has(k)) { datos.set(k, datos.size + 1); di(`d ${datos.size} ${k}`); }
    return `#${datos.get(k)}`;
  };
  /** Y de vuelta: los números de una hoja (motor/ficha.h) */
  const monton = (texto, C) => { const s = atob(texto), b = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i); return new C(b.buffer); };
  const valor = (x) => (typeof x === 'number' ? num(x) : typeof x === 'boolean' || x === null || x === undefined ? String(x)
    : typeof x === 'string' ? JSON.stringify(x).replace(/ /g, '\\u0020') : ArrayBuffer.isView(x) ? tabla(x) : nada(`cómo decir ${x?.constructor?.name ?? typeof x}`));
  const plano = (o, ruta = '') => {
    if (o === null || typeof o !== 'object' || ArrayBuffer.isView(o) || (!Array.isArray(o) && Object.getPrototypeOf(o) !== Object.prototype)) return [`${ruta || '.'}=${valor(o)}`];
    const l = Object.entries(o).flatMap(([k, v]) => plano(v, ruta ? `${ruta}.${k}` : k));
    return l.length ? l : [`${ruta || '.'}=${Array.isArray(o) ? '[]' : '{}'}`];
  };

  // --- Los parámetros. Leer uno da lo de la última muestra calculada, como el navegador; lo que no se imita, en apunta/LEEME.md
  const finito = (x, que) => { const y = +x; if (!Number.isFinite(y)) throw new TypeError(`${que}: ${x} no es un número finito`); return y; };
  const cuando = (t) => { const x = finito(t, 'la hora'); if (x < 0) throw new RangeError(`la hora no puede ser ${x}`); return Math.max(x, hora()); };
  class AudioParam {
    #quien; #citas = []; #v; #va = null; #puesto = -1;
    constructor(nodo, nombre, [defecto, min = -3.4028234663852886e38, max = 3.4028234663852886e38]) {
      this.nodo = nodo; this.#quien = `${nodo.id}.${nombre}`; this.defaultValue = defecto; this.minValue = min; this.maxValue = max; this.#v = Math.fround(defecto);
    }
    get nombre() { return this.#quien; }
    #dentro(x) { return Math.fround(Math.min(this.maxValue, Math.max(this.minValue, x))); }
    #en(t) { const a = this.#va; return a ? a.a + (a.de - a.a) * Math.exp(-(t - a.t) / a.tau) : this.#v; }
    #alDia() {
      const t = hora() - 1 / frecuencia;
      while (this.#citas.length && this.#citas[0].t <= t) { const c = this.#citas.shift(); if (c.tau > 0) this.#va = { ...c, de: this.#en(c.t) }; else { this.#va = null; this.#v = c.a; } }
      return t;
    }
    #cita(c) {
      this.#alDia(); const l = this.#citas, igual = l.findIndex(x => x.t === c.t && (x.tau === undefined) === (c.tau === undefined));
      if (igual >= 0) { l[igual] = c; return; }
      let i = l.length; while (i && l[i - 1].t > c.t) i--;
      l.splice(i, 0, c);
    }
    get value() { const t = this.#alDia(); return this.#puesto === hora() ? this.#v : this.#dentro(this.#en(t)); }
    set value(x) { const y = finito(x, this.#quien); this.#cita({ t: hora(), a: this.#dentro(y) }); this.#va = null; this.#v = this.#dentro(y); this.#puesto = hora(); di(`p ${this.#quien} ${num(y)}`); }
    setValueAtTime(v, t) { this.#cita({ a: this.#dentro(finito(v, this.#quien)), t: cuando(t) }); di(`e ${this.#quien} setValueAtTime ${num(v)} ${num(t)}`); return this; }
    setTargetAtTime(v, t, tau) {
      if (finito(tau, 'el tiempo') < 0) throw new RangeError(`el tiempo no puede ser ${tau}`);
      this.#cita({ a: this.#dentro(finito(v, this.#quien)), t: cuando(t), tau }); di(`e ${this.#quien} setTargetAtTime ${num(v)} ${num(t)} ${num(tau)}`); return this;
    }
    cancelScheduledValues(t) { const x = cuando(t); this.#alDia(); this.#citas = this.#citas.filter(c => c.t < x); di(`e ${this.#quien} cancelScheduledValues ${num(t)}`); return this; }
  }

  // --- Las piezas que la página suelta. Olvidada por la página, una pieza ya no se puede volver a unir: si nada suyo va a ningún sitio, o si está callada
  // y nada le llega, no se oirá más, y se tira («x id»). Las que tienen memoria (retardos, filtros, módulos) y siguen unidas esperan a que las suelten.
  const mira = (id) => {
    const n = nudos.get(id);
    if (!n?.olvidada || (n.van.size && (n.entran || n.memoria))) return;
    nudos.delete(id); const van = [...n.van];
    di(`x ${id}`);
    // Lo que le llegaba, fuera también: al otro lado ya está suelto
    for (const m of nudos.values()) if (n.entran) for (const x of m.van) if (llega(x) === id) { m.van.delete(x); n.entran--; if (m.olvidada) mira(m.id); }
    for (const x of van) { const m = nudos.get(llega(x)); if (m) { m.entran--; mira(m.id); } }
  };
  const llega = (union) => parseInt(union.slice(union.indexOf(' ') + 1), 10);
  const olvido = new FinalizationRegistry((id) => { const n = nudos.get(id); if (n) { n.olvidada = true; mira(id); } });

  class AudioNode extends EventTarget {
    #n;
    constructor(contexto, linea, memoria) {
      super();
      if (contexto !== ctx) nada('piezas de otro contexto');
      const id = linea === null ? 0 : ++nacidas;
      this.id = id; this.context = contexto; this.#n = { id, van: new Set(), entran: 0, memoria, olvidada: false, puerto: null };
      nudos.set(id, this.#n);
      if (id) { olvido.register(this, id); di(`n ${id} ${linea}`); }
    }
    connect(a, sale = 0, entra = 0) {
      const x = this.#union(a, sale, entra);
      if (!this.#n.van.has(x)) { this.#n.van.add(x); nudos.get(llega(x)).entran++; if (suena(x)) di(`+ ${this.id} ${x}`); }
      return a instanceof AudioParam ? undefined : a;
    }
    disconnect(a, sale, entra) {
      const van = [...this.#n.van].filter((x) => {
        const [s, b, e] = x.split(' ');
        return a === undefined || (typeof a === 'number' ? +s === a : b === (a instanceof AudioParam ? a.nombre : String(a.id)) && (sale === undefined || +s === sale) && (entra === undefined || +e === entra));
      });
      if (a !== undefined && !van.length) throw new DOMException('esa unión no existe', 'InvalidAccessError');
      for (const x of van) { this.#n.van.delete(x); if (suena(x)) di(`- ${this.id} ${x}`); const m = nudos.get(llega(x)); if (m) { m.entran--; mira(m.id); } }
    }
    #union(a, sale, entra) {
      if (!(a instanceof AudioParam) && !(a instanceof AudioNode)) nada(`cómo unir una pieza con ${a?.constructor?.name ?? a}`);
      if (!(sale >= 0 && sale < this.numberOfOutputs) || (a instanceof AudioNode && !(entra >= 0 && entra < a.numberOfInputs))) throw new DOMException(`no hay salida ${sale} o entrada ${entra}`, 'IndexSizeError');
      return a instanceof AudioParam ? `${sale} ${a.nombre}` : `${sale} ${a.id} ${entra}`;
    }
    /** Lo que ha de seguir contestando aunque la página solo guarde esto. */
    puertoDe(p) { this.#n.puerto = new WeakRef(p); }
  }
  // Parado, el navegador no calcula. El motor sigue, con su hora: se calla quitándole lo que va a la salida, y al seguir se le vuelve a dar
  let callado = false; const suena = (x) => !callado || llega(x) !== 0;
  const alAltavoz = (calla) => {
    if (calla === callado) return;
    callado = calla; for (const n of nudos.values()) for (const x of n.van) if (llega(x) === 0) di(`${calla ? '-' : '+'} ${n.id} ${x}`);
  };
  const cualidad = (C, nombre, defecto, guarda = (x) => x) => Object.defineProperty(C.prototype, nombre, { configurable: true, enumerable: true,
    get() { return this[`_${nombre}`] ?? (typeof defecto === 'function' ? defecto(this) : defecto); }, set(v) { this[`_${nombre}`] = guarda(v); di(`v ${this.id} ${nombre} ${valor(v)}`); } });
  cualidad(AudioNode, 'channelCount', 2); cualidad(AudioNode, 'channelCountMode', 'max'); cualidad(AudioNode, 'channelInterpretation', 'speakers');

  /** Una pieza del navegador: sus entradas y salidas, sus parámetros, sus cualidades, y lo que se dice al nacer. */
  const pieza = (nombre, { entradas = 1, salidas = 1, memoria = false, params = {}, cualidades = {}, alNacer } = {}) => {
    const C = { [nombre]: class extends AudioNode {
      constructor(contexto, o = {}) {
        const dicho = alNacer && o?.[alNacer] !== undefined;
        super(contexto, dicho ? `${nombre} ${alNacer}=${num(o[alNacer])}` : nombre, memoria);
        this.numberOfInputs = alNacer === 'numberOfInputs' ? o?.[alNacer] ?? 6 : entradas; this.numberOfOutputs = alNacer === 'numberOfOutputs' ? o?.[alNacer] ?? 6 : salidas;
        for (const [k, p] of Object.entries(params)) this[k] = new AudioParam(this, k, k === 'delayTime' ? [0, 0, o?.maxDelayTime ?? 1] : p);
        for (const [k, v] of Object.entries(o ?? {})) {
          if (k === alNacer || v === undefined) continue;
          if (params[k]) this[k].value = v; else if (k in this) this[k] = v; else nada(`«${k}» en ${nombre}`);
        }
      }
    } }[nombre];
    for (const [k, v] of Object.entries(cualidades)) cualidad(C, k, ...[v].flat());
    return C;
  };
  const GainNode = pieza('GainNode', { params: { gain: [1] } });
  const WaveShaperNode = pieza('WaveShaperNode', { cualidades: { curve: [null, (x) => (x === null ? null : Float32Array.from(x))], oversample: 'none' } });
  const BiquadFilterNode = pieza('BiquadFilterNode', { memoria: true, params: { frequency: [350, 0, frecuencia / 2], Q: [1] }, cualidades: { type: 'lowpass' } });
  const DelayNode = pieza('DelayNode', { memoria: true, params: { delayTime: [0] }, alNacer: 'maxDelayTime' });
  const ChannelSplitterNode = pieza('ChannelSplitterNode', { alNacer: 'numberOfOutputs' });
  const ChannelMergerNode = pieza('ChannelMergerNode', { alNacer: 'numberOfInputs' });
  class ConstantSourceNode extends pieza('ConstantSourceNode', { entradas: 0, memoria: true, params: { offset: [1] } }) {
    #ha = '';
    start(t = 0) { if (this.#ha) throw new DOMException('ya se había arrancado', 'InvalidStateError'); this.#ha = 'start'; di(`s ${this.id} start ${num(t)}`); }
    stop(t = 0) { if (!this.#ha) throw new DOMException('no se había arrancado', 'InvalidStateError'); this.#ha = 'stop'; di(`s ${this.id} stop ${num(t)}`); }
  }
  class Puerto extends EventTarget {
    #oye = null;
    constructor(nodo) { super(); this.nodo = nodo; }
    postMessage(m) { di(`m ${this.nodo.id} ${plano(m).join(' ')}`); }
    get onmessage() { return this.#oye; }
    set onmessage(f) { if (this.#oye) this.removeEventListener('message', this.#oye); this.#oye = f; if (f) this.addEventListener('message', f); }
    start() {} close() {}
  }

  // Mirar lo que pasa. El motor solo junta muestras si se le piden, y entre mirada y mirada tienen que ir y volver: cada una da lo que llegó de la de antes, y
  // pide lo de la siguiente para justo antes de que toque, contando con que será al mismo paso. La primera da silencio, como en el navegador
  const DE_SOBRA = 0.03;   // s, para que llegue
  class AnalyserNode extends pieza('AnalyserNode', { cualidades: { fftSize: [2048, (x) => { if (!(x >= 32 && x <= 32768 && Number.isInteger(Math.log2(x)))) throw new DOMException(`fftSize no puede ser ${x}`, 'IndexSizeError'); return x; }], smoothingTimeConstant: 0.8 } }) {
    #visto = null; #miro = null;
    constructor(...a) { super(...a); const p = new Puerto(this); p.onmessage = (e) => { this.#visto = e.data.muestras; }; this.puertoDe(p); this.puerto = p; }
    getFloatTimeDomainData(x) {
      const t = hora(), cada = this.#miro === null ? 0 : t - this.#miro;
      if (this.#miro === null || cada > 0) { this.#miro = t; this.puerto.postMessage({ type: 'mirar', tras: cada < 1 ? Math.max(0, cada - DE_SOBRA) : 0 }); }
      const v = this.#visto; if (v) x.set(x.length < v.length ? v.subarray(0, x.length) : v); else x.fill(0, 0, this.fftSize);
    }
  }

  /** Lo que entra de fuera. El sonido no pasa por la página: lo mete el programa (motor/entrada.h). De lo que da el navegador solo se mira cuántos canales trae */
  class MediaStreamAudioSourceNode extends AudioNode {
    constructor(contexto, { mediaStream } = {}) {
      const pista = mediaStream?.getAudioTracks?.()[0];
      if (!pista) throw new DOMException('no hay ninguna pista de sonido', 'InvalidStateError');
      super(contexto, `MediaStreamAudioSourceNode canales=${pista.getSettings?.().channelCount || 2}`, true);
      this.mediaStream = mediaStream; this.numberOfInputs = 0; this.numberOfOutputs = 1;
    }
  }

  // --- Los módulos
  class AudioWorkletNode extends AudioNode {
    constructor(contexto, nombre, o = {}) {
      const { numberOfInputs = 1, numberOfOutputs = 1, outputChannelCount, parameterData = {}, processorOptions, ...mas } = o ?? {}, ficha = fichas.get(nombre);
      if (!ficha) throw new DOMException(`el módulo ${nombre} no se ha cargado`, 'InvalidStateError');
      super(contexto, ['worklet', nombre, numberOfInputs, numberOfOutputs, outputChannelCount?.join(',') || '-', ...Object.keys(processorOptions ?? {}).length ? plano(processorOptions) : []].join(' '), true);
      this.nombre = nombre; this.numberOfInputs = numberOfInputs; this.numberOfOutputs = numberOfOutputs; this.onprocessorerror = null;
      this.parameters = new Map(ficha.map(p => [p.name, new AudioParam(this, p.name, [p.defaultValue ?? 0, p.minValue, p.maxValue])]));
      this.port = new Puerto(this); this.puertoDe(this.port);
      for (const [k, v] of Object.entries(mas)) if (v !== undefined) { if (k in this) this[k] = v; else nada(`«${k}» en un módulo`); }
      for (const [k, v] of Object.entries(parameterData)) if (this.parameters.has(k)) this.parameters.get(k).value = v;
    }
  }
  class Worklet {
    /** De cada módulo, solo sus parámetros: se carga aquí, y no se llega a crear. */
    async addModule(url) {
      globalThis.AudioWorkletProcessor ??= class AudioWorkletProcessor {}; globalThis.sampleRate ??= frecuencia;
      globalThis.registerProcessor ??= (nombre, C) => { fichas.set(nombre, C.parameterDescriptors ?? []); };
      await modulos(url);
    }
  }

  // --- El contexto
  class BaseAudioContext extends EventTarget {
    #estado = 'suspended'; #oye = null;
    constructor() {
      super();
      if (ctx) nada('un segundo contexto');
      ctx = this; this.audioWorklet = new Worklet(); this.sampleRate = frecuencia;
      this.destination = new AudioNode(this, null); this.destination.numberOfInputs = 1; this.destination.numberOfOutputs = 0; this.destination.maxChannelCount = canales;
    }
    get currentTime() { return hora(); }
    get state() { return this.#estado; }
    get baseLatency() { return latencia; }
    get outputLatency() { return hastaSonar; }
    get onstatechange() { return this.#oye; }
    set onstatechange(f) { if (this.#oye) this.removeEventListener('statechange', this.#oye); this.#oye = f; if (f) this.addEventListener('statechange', f); }
    async #pasa(a, orden) {
      if (this.#estado === 'closed') throw new DOMException('el contexto está cerrado', 'InvalidStateError');
      if (this.#estado === a) return;
      di(`k ${orden}`); alAltavoz(a !== 'running');
      await null; this.#estado = a; this.dispatchEvent(new Event('statechange'));
    }
    resume() { return this.#pasa('running', 'resume'); }
    suspend() { return this.#pasa('suspended', 'suspend'); }
    close() { return this.#pasa('closed', 'close'); }
    createGain() { return new GainNode(this); }
    createWaveShaper() { return new WaveShaperNode(this); }
    createConstantSource() { return new ConstantSourceNode(this); }
    createBiquadFilter() { return new BiquadFilterNode(this); }
    createAnalyser() { return new AnalyserNode(this); }
    createDelay(maxDelayTime) { return new DelayNode(this, { maxDelayTime }); }
    createMediaStreamSource(mediaStream) { return new MediaStreamAudioSourceNode(this, { mediaStream }); }
    createChannelSplitter(numberOfOutputs) { return new ChannelSplitterNode(this, { numberOfOutputs }); }
    createChannelMerger(numberOfInputs) { return new ChannelMergerNode(this, { numberOfInputs }); }
  }
  class AudioContext extends BaseAudioContext {}
  // Para saber si el navegador calla los lazos (core/lazos.js): el motor no los calla, y con el error eso es lo que se entiende
  class OfflineAudioContext { constructor() { nada('cálculo sin tarjeta'); } }

  // Lo que el navegador tiene y aquí no. `setSinkId`, `sinkId` y `playbackStats` no están y no dan error: la web pregunta antes si existen
  const falta = (C, funciones, cualidades = '') => {
    for (const k of funciones.split(' ')) C.prototype[k] ??= () => nada(`${C.name}.${k}`);
    for (const k of cualidades.split(' ').filter(Boolean)) Object.defineProperty(C.prototype, k, { configurable: true, get: () => nada(`${C.name}.${k}`), set: () => nada(`${C.name}.${k}`) });
  };
  falta(BaseAudioContext, 'createOscillator createConvolver createDynamicsCompressor createStereoPanner createPanner createPeriodicWave createBuffer createBufferSource createIIRFilter createScriptProcessor decodeAudioData '
    + 'createMediaStreamDestination createMediaElementSource getOutputTimestamp', 'listener');
  falta(AudioParam, 'linearRampToValueAtTime exponentialRampToValueAtTime setValueCurveAtTime cancelAndHoldAtTime', 'automationRate');
  falta(BiquadFilterNode, 'getFrequencyResponse', 'detune gain');
  falta(AnalyserNode, 'getByteTimeDomainData getFloatFrequencyData getByteFrequencyData', 'minDecibels maxDecibels frequencyBinCount');
  const clases = { AudioContext, webkitAudioContext: AudioContext, BaseAudioContext, OfflineAudioContext, AudioNode, AudioParam, AudioWorkletNode, Worklet, AudioWorklet: Worklet, AudioParamMap: Map,
    GainNode, WaveShaperNode, ConstantSourceNode, BiquadFilterNode, AnalyserNode, DelayNode, ChannelSplitterNode, ChannelMergerNode, MediaStreamAudioSourceNode };
  const OTRAS = ['OscillatorNode', 'ConvolverNode', 'DynamicsCompressorNode', 'StereoPannerNode', 'PannerNode', 'PeriodicWave', 'AudioBuffer', 'AudioBufferSourceNode', 'IIRFilterNode', 'MediaStreamAudioDestinationNode', 'MediaElementAudioSourceNode'];
  for (const k of OTRAS) clases[k] = { [k]: class { constructor() { nada(k); } } }[k];

  return {
    clases, vaciar, orden: di, piezas: () => nudos.size - 1,
    poner(donde) { for (const [k, C] of Object.entries(clases)) Object.defineProperty(donde, k, { configurable: true, writable: true, value: C }); },
    aviso(id, d) {
      const p = nudos.get(id)?.puerto?.deref(); if (!p) return;   // ya no lo escucha nadie
      p.dispatchEvent(new MessageEvent('message', { data: Object.fromEntries(Object.entries(d).map(([k, v]) => [k, v?.f32 !== undefined ? monton(v.f32, Float32Array) : v?.i32 !== undefined ? monton(v.i32, Int32Array) : v])) }));
    }
  };
}
