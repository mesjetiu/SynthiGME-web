#!/usr/bin/env node
// Apunta todo lo que la aplicación le pide al motor de sonido desde que se enciende hasta un segundo después de abrir un sonido: qué nodos crea,
// con qué opciones, cómo los une, qué parámetros les pone y qué mensajes les manda. Para hacer copias de lo mismo en otra página (usado.js).
//   node design/coste/apuntar.mjs <carpeta de salida> [ritmo,secuencia]
//   APARTE=1   cada sonido en su página, desde lo de fábrica; si no, seguidos en la misma, uno detrás de otro, que es como se abren luego
// Deja en ella calentar.js, que es usado.js con lo apuntado dentro: ANTES=@<carpeta>/calentar.js … abriendo.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { abrir } from '../tutoriales/servir.mjs';

const APUNTAR = () => {
  const L = window.__lista = [], de = new WeakMap(), nodos = [], cuenta = { fallos: {} };
  // Lo que JSON no sabe llevar
  const lleva = (x) => {
    if (typeof x === 'number') return Number.isFinite(x) ? x : { $n: String(x) };
    if (x === null || typeof x !== 'object') return x === undefined ? { $u: 1 } : x;
    if (de.has(x)) return { $r: de.get(x) };
    if (ArrayBuffer.isView(x)) return { $t: x.constructor.name, v: [...x].map(lleva) };
    if (Array.isArray(x)) return x.map(lleva);
    if (Object.getPrototypeOf(x) !== Object.prototype) { const n = x.constructor?.name; cuenta.fallos[n] = (cuenta.fallos[n] ?? 0) + 1; return { $u: 1 }; }
    return Object.fromEntries(Object.entries(x).map(([k, v]) => [k, lleva(v)]));
  };
  let ctx = null, dentro = 0;
  const apunta = (o) => { L.push({ ...o, t: ctx?.currentTime ?? 0 }); };
  const nace = (n, o) => {
    if (n.context instanceof OfflineAudioContext) return n;
    ctx ??= n.context; if (n.context !== ctx) return n;
    de.set(ctx.destination, 0);
    const id = nodos.push(n); de.set(n, id);
    if (n instanceof AudioWorkletNode) { n.parameters.forEach((p, k) => de.set(p, `${id}.${k}`)); de.set(n.port, id); }
    else for (const k in n) if (n[k] instanceof AudioParam) de.set(n[k], `${id}.${k}`);
    apunta({ que: 'nace', id, ...o() }); return n;
  };
  for (const k of Object.getOwnPropertyNames(BaseAudioContext.prototype).filter(k => /^create/.test(k) && !/Periodic|Buffer$/.test(k))) {
    const f = BaseAudioContext.prototype[k];
    BaseAudioContext.prototype[k] = function (...a) { return nace(f.apply(this, a), () => ({ por: k, a: lleva(a) })); };
  }
  for (const k of Object.getOwnPropertyNames(window).filter(k => /Node$/.test(k) && window[k]?.prototype instanceof AudioNode))
    window[k] = new Proxy(window[k], { construct(T, a, N) { const n = Reflect.construct(T, a, N); return nace(n, () => ({ con: k, a: lleva(a.slice(1)) })); } });
  const envuelve = (P, k, que) => { const f = P[k]; P[k] = function (...a) {
    if (de.has(this) && !dentro) apunta({ que, k, id: de.get(this), a: lleva(a) });
    dentro++; try { return f.apply(this, a); } finally { dentro--; } }; };
  for (const k of ['connect', 'disconnect']) envuelve(AudioNode.prototype, k, 'nodo');
  for (const k of ['start', 'stop']) envuelve(AudioScheduledSourceNode.prototype, k, 'nodo');
  for (const k of Object.getOwnPropertyNames(AudioParam.prototype).filter(k => /AtTime$|^cancel/.test(k))) envuelve(AudioParam.prototype, k, 'param');
  const v = Object.getOwnPropertyDescriptor(AudioParam.prototype, 'value');
  Object.defineProperty(AudioParam.prototype, 'value', { ...v, set(x) { if (de.has(this)) apunta({ que: 'vale', id: de.get(this), a: lleva(x) }); v.set.call(this, x); } });
  const m = MessagePort.prototype.postMessage;
  MessagePort.prototype.postMessage = function (...a) { if (de.has(this)) apunta({ que: 'dice', id: de.get(this), a: lleva(a[0]) }); return m.apply(this, a); };
  // Lo que se pone como una propiedad, tal como está al acabar
  window.__acabar = () => {
    const props = nodos.map((n) => n instanceof AudioWorkletNode ? null : Object.fromEntries(['type', 'curve', 'oversample', 'channelCount', 'channelCountMode', 'channelInterpretation', 'fftSize']
      .filter(k => k in n && n[k] !== null).map(k => [k, lleva(n[k])])));
    return JSON.stringify({ lista: L, props, fallos: cuenta.fallos });
  };
};

const [carpeta, cuales = 'ritmo,secuencia'] = process.argv.slice(2), fases = [], quieto = (ms) => new Promise(r => setTimeout(r, ms));
const cuenta = (l) => { const c = {}; for (const x of l) if (x.con === 'AudioWorkletNode') { const k = x.a[0]; c[k] = (c[k] ?? 0) + 1; } return Object.entries(c).map(([k, n]) => `${k} ${n}`).join(', ') || 'ninguno'; };
let pagina;
for (const id of cuales.split(',')) {
  const nueva = !pagina || !!process.env.APARTE;
  if (nueva) {
    await pagina?.cerrar(); pagina = await abrir({ antes: `(${APUNTAR})()` });
    await pagina.page.evaluate(async () => { const app = window._synthApp; await app.ensureAudio(); await app.engine.audioCtx.resume(); await app.engine.ensureWorkletReady(); }); await quieto(2000);
  }
  const antes = await pagina.page.evaluate((id) => { const n = window.__lista.length; document.dispatchEvent(new CustomEvent('synth:sonidos', { detail: { id } })); return n; }, id);
  await quieto(1500);
  const { lista, props, fallos } = JSON.parse(await pagina.page.evaluate(() => window.__acabar())), desde = nueva ? 0 : fases.at(-1).hasta;
  fases.push({ id, nueva, hasta: lista.length, lista: lista.slice(desde), props });
  console.log(`${id}: ${lista.length - desde} cosas, sin saber llevar ${JSON.stringify(fallos)}\n  de antes:   ${cuenta(lista.slice(desde, antes))}\n  al abrirlo: ${cuenta(lista.slice(antes))}`);
}
await pagina.cerrar();
writeFileSync(`${carpeta}/calentar.js`, `const APUNTADO = ${JSON.stringify(fases)};\n${readFileSync(new URL('./usado.js', import.meta.url), 'utf8')}`);
process.exit(0);
