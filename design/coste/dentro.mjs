#!/usr/bin/env node
// Lo que tarda cada process(), llamada a llamada: con el Synthi entero sonando, y el mismo módulo solo, con sus mismas opciones y parámetros.
//   node design/coste/dentro.mjs [web] [sonido=ritmo] [módulo,módulo…|-]      SEGUNDOS=8  COPIAS=1,2,10
//   QUITA=noise-generator   después, sin ese módulo, y con una grabación en su sitio: lo que ahorra él y lo que ahorran los que van detrás
//   BLOQUE=512              bloques de otro tamaño (renderSizeHint)
// El reloj es un hilo que no para de contar en una memoria compartida, leído al entrar y al salir: unas centésimas de microsegundo.
// Se da la mediana, que no se entera de si otro trabajo le quita el sitio a ratos. De paso, un cálculo de tamaño fijo dice a qué marcha va el procesador.
import { abrir } from '../tutoriales/servir.mjs';
import { hilos } from './aplicacion.mjs';

const [web = '../../src', sonido = 'ritmo', cuales = 'noise-generator'] = process.argv.slice(2);
const SEGUNDOS = Number(process.env.SEGUNDOS || 8), COPIAS = (process.env.COPIAS ?? '1,2,10').split(',').map(Number);
const espera = (ms) => new Promise(r => setTimeout(r, ms));

/** En el worklet: cada clase que se apunta, envuelta, con su propio código para que el motor la optimice por separado. */
const ENVOLVER = () => {
  const registrar = globalThis.registerProcessor, R = globalThis.__r = { t: new Int32Array(2), ev: new Int32Array(8), tope: 1 };
  globalThis.registerProcessor = (nombre, clase) => registrar(nombre, new Function('clase', 'R', `return class extends clase {
    constructor(o) { super(o); this.__id = o?.processorOptions?.__id ?? 0; }
    process(e, s, p) {
      const a = Atomics.load(R.t, 0), v = super.process(e, s, p), b = Atomics.load(R.t, 0), k = (R.t[1]++ % R.tope) * 4;
      R.ev[k] = this.__id; R.ev[k + 1] = a; R.ev[k + 2] = b; R.ev[k + 3] = currentFrame; return v;
    } }`)(clase, R));
  registrar('__reloj', class extends AudioWorkletProcessor {
    constructor({ processorOptions: o }) { super(); R.t = new Int32Array(o.t); R.ev = new Int32Array(o.ev); R.tope = R.ev.length / 4; this.x = 0.3; }
    process() { let x = this.x; const a = Atomics.load(R.t, 0); for (let i = 0; i < 2000; i++) x = x * 0.999 + 0.0001; const b = Atomics.load(R.t, 0), k = (R.t[1]++ % R.tope) * 4; R.ev[k] = -1; R.ev[k + 1] = a; R.ev[k + 2] = b; R.ev[k + 3] = currentFrame; this.x = x; return true; }
  });
};
const { QUITA, BLOQUE } = process.env;
const PAGINA = `${BLOQUE ? `{ const Real = AudioContext; window.AudioContext = class extends Real { constructor(o = {}) { super({ ...o, renderSizeHint: ${+BLOQUE} }); } }; }` : ''}(${(fuente) => {
  // Todos esperan al envoltorio, no solo el primero: el que se registre antes suena igual, pero no se cuenta
  const mete = AudioWorklet.prototype.addModule, hechos = new WeakMap(), Real = window.AudioWorkletNode;
  AudioWorklet.prototype.addModule = async function (...a) { (window.__modulos ??= []).push(new URL(a[0], document.baseURI).href); if (!hechos.has(this)) hechos.set(this, mete.call(this, URL.createObjectURL(new Blob([fuente], { type: 'text/javascript' })))); await hechos.get(this); return mete.apply(this, a); };
  const nodos = window.__nodos = [], conecta = AudioNode.prototype.connect;
  AudioNode.prototype.connect = function (a, ...r) { if (this instanceof AudioWorkletNode) (this.__van ??= []).push([a, ...r]); return conecta.call(this, a, ...r); };
  window.__quita = (nombre, grabacion) => {
    for (const { n } of nodos.filter(x => x.nombre === nombre && x.n.__van)) {
      const c = n.context, van = n.__van; n.disconnect(); conecta.call(n, new GainNode(c));
      if (!grabacion) continue;
      const b = c.createBuffer(1, 96000, 48000), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() - 0.5;
      const s = new AudioBufferSourceNode(c, { buffer: b, loop: true }); s.start(); for (const v of van) conecta.call(s, ...v);
    }
  };
  window.AudioWorkletNode = class AudioWorkletNode extends Real {
    constructor(c, nombre, o = {}) { const id = nodos.length + 1; super(c, nombre, { ...o, processorOptions: { ...o.processorOptions, __id: id } }); nodos.push({ nombre, o, n: this }); }
  };
  window.__reloj = (ctx) => {
    const t = new SharedArrayBuffer(8), ev = new SharedArrayBuffer(4 * 4 * (1 << 19));
    const w = window.__hilo = new Worker(URL.createObjectURL(new Blob(['onmessage = ({ data }) => { const t = new Int32Array(data); for (let i = 0; ; i = (i + 1) | 0) Atomics.store(t, 0, i); }'], { type: 'text/javascript' })));
    w.postMessage(t);
    const n = new Real(ctx, '__reloj', { numberOfInputs: 0, processorOptions: { t, ev } }); n.connect(ctx.destination);
    window.__medidas = { t: new Int32Array(t), ev: new Int32Array(ev) };
  };
  window.__mide = async (ms) => {
    const { t, ev } = window.__medidas, L = (x) => Atomics.load(t, 0), ritmos = [];
    ev.fill(0); Atomics.store(t, 1, 0);
    const t0 = performance.now(); let a = L(), r = t0;
    while (performance.now() - t0 < ms) { await new Promise(f => setTimeout(f, 100)); const b = L(), s = performance.now(); ritmos.push(((b - a) | 0) / (s - r) / 1000); a = b; r = s; }
    const porMicro = ritmos.sort((x, y) => x - y)[ritmos.length >> 1], l = [];
    for (let k = 0; k < ev.length && ev[k + 3]; k += 4) l.push([ev[k], ev[k + 1], ev[k + 2], ev[k + 3]]);
    return { porMicro, l };
  };
}})(${JSON.stringify(`(${ENVOLVER})()`)})`;

const med = (l, q = 0.5) => l.length ? l.sort((a, b) => a - b)[Math.floor(l.length * q)] : NaN;
/** De los apuntes: por nodo, la mediana en microsegundos; lo mismo, en el primer bloque de cada tanda y en los demás; y lo que pasa entre un worklet y el siguiente. */
function cuentas({ porMicro, l }) {
  const us = (x) => x / porMicro, de = new Map(), bloques = [];
  let tanda = 0, antes = null;
  for (const [id, a, b, f] of l) {
    const nuevo = !antes || f !== antes.f, hueco = antes ? us((a - antes.b) | 0) : Infinity;
    if (nuevo) { if (hueco > 1500) tanda = 0; else tanda++; bloques.push({ a, b, dentro: 0, tanda }); }
    const q = bloques.at(-1), d = us((b - a) | 0); q.b = b; q.dentro += d;
    if (!de.has(id)) de.set(id, []); de.get(id).push([d, tanda]);
    antes = { f, b };
  }
  return { de, bloques: bloques.map(q => ({ entero: us((q.b - q.a) | 0), dentro: q.dentro, tanda: q.tanda })) };
}
const linea = (l) => `${med(l.map(x => x[0])).toFixed(1).padStart(6)} µs (cuarto bajo ${med(l.map(x => x[0]), 0.25).toFixed(1)}, alto ${med(l.map(x => x[0]), 0.75).toFixed(1)}; primero de la tanda ${med(l.filter(x => x[1] === 0).map(x => x[0])).toFixed(1)})`;
const AISLADA = { 'Cross-Origin-Opener-Policy': 'same-origin', 'Cross-Origin-Embedder-Policy': 'require-corp' };   // sin esto no hay memoria compartida

const { page, cerrar, errores } = await abrir({ web, antes: PAGINA, cabeceras: AISLADA, args: ['--enable-blink-features=WebAudioConfigurableRenderQuantum'] });
await page.evaluate(async (id) => {
  const app = window._synthApp;
  await app.ensureAudio(); await app.engine.audioCtx.resume(); await app.engine.ensureWorkletReady();
  window.__reloj(app.engine.audioCtx);
  if (id !== 'nada') document.dispatchEvent(new CustomEvent('synth:sonidos', { detail: { id } }));
}, sonido);
await espera(8000);
const nodos = await page.evaluate(() => window.__nodos.map(({ nombre, o, n }) => ({ nombre, o: JSON.parse(JSON.stringify(o)), p: Object.fromEntries([...n.parameters].map(([k, v]) => [k, v.value])) })));
/** Lo que gasta el hilo del sonido entero, y cada process(). */
async function mide() {
  const suma = () => new Map([...hilos()].filter(([, h]) => /Realtime Audio|AudioWorklet/.test(h.nombre)).map(([k, h]) => [k, h.ns]));
  const a = suma(), t = process.hrtime.bigint(), crudo = await page.evaluate((ms) => window.__mide(ms), SEGUNDOS * 1000), b = suma(), pasa = Number(process.hrtime.bigint() - t);
  if (!crudo.l.length) console.log('sin apuntes:', [...new Set(errores)].join(' | ').slice(0, 600));
  return { ...cuentas(crudo), hilo: Math.max(...[...b].map(([k, ns]) => 100 * (ns - (a.get(k) ?? 0)) / pasa)) };
}
const dentro = await mide();
const resumen = (m) => `hilo ${m.hilo.toFixed(1)} %, patrón ${med(m.de.get(-1).map(x => x[0])).toFixed(1)}; ${[...m.de].filter(([id]) => id > 0).map(([id, l]) => `${nodos[id - 1].nombre.slice(0, 8)} ${med(l.map(x => x[0])).toFixed(1)}`).join(', ')}; de punta a punta ${med(m.bloques.slice(2).map(x => x.entero)).toFixed(0)}, en process() ${med(m.bloques.slice(2).map(x => x.dentro)).toFixed(0)}`;
if (QUITA) {
  console.log('entero:       ', resumen(dentro));
  await page.evaluate((n) => window.__quita(n, false), QUITA); await espera(500);
  console.log('sin él:       ', resumen(await mide()));
  await page.evaluate((n) => window.__quita(n, true), QUITA); await espera(500);
  console.log('una grabación:', resumen(await mide()));
}
const bloque = await page.evaluate(() => window._synthApp.engine.audioCtx.renderQuantumSize ?? 128);
if (BLOQUE || QUITA || cuales === '-') { console.log(`${sonido}, bloques de ${bloque}:`, resumen(dentro)); await cerrar(); process.exit(0); }
await cerrar();
console.log(`${sonido}, dentro: patrón ${linea(dentro.de.get(-1))}`);
const suma = {};
for (const [id, l] of [...dentro.de].filter(([id]) => id > 0)) { const n = nodos[id - 1].nombre; (suma[n] ??= []).push(l); }
for (const [n, ls] of Object.entries(suma).sort((a, b) => med(b[1].flat().map(x => x[0])) * b[1].length - med(a[1].flat().map(x => x[0])) * a[1].length)) for (const l of ls) console.log(`  ${n.padEnd(22)} ${linea(l)}`);
const b = dentro.bloques.slice(2);
console.log(`  del primer worklet al último: ${med(b.map(x => x.entero)).toFixed(0)} µs por bloque; dentro de los process(), ${med(b.map(x => x.dentro)).toFixed(0)}`);

for (const cual of cuales.split(',').filter(Boolean)) {
  const ids = [...dentro.de.keys()].filter(id => id > 0 && nodos[id - 1].nombre === cual);
  if (!ids.length) { console.log(`${cual}: no suena`); continue; }
  for (const N of COPIAS) {
    const { page, cerrar } = await abrir({ web, antes: PAGINA, cabeceras: AISLADA, args: ['--enable-blink-features=WebAudioConfigurableRenderQuantum'] });
    const url = page.url();
    await page.waitForFunction(() => window.__modulos?.length);
    const modulos = await page.evaluate(() => window.__modulos);
    await page.goto(new URL('assets/js/app.js', url).href);
    await page.evaluate(async ({ nodo, N, modulos }) => {
      const ctx = window.ctx = new AudioContext({ latencyHint: 'interactive', sampleRate: 48000 });
      for (const m of modulos) await ctx.audioWorklet.addModule(m);
      window.__reloj(ctx);
      const callada = new GainNode(ctx, { gain: 0.001 }); callada.connect(ctx.destination);
      // A lo que entra, un ruido: el mismo para todas las copias
      const b = ctx.createBuffer(1, 96000, 48000), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() - 0.5;
      const ruido = new AudioBufferSourceNode(ctx, { buffer: b, loop: true }); ruido.start();
      for (let i = 0; i < N; i++) {
        const n = new AudioWorkletNode(ctx, nodo.nombre, nodo.o);
        for (const [k, v] of Object.entries(nodo.p)) n.parameters.get(k).value = v;
        if (n.numberOfInputs) ruido.connect(n, 0, 0);
        n.connect(callada);
      }
      await ctx.resume();
    }, { nodo: nodos[ids[0] - 1], N, modulos });
    await espera(3000);
    const solo = cuentas(await page.evaluate((ms) => window.__mide(ms), SEGUNDOS * 1000));
    console.log(`${cual}, solo × ${N}: patrón ${med(solo.de.get(-1).map(x => x[0])).toFixed(1)}; cada uno ${linea([...solo.de].filter(([id]) => id > 0).flatMap(([, l]) => l))}`);
    await cerrar();
  }
}
process.exit(0);
