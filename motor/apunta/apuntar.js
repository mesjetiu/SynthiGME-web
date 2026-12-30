// Se mete en la página antes que nada: envuelve el audio del navegador, deja pasar todo y lo apunta, en el formato de LEEME.md.
// Va entera dentro de la función porque viaja como texto. Deja window.__apunta.

export function APUNTAR() {
  const A = window.__apunta = { ordenes: [], tandas: 0, lee: {}, escucha: {}, avisos: {}, promesas: {}, otros: {}, errores: {}, bloque: () => bloque() };
  const Mapa = WeakMap, ids = new Mapa(), params = new Mapa(), puertos = new Mapa(), datos = new Map(), quedan = new Map(), aristas = new Map();
  let ctx = null, ultimo = 0, abierta = false, pasadas = 0;
  const suma = (donde, k, n = 1) => { donde[k] = (donde[k] ?? 0) + n; };
  const canal = new MessageChannel(), avisa = MessagePort.prototype.postMessage;
  canal.port1.onmessage = () => { abierta = false; };
  const ahora = Object.getOwnPropertyDescriptor(BaseAudioContext.prototype, 'currentTime').get, frec = Object.getOwnPropertyDescriptor(BaseAudioContext.prototype, 'sampleRate').get;
  const bloque = () => (ctx ? Math.round(ahora.call(ctx) * frec.call(ctx) / 128) : 0);

  // Una tanda es una tarea de JavaScript, con sus promesas: lo que hay entre dos vueltas del bucle de la página
  const di = (linea) => {
    if (!abierta) { abierta = true; A.tandas++; A.ordenes.push(`@ ${bloque()}`); avisa.call(canal.port2, 0); }
    A.ordenes.push(linea);
  };

  const num = (x) => (Object.is(x, -0) ? '-0' : String(x));
  const base64 = (v) => { const b = new Uint8Array(v.buffer, v.byteOffset, v.byteLength); let s = ''; for (let i = 0; i < b.length; i += 4096) s += String.fromCharCode(...b.subarray(i, i + 4096)); return btoa(s); };
  const TIPOS = { Float32Array: 'f32', Float64Array: 'f64', Uint8Array: 'u8', Int32Array: 'i32', Uint32Array: 'u32' };
  /** Una lista de números va aparte, y una sola vez: las curvas se repiten en muchos nodos. */
  const tabla = (v) => {
    const t = TIPOS[v.constructor.name] ?? `?${v.constructor.name}`, b = base64(v), k = `${t} ${b}`;
    if (!datos.has(k)) { datos.set(k, datos.size + 1); di(`d ${datos.size} ${k}`); }
    return `#${datos.get(k)}`;
  };
  const valor = (x) => (typeof x === 'number' ? num(x) : typeof x === 'boolean' || x === null || x === undefined ? String(x) : typeof x === 'string' ? JSON.stringify(x).replace(/ /g, '\\u0020')
    : ArrayBuffer.isView(x) ? tabla(x) : `?${x?.constructor?.name ?? typeof x}`);
  /** Un objeto, aplanado: clave.subclave=valor. */
  const plano = (o, ruta = '') => {
    if (o === null || typeof o !== 'object' || ArrayBuffer.isView(o)) return [`${ruta || '.'}=${valor(o)}`];
    if (!Array.isArray(o) && Object.getPrototypeOf(o) !== Object.prototype) return [`${ruta || '.'}=${valor(o)}`];
    const l = Object.entries(o).flatMap(([k, v]) => plano(v, ruta ? `${ruta}.${k}` : k));
    return l.length ? l : [`${ruta || '.'}=${Array.isArray(o) ? '[]' : '{}'}`];
  };
  A.plano = plano;

  const mio = (c) => c === ctx;
  const quien = (x) => ids.get(x) ?? params.get(x) ?? '?';
  const nace = (nodo, resto) => {
    const id = ids.size0 = (ids.size0 ?? 0) + 1; ids.set(nodo, id); aristas.set(id, []); ultimo = id;
    quedan.set(id, new WeakRef(nodo));
    di(`n ${id} ${resto.join(' ')}`);
    for (let p = Object.getPrototypeOf(nodo); p && p !== AudioNode.prototype; p = Object.getPrototypeOf(p))
      for (const k of Object.keys(crudos.get(p) ?? {})) { const v = crudos.get(p)[k].call(nodo); if (v instanceof AudioParam) params.set(v, `${id}.${k}`); }
    if (nodo instanceof AudioWorkletNode) {
      crudos.get(AudioWorkletNode.prototype).parameters.call(nodo).forEach((p, k) => params.set(p, `${id}.${k}`));
      const puerto = crudos.get(AudioWorkletNode.prototype).port.call(nodo), nombre = resto[1]; puertos.set(puerto, { id, nombre });
      oye.call(puerto, 'message', (e) => {
        const d = e.data, k = `${nombre} ${d?.type ?? ''}`, a = A.avisos[k] ??= { veces: 0, campos: {} }; a.veces++;
        if (d && typeof d === 'object') for (const [c, v] of Object.entries(d)) a.campos[c] = v === null ? 'null' : typeof v === 'object' ? `${v.constructor.name}(${v.length ?? ''})` : typeof v; else a.campos['.'] = typeof d;
      });
    }
    return nodo;
  };
  const crudos = new Map(), oye = EventTarget.prototype.addEventListener;

  // Lo que se da al nacer, dicho como propiedades y parámetros
  const COMUNES = ['channelCount', 'channelCountMode', 'channelInterpretation'], DE_NACIMIENTO = { DelayNode: ['maxDelayTime'], ChannelSplitterNode: ['numberOfOutputs'], ChannelMergerNode: ['numberOfInputs'] };
  const naceCon = (nodo, tipo, o = {}) => {
    const suyas = DE_NACIMIENTO[tipo] ?? [];
    nace(nodo, [tipo, ...suyas.filter(k => o?.[k] !== undefined).map(k => `${k}=${num(o[k])}`)]);
    const id = ids.get(nodo);
    for (const [k, v] of Object.entries(o ?? {})) {
      if (suyas.includes(k) || v === undefined) continue;
      if (params.get(crudos.get(Object.getPrototypeOf(nodo))?.[k]?.call(nodo))) di(`p ${id}.${k} ${num(v)}`); else di(`v ${id} ${k} ${valor(v)}`);
    }
    return nodo;
  };
  const naceWorklet = (nodo, nombre, o = {}) => {
    const { numberOfInputs = 1, numberOfOutputs = 1, outputChannelCount, parameterData = {}, processorOptions = {}, ...mas } = o ?? {};
    nace(nodo, ['worklet', nombre, numberOfInputs, numberOfOutputs, outputChannelCount?.join(',') || '-', ...Object.keys(processorOptions ?? {}).length ? plano(processorOptions) : []]);
    const id = ids.get(nodo);
    for (const [k, v] of Object.entries(mas)) if (v !== undefined) di(`v ${id} ${k} ${valor(v)}`);
    for (const [k, v] of Object.entries(parameterData)) di(`p ${id}.${k} ${num(v)}`);
    return nodo;
  };

  const HACE = {
    connect(de, [a, sal = 0, ent = 0], r) {
      const l = aristas.get(ids.get(de)), x = a instanceof AudioParam ? `${sal} ${quien(a)}` : `${sal} ${quien(a)} ${ent}`;
      if (l.includes(x)) { suma(A.otros, 'conectar lo ya conectado'); return r; }
      l.push(x); di(`+ ${ids.get(de)} ${x}`); return r;
    },
    disconnect(de, [a, sal, ent]) {
      const l = aristas.get(ids.get(de)), van = typeof a === 'number' ? (x) => x.startsWith(`${a} `)
        : a === undefined ? () => true : (x) => { const [s, b, e] = x.split(' '); return b === String(quien(a)) && (sal === undefined || +s === sal) && (ent === undefined || +e === ent); };
      suma(A.otros, `soltar: ${typeof a === 'number' ? 'una salida' : a === undefined ? 'todo' : a instanceof AudioParam ? 'de un parámetro' : sal === undefined ? 'de un nodo' : 'de un nodo y una salida'}`);
      for (const x of l.filter(van)) di(`- ${ids.get(de)} ${x}`);
      aristas.set(ids.get(de), l.filter(x => !van(x)));
    }
  };

  const envuelve = (nombre, proto) => {
    if (crudos.has(proto)) return;
    const get = {}; crudos.set(proto, get);
    for (const [k, d] of Object.entries(Object.getOwnPropertyDescriptors(proto))) {
      if (k === 'constructor' || typeof k !== 'string') continue;
      if (d.get) {
        get[k] = d.get;
        Object.defineProperty(proto, k, { ...d,
          get() { const r = d.get.call(this); suma(A.lee, `${nombre}.${k}`); return r; },
          ...d.set && { set(v) {
            const antes = pasadas; d.set.call(this, v);
            if (k.startsWith('on')) { suma(A.escucha, `${nombre}.${k}`); return; }
            if (this instanceof AudioParam) { const p = params.get(this); if (p) di(k === 'value' ? `p ${p} ${num(v)}` : `v ${p} ${k} ${valor(v)}`); }
            else if (this instanceof AudioNode) { if (ids.has(this)) di(`v ${ids.get(this)} ${k} ${valor(v)}`); }
            else suma(A.otros, `poner ${nombre}.${k}`);
          } } });
      } else if (typeof d.value === 'function') {
        Object.defineProperty(proto, k, { ...d, value: function (...x) {
          let r;
          try { r = d.value.apply(this, x); } catch (e) { suma(A.errores, `${nombre}.${k}: ${e.name}`); throw e; }
          if (this instanceof AudioParam) { const p = params.get(this); if (p) di(`e ${p} ${k} ${x.map(valor).join(' ')}`); }
          else if (this instanceof AudioNode) {
            if (!ids.has(this)) return r;
            if (HACE[k]) return HACE[k](this, x, r), r;
            if (k === 'start' || k === 'stop') di(`s ${ids.get(this)} ${k} ${num(x[0] ?? 0)}`); else suma(A.otros, `${nombre}.${k}`);
          } else if (this instanceof BaseAudioContext) {
            if (!mio(this)) { suma(A.otros, `otro contexto: ${k}`); return r; }
            if (r instanceof AudioNode) {
              const tipo = r.constructor.name, suyas = DE_NACIMIENTO[tipo];
              naceCon(r, tipo, suyas && x[0] !== undefined ? { [suyas[0]]: x[0] } : {});
              if (!suyas && x.length) suma(A.otros, `${k}(${x.map(y => y?.constructor?.name).join()})`);
            } else if (k === 'resume' || k === 'suspend' || k === 'close') { if (!this.__llevado) di(`k ${k}`); }
            else suma(A.otros, `${nombre}.${k}`);
          } else if (k !== 'get' && k !== 'forEach' || !(this instanceof AudioParamMap)) suma(A.otros, `${nombre}.${k}`);
          else suma(A.lee, `${nombre}.${k}`);
          return r;
        } });
      }
    }
  };

  const RAICES = [BaseAudioContext, AudioNode, AudioParam, AudioParamMap, AudioWorklet, Worklet, AudioBuffer, PeriodicWave].map(x => x.prototype);
  const clases = Object.getOwnPropertyNames(window).filter(k => /^[A-Z]/.test(k)).map(k => [k, (() => { try { return window[k]; } catch { return null; } })()])
    .filter(([, C]) => typeof C === 'function' && C.prototype && RAICES.some(r => r === C.prototype || r.isPrototypeOf(C.prototype)));
  for (const [k, C] of clases) envuelve(C.name || k, C.prototype);
  for (const [k, C] of clases) {
    const P = new Proxy(C, { construct(T, x, N) {
      const r = Reflect.construct(T, x, N === P ? T : N);
      if (r instanceof BaseAudioContext) {
        if (k === 'AudioContext' || k === 'webkitAudioContext') {
          if (!ctx) { ctx = r; ids.set(crudos.get(BaseAudioContext.prototype).destination.call(r), 0); A.sampleRate = frec.call(r); A.opciones = JSON.stringify(x[0]); } else suma(A.otros, 'otro AudioContext');
        } else suma(A.otros, `otro contexto: ${k}`);
      } else if (r instanceof AudioWorkletNode) { if (mio(x[0])) naceWorklet(r, x[1], x[2]); }
      else if (r instanceof AudioNode) { if (mio(x[0])) naceCon(r, C.name, x[1]); }
      else suma(A.otros, `new ${k}`);
      return r;
    } });
    window[k] = P;
  }

  MessagePort.prototype.postMessage = function (m, ...r) {
    const p = puertos.get(this);
    if (p) { di(`m ${p.id} ${plano(m).join(' ')}`); const t = Array.isArray(r[0]) ? r[0] : r[0]?.transfer; if (t?.length) suma(A.otros, `transferir a ${p.nombre}: ${t.map(x => x.constructor.name)}`); }
    return avisa.call(this, m, ...r);
  };
  const { get, set } = Object.getOwnPropertyDescriptor(MessagePort.prototype, 'onmessage');
  Object.defineProperty(MessagePort.prototype, 'onmessage', { configurable: true, get, set(f) { const p = puertos.get(this); if (p) suma(A.escucha, `puerto de ${p.nombre}`); set.call(this, f); } });
  EventTarget.prototype.addEventListener = function (t, ...r) {
    if (this instanceof AudioNode || this instanceof BaseAudioContext) suma(A.escucha, `${this.constructor.name} ${t}`);
    else if (puertos.has(this)) suma(A.escucha, `puerto de ${puertos.get(this).nombre} (${t})`);
    return oye.call(this, t, ...r);
  };
  A.vivos = () => [...quedan].filter(([, r]) => r.deref()).length;
}
