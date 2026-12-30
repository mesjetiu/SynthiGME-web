#!/usr/bin/env node
// Al poner un pin en un módulo dormido, ¿cuánto tarda en avisársele que despierte, y cuánto en sonar? (Q10c)
//   [NAVEGADOR=firefox|webkit] [VECES=8] node design/coste/despertar_aviso.mjs [web=../../src]
// Todo contado desde el pin, en ms. El sonido, cuando llega a -6 dB de lo que queda después. «Despertando en el momento» se salta la
// espera al fotograma. El reloj del sonido va a saltos de un bloque del navegador: por debajo de unos 15 ms no distingue.
import { abrir } from '../tutoriales/servir.mjs';
import { celdaDe } from '../../src/assets/js/tutoriales/filas.js';

const pines = (m, entra) => ({ sale: celdaDe(['audio', m, 'osciloscopio/X']), entra: celdaDe(['audio', 'osc/1/sineSaw', entra]) });
const CASOS = [
  ['octavas', pines('octava', 'octava')],
  ['octavas, despertando en el momento', pines('octava', 'octava'), true],
  ['paso bajo', pines('lp/1', 'lp/1')],
  ['paso bajo, despertando en el momento', pines('lp/1', 'lp/1'), true],
  ['ruido', { sale: celdaDe(['audio', 'ruido/1', 'osciloscopio/X']) }],
  ['ruido, despertando en el momento', { sale: celdaDe(['audio', 'ruido/1', 'osciloscopio/X']) }, true]
];
const { page, errores, cerrar } = await abrir({ web: process.argv[2] ?? '../../src' });
const r = await page.evaluate(async ({ casos, VECES }) => {
  const espera = (ms) => new Promise(r => setTimeout(r, ms));
  const app = window._synthApp, { engine } = app;
  const mandos = (await import('./assets/js/sala/mandos.js')).mandosDe(app);
  await app.ensureAudio(); await engine.audioCtx.resume(); await engine.ensureWorkletReady();
  const ctx = engine.audioCtx, fs = ctx.sampleRate;
  const codigo = `registerProcessor('graba', class extends AudioWorkletProcessor {
    constructor() { super(); this.b = null; this.port.onmessage = ({ data }) => { this.b = new Float32Array(data); this.i = 0; this.port.postMessage(currentTime); }; }
    process([e]) { if (this.b) { if (e[0]) this.b.set(e[0].subarray(0, this.b.length - this.i), this.i); this.i += 128; if (this.i >= this.b.length) { this.port.postMessage(this.b); this.b = null; } } return true; } });`;
  await ctx.audioWorklet.addModule(`data:text/javascript,${encodeURIComponent(codigo)}`);
  const oido = new AudioWorkletNode(ctx, 'graba', { channelCount: 1, channelCountMode: 'explicit' });
  app.oscilloscope.inputX.connect(oido); oido.connect(ctx.destination);
  const poner = (k, v) => mandos.get(k).poner(v);
  for (const [k, v] of [['osc/1/frequency', 6], ['osc/1/sawtoothLevel', 1], ['octava/3', 4], ['ruido/1/level', 10], ['lp/1/level', 10], ['lp/1/frequency', 8], ['reverb/level', 10]]) poner(k, v);
  const pin = ({ r, c }, si) => app.largeMatrixAudio.ponerPin(r, c, si ? 'GREY' : null);
  const gestor = app.dormancyManager, todos = gestor.updateAllStates;
  let avisado; gestor.updateAllStates = function (...x) { avisado ??= performance.now(); return todos.apply(this, x); };
  const sale = {};
  for (const [nombre, p, ya] of casos) {
    const tardan = [], avisan = []; let traza;
    for (let i = 0; i < VECES; i++) {
      if (p.entra) pin(p.entra, true); pin(p.sale, true); await espera(300);
      pin(p.sale, false); if (p.entra) pin(p.entra, false); await espera(450);
      let empieza; const toma = new Promise(r => { oido.port.onmessage = ({ data }) => { if (typeof data === 'number') empieza = data; else r(data); }; });
      oido.port.postMessage(Math.round(0.6 * fs)); await espera(50);
      const t = ctx.currentTime, reloj = performance.now(); avisado = undefined;
      if (p.entra) pin(p.entra, true); pin(p.sale, true);
      if (ya) gestor.flushPendingUpdate();
      const b = await toma, n = Math.round(fs * 0.004), nivel = [];
      for (let k = 0; k + n <= b.length; k += Math.round(fs * 0.001)) nivel.push(Math.sqrt(b.subarray(k, k + n).reduce((m, v) => m + v * v, 0) / n));
      const fin = nivel.slice(-100).reduce((m, v) => m + v) / 100, desde = Math.round((t - empieza) * 1000);
      tardan.push(nivel.findIndex((v, k) => k >= desde - 5 && v > fin / 2) - desde);
      avisan.push(Math.round(avisado - reloj));
      if (!i) traza = nivel.slice(desde, desde + 90).filter((_, k) => k % 5 === 0).map(v => Math.round(20 * Math.log10(v / fin + 1e-9))).join(' ');
    }
    pin(p.sale, false); if (p.entra) pin(p.entra, false); await espera(450); // si no, el caso siguiente se oye con este debajo
    sale[nombre] = { tardan: tardan.join(' '), avisan: avisan.join(' '), 'dB cada 5 ms': traza };
  }
  return { base: ctx.baseLatency, fs, sale };
}, { casos: CASOS, VECES: +(process.env.VECES ?? 8) });
console.log(r.fs, r.base);
const resumen = (t) => { const v = t.split(' ').map(Number).sort((a, b) => a - b); return `${v[v.length >> 1]} (${v[0]} a ${v.at(-1)})`; };
console.table(Object.fromEntries(Object.entries(r.sale).map(([k, v]) => [k, { 'el aviso': resumen(v.avisan), 'el sonido': resumen(v.tardan) }])));
if (process.env.DETALLE) console.log(r.sale);
if (errores.length) console.log(errores.slice(0, 5));
await cerrar();
