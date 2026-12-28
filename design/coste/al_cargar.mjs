#!/usr/bin/env node
// Lo que tardan los mandos en llegar a su sitio al cargar un patch, contado desde que vuelve el volumen y por lo que sale por los altavoces.
//   node design/coste/al_cargar.mjs [web=../../src]
// Un tono; se carga encima un patch que solo cambia un mando. Altura: última vuelta de la onda a más de 17 cents (1 %) de la
// final. Niveles: último trozo de 5 ms a más de 0,5 dB del final. «nada» es lo que tarda en subir el propio volumen.
import { abrir } from '../tutoriales/servir.mjs';
import { celdaDe } from '../../src/assets/js/tutoriales/filas.js';

const { page, cerrar } = await abrir({ web: process.argv[2] ?? '../../src' });
const celda = (de, a) => { const c = celdaDe(['audio', de, a]); return [c.r, c.c]; };
const P = { directo: celda('osc/1/sineSaw', 'salida/1'), aFiltro: celda('osc/1/sineSaw', 'lp/1'), deFiltro: celda('lp/1', 'salida/1') };
const filas = await page.evaluate(async (P) => {
  const app = window._synthApp, { mandosDe } = await import('./assets/js/sala/mandos.js');
  await app.ensureAudio(); await app.engine.audioCtx.resume(); await app.engine.ensureWorkletReady();
  const mandos = mandosDe(app), ctx = app.engine.audioCtx, espera = (ms) => new Promise(r => setTimeout(r, ms));
  await ctx.audioWorklet.addModule(URL.createObjectURL(new Blob([`registerProcessor('graba', class extends AudioWorkletProcessor {
    constructor() { super(); this.x = []; this.port.onmessage = () => { this.port.postMessage([this.x, this.de]); this.x = []; this.de = undefined; }; }
    process([e]) { this.de ??= currentFrame; this.x.push(...(e[0] ?? new Float32Array(128))); return true; } });`], { type: 'text/javascript' })));
  const graba = new AudioWorkletNode(ctx, 'graba'), fs = ctx.sampleRate;
  app.engine.merger.connect(graba);
  const soltar = () => new Promise(r => { graba.port.onmessage = (e) => r(e.data); graba.port.postMessage(0); });
  const g0 = app.engine.masterGains[0].gain, deSerie = g0.setTargetAtTime; let vuelve = 0;
  g0.setTargetAtTime = function (v, t, tau) { if (v > 0) vuelve = t; return deSerie.call(this, v, t, tau); };
  const poner = (o) => { for (const [k, v] of Object.entries(o)) mandos.get(k).poner(v); };
  const pin = ([r, c], si) => app.largeMatrixAudio.ponerPin(r, c, si ? 'GREY' : null);
  const base = { 'osc/1/frequency': 7, 'osc/1/sineLevel': 1, 'salida/1/level': 9, 'salida/1/filter': 0, 'salida/1/pan': 0, 'salida/1/power': true, 'lp/1/frequency': 9, 'lp/1/response': 0, 'lp/1/level': 6 };
  const casos = [['nada', {}, {}], ['altura, hacia abajo', { 'osc/1/frequency': 9 }, { 'osc/1/frequency': 5 }, 1], ['altura, hacia arriba', { 'osc/1/frequency': 5 }, { 'osc/1/frequency': 9 }, 1],
    ['corte del filtro', { filtro: 1, 'lp/1/frequency': 9 }, { filtro: 1, 'lp/1/frequency': 5 }], ['nivel del oscilador', { 'osc/1/sineLevel': 1 }, { 'osc/1/sineLevel': 0.4 }],
    ['nivel de la salida', { 'salida/1/level': 10 }, { 'salida/1/level': 5 }], ['filtro de la salida', { 'salida/1/filter': 5 }, { 'salida/1/filter': -5 }]];
  const patch = async ({ filtro, ...o }) => { pin(P.directo, !filtro); pin(P.aFiltro, filtro); pin(P.deFiltro, filtro); poner({ ...base, ...o }); await espera(100); return structuredClone(app._serializeCurrentState()); };
  const filas = [];
  for (const [que, a, b, altura] of casos) {
    const pb = await patch(b), pa = await patch(a), ms = [];
    for (let v = 0; v < 4; v++) {
      await app._applyPatch(pa); await espera(900); await soltar();
      await app._applyPatch(pb); await espera(1500);
      const [x, de] = await soltar(), t0 = Math.round(vuelve * fs - de), trozos = [];
      if (altura) {
        for (let i = Math.max(1, t0 + 0.005 * fs | 0), antes = 0; i < x.length; i++) if (x[i - 1] < 0 && x[i] >= 0) { const c = i - x[i] / (x[i] - x[i - 1]); if (antes) trozos.push([c, 1 / (c - antes)]); antes = c; }
      } else {
        const n = Math.round(0.005 * fs);
        for (let i = t0; i + n < x.length; i += n) { let s = 0; for (let j = i; j < i + n; j++) s += x[j] * x[j]; trozos.push([i + n, Math.sqrt(s / n)]); }
      }
      const fin = trozos.slice(-20).reduce((s, [, y]) => s + y, 0) / Math.min(20, trozos.length), lejos = altura ? 0.01 : 0.06;
      const tarde = trozos.filter(([, y]) => Math.abs(y / fin - 1) > lejos).at(-1);
      ms.push(tarde ? Math.round((tarde[0] - t0) / fs * 1000) : 0);
      if (v === 3) filas.push([que, ms, fin * (altura ? fs : 1), trozos.length ? trozos[0][1] * (altura ? fs : 1) : NaN]);
    }
  }
  return filas;
}, P);
for (const [que, ms, fin, primero] of filas) console.log(`${que.padEnd(24)} ${ms.map(m => String(m).padStart(5)).join('')} ms   al volver ${primero.toPrecision(4)}, al final ${fin.toPrecision(4)}`);
await cerrar();
process.exit(0);
