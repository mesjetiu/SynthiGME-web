#!/usr/bin/env node
// En qué worklets entra el navegador en los dos montajes a medio hacer: cuántas veces por bloque, de verdad. Cuenta llamadas, no tiempo: la carga de la máquina no lo cambia.
//   [NAVEGADOR=webkit] node design/coste/entran.mjs
import { abrir } from '../tutoriales/servir.mjs';
import { celdaDe } from '../../src/assets/js/tutoriales/filas.js';
import { normal, sinSalida, otraRama } from './montajes.mjs';

const CUENTA = `const R = registerProcessor, n = globalThis.__n = {}; let k = 0;
  globalThis.registerProcessor = (nombre, C) => R(nombre, class extends C { constructor(o) { super(o); this.__k = nombre + '#' + k++; n[this.__k] = 0; } process(a, b, c) { n[this.__k]++; return super.process(a, b, c); } });
  R('cuenta', class extends AudioWorkletProcessor { constructor() { super(); this.port.onmessage = () => this.port.postMessage({ ...n, bloques: Math.round(currentFrame / 128) }); } process() { return true; } });`;
for (const [nombre, m] of Object.entries({ normal, 'sin salida': sinSalida, 'otra rama': otraRama })) {
  const { page, cerrar } = await abrir();
  await page.addInitScript((codigo) => {
    const pone = AudioWorklet.prototype.addModule, ya = new WeakMap();
    AudioWorklet.prototype.addModule = async function (...a) { if (!ya.has(this)) ya.set(this, pone.call(this, `data:text/javascript,${encodeURIComponent(codigo)}`)); await ya.get(this); return pone.apply(this, a); };
  }, CUENTA);
  await page.reload();
  await page.waitForFunction(() => window._synthApp?.largeMatrixControl && window._synthApp?.dormancyManager, null, { timeout: 60000 });
  await page.waitForTimeout(3000);
  const r = await page.evaluate(async ({ mandos, celdas }) => {
    const un = (ms) => new Promise(r => setTimeout(r, ms)), app = window._synthApp;
    const M = (window.__mandosDe ?? (await import('./assets/js/sala/mandos.js')).mandosDe)(app);
    await app.ensureAudio(); await app.engine.audioCtx.resume(); await app.engine.ensureWorkletReady();
    for (const [k, v] of Object.entries(mandos)) M.get(k)?.poner(v);
    for (const [m, r, c] of celdas) await app[m === 'audio' ? 'largeMatrixAudio' : 'largeMatrixControl'].ponerPin(r, c, 'GREY');
    await un(6000);
    const ctx = app.engine.audioCtx, q = new AudioWorkletNode(ctx, 'cuenta'); q.connect(ctx.destination);
    const pide = () => new Promise(r => { q.port.onmessage = ({ data }) => r(data); q.port.postMessage(0); });
    const a = await pide(); await un(4000); const b = await pide(), n = b.bloques - a.bloques, sale = {};
    for (const k of Object.keys(b)) if (k !== 'bloques' && !k.startsWith('cuenta')) { const t = k.split('#')[0]; (sale[t] ??= []).push(+((b[k] - (a[k] ?? 0)) / n).toFixed(2)); }
    return { n, sale, despiertos: [...app.dormancyManager._moduleStates].filter(([, e]) => !e.isDormant).map(([k]) => k) };
  }, { mandos: m.mandos, celdas: m.pines.map(p => { const c = celdaDe(p); return [p[0], c.r, c.c]; }) });
  console.log(`${nombre} (${r.n} bloques) · despiertos: ${r.despiertos.join(' ')}`);
  for (const [k, l] of Object.entries(r.sale)) console.log(`  ${k.padEnd(28)} ${l.join(' ')}`);
  await cerrar();
}
process.exit(0);
