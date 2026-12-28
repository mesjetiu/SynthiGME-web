#!/usr/bin/env node
// Lo que cambia valores sin bajar el volumen (deshacer, los pasos de los tutoriales y reiniciar un módulo o un panel): cuánto
// tarda un salto grande en llegar, y el mayor escalón que suena por el camino. Hoy, y si se pusiera de golpe tal cual.
//   node design/coste/sin_bajar.mjs [web=../../src]
// Llegar: la altura, a 17 cents (1 %) de la final; los niveles, a 0,5 dB. El escalón, como en chasquidos.mjs.
import { abrir } from '../tutoriales/servir.mjs';
import { celdaDe } from '../../src/assets/js/tutoriales/filas.js';

const { page, cerrar } = await abrir({ web: process.argv[2] ?? '../../src' });
const celda = (de, a) => { const c = celdaDe(['audio', de, a]); return [c.r, c.c]; };
const P = { directo: celda('osc/1/sineSaw', 'salida/1'), aFiltro: celda('osc/1/sineSaw', 'lp/1'), deFiltro: celda('lp/1', 'salida/1') };
const filas = await page.evaluate(async (P) => {
  const app = window._synthApp, { mandosDe } = await import('./assets/js/sala/mandos.js'), { setDeGolpe } = await import('./assets/js/utils/deGolpe.js');
  await app.ensureAudio(); await app.engine.audioCtx.resume(); await app.engine.ensureWorkletReady();
  const mandos = mandosDe(app), ctx = app.engine.audioCtx, fs = ctx.sampleRate, espera = (ms) => new Promise(r => setTimeout(r, ms));
  await ctx.audioWorklet.addModule(URL.createObjectURL(new Blob([`registerProcessor('graba', class extends AudioWorkletProcessor {
    constructor() { super(); this.x = []; this.port.onmessage = () => { this.port.postMessage(this.x); this.x = []; }; }
    process([e]) { this.x.push(...(e[0] ?? new Float32Array(128))); return true; } });`], { type: 'text/javascript' })));
  const graba = new AudioWorkletNode(ctx, 'graba'); app.engine.merger.connect(graba);
  const soltar = () => new Promise(r => { graba.port.onmessage = (e) => r(e.data); graba.port.postMessage(0); });
  const poner = (o) => { for (const [k, v] of Object.entries(o)) mandos.get(k).poner(v); };
  const pin = ([r, c], si) => app.largeMatrixAudio.ponerPin(r, c, si ? 'GREY' : null);
  const base = { 'osc/1/frequency': 7, 'osc/1/sineLevel': 1, 'salida/1/level': 9, 'salida/1/filter': 0, 'salida/1/pan': 0, 'salida/1/power': true, 'lp/1/frequency': 9, 'lp/1/response': 0, 'lp/1/level': 6 };
  const patch = async ({ filtro, ...o }) => { pin(P.directo, !filtro); pin(P.aFiltro, filtro); pin(P.deFiltro, filtro); poner({ ...base, ...o }); await espera(100); return structuredClone(app._serializeCurrentState()); };
  /** De dónde a dónde se mueve, según lo que se mira: la altura por vueltas de la onda, el nivel por trozos de 5 ms. */
  const mirar = (x, altura) => {
    const t = [], n = Math.round(0.005 * fs);
    if (altura) for (let i = 1, antes = 0; i < x.length; i++) { if (x[i - 1] < 0 && x[i] >= 0) { const c = i - x[i] / (x[i] - x[i - 1]); if (antes) t.push([antes, c, fs / (c - antes)]); antes = c; } }
    else for (let i = 0; i + n < x.length; i += n) { let s = 0; for (let j = i; j < i + n; j++) s += x[j] * x[j]; t.push([i, i + n, Math.sqrt(s / n)]); }
    const media = (a) => a.reduce((s, [, , y]) => s + y, 0) / a.length, de = media(t.slice(0, 5)), a = media(t.slice(-10)), lejos = altura ? 0.01 : 0.06;
    const sale = t.find(([, , y]) => Math.abs(y / de - 1) > lejos), llega = t.filter(([, , y]) => Math.abs(y - a) > lejos * Math.max(a, 1e-3)).at(-1);
    let esc = 0; for (let i = 1; i < x.length - 1; i++) esc = Math.max(esc, Math.abs(x[i + 1] - 2 * x[i] + x[i - 1]));
    return { de, a, ms: sale && llega ? Math.max(0, Math.round((llega[1] - sale[0]) / fs * 1000)) : 0, esc };
  };
  const casos = [['altura, 8 a 6', { 'osc/1/frequency': 8 }, { 'osc/1/frequency': 6 }, 1], ['altura, 6 a 8', { 'osc/1/frequency': 6 }, { 'osc/1/frequency': 8 }, 1],
    ['corte del filtro, 9 a 5', { filtro: 1 }, { filtro: 1, 'lp/1/frequency': 5 }], ['nivel del oscilador, 1 a 0,4', {}, { 'osc/1/sineLevel': 0.4 }], ['nivel de la salida, 10 a 5', { 'salida/1/level': 10 }, { 'salida/1/level': 5 }]];
  const filas = [];
  const una = async (que, antes, hacer, altura) => {
    const r = [];
    for (let v = 0; v < 6; v++) { await antes(); await espera(600 + 7 * v); await soltar(); await espera(60); await hacer(); await espera(500); r.push(mirar(await soltar(), altura)); }
    filas.push([que, r.map(q => q.ms), Math.max(...r.map(q => q.esc)), r[0].de, r[0].a]);
  };
  for (const [que, a, b, altura] of casos) {
    const pb = await patch(b), pa = await patch(a), antes = () => app._applyPatch(pa);
    await una(`${que}: hoy`, antes, () => app._applyPatch(pb, { soloDiferencias: true }), altura);
    await una(`${que}: de golpe`, antes, async () => { setDeGolpe(true); try { await app._applyPatch(pb, { soloDiferencias: true }); } finally { setDeGolpe(false); } }, altura);
  }
  const pr = await patch({}), osc = app._getModulesForPanel('panel-3').find(m => m.id === 'panel3-osc-1');
  await una(`reiniciar el oscilador 1: hoy`, () => app._applyPatch(pr), () => app._resetModule(osc.type, osc.ui));
  const sal = app._getModulesForPanel('panel-output');
  await una(`reiniciar el panel de salidas (${sal.length} módulos): hoy`, () => app._applyPatch(pr), () => { for (const m of sal) app._resetModule(m.type, m.ui); });
  return filas;
}, P);
for (const [que, ms, esc, de, a] of filas) console.log(`${que.padEnd(52)} ${ms.map(m => String(m).padStart(4)).join('')} ms   escalón ${(100 * esc).toFixed(1).padStart(5)} %   de ${de.toPrecision(3)} a ${a.toPrecision(3)}`);
await cerrar();
process.exit(0);
