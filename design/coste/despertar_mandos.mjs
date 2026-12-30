#!/usr/bin/env node
// Un mando que se baja con su módulo dormido (sin pines): al poner el pin, ¿entra ya en su sitio o se le oye bajar?
//   [NAVEGADOR=firefox|webkit] node design/coste/despertar_mandos.mjs [web=../../src]
// Se escucha en la entrada X del osciloscopio, sin canal de salida en medio. Dice cuánto se aparta de lo que queda después, en dB
// (o, en las tensiones, en voltios), de 3 a 15 ms y de 15 a 40 ms tras entrar. Sin deslizarse, cerca de 0.
import { abrir } from '../tutoriales/servir.mjs';
import { celdaDe } from '../../src/assets/js/tutoriales/filas.js';

const CASOS = [
  // nombre, matriz, fuente, mando, de, a, otros mandos, otros pines
  ['ruido, nivel', 'audio', 'ruido/1', 'ruido/1/level', 10, 4],
  ['ruido, color', 'audio', 'ruido/1', 'ruido/1/colour', 10, 0, { 'ruido/1/level': 10 }],
  ['paso bajo, corte', 'audio', 'lp/1', 'lp/1/frequency', 10, 4, { 'lp/1/level': 10 }, 'lp/1'],
  ['paso bajo, nivel', 'audio', 'lp/1', 'lp/1/level', 10, 4, { 'lp/1/frequency': 8 }, 'lp/1'],
  ['anillo, nivel', 'audio', 'anillo/1', 'anillo/1/level', 10, 4, {}, 'anillo/1/a', 'anillo/1/b'],
  ['reverb, nivel', 'audio', 'reverb', 'reverb/level', 10, 4, {}, 'reverb'],
  ['eco, nivel', 'audio', 'eco', 'eco/level', 10, 4, {}, 'eco'],
  ['octavas, banda 3', 'audio', 'octava', 'octava/3', 10, 4, {}, 'octava'],
  ['entrada, nivel', 'audio', 'entrada/1', 'entrada/1', 10, 4],
  ['retorno, nivel', 'audio', 'retorno/1', 'retorno/1/level', 10, 4],
  ['joystick, posición', 'control', 'joystick/left/x', 'joystick/left/x', 1, -1, { 'joystick/left/rangeX': 10 }],
  ['joystick, rango', 'control', 'joystick/left/x', 'joystick/left/rangeX', 10, 2, { 'joystick/left/x': 1 }],
  ['invertor, offset', 'control', 'invertor', 'invertor/offset', 5, -5, { 'invertor/gain': 5 }],
  ['invertor, ganancia', 'control', 'invertor', 'invertor/gain', 5, 1, { 'invertor/offset': 5 }],
  ['pvc, spread', 'control', 'pvc', 'pvc/range', 10, 2]
].map(([nombre, m, fuente, mando, de, a, otros = {}, ...entra]) => ({
  nombre, m, mando, de, a, otros, tension: m === 'control',
  pin: celdaDe([m, fuente, 'osciloscopio/X']), entra: entra.map(d => celdaDe(['audio', 'osc/1/sineSaw', d]))
}));

const { page, errores, cerrar } = await abrir({ web: process.argv[2] ?? '../../src' });
const r = await page.evaluate(async (casos) => {
  const espera = (ms) => new Promise(r => setTimeout(r, ms));
  const app = window._synthApp, { engine } = app;
  const mandos = (await import('./assets/js/sala/mandos.js')).mandosDe(app);
  await app.ensureAudio(); await engine.audioCtx.resume(); await engine.ensureWorkletReady();
  const ctx = engine.audioCtx, fs = ctx.sampleRate;
  const codigo = `registerProcessor('graba', class extends AudioWorkletProcessor {
    constructor() { super(); this.b = null; this.port.onmessage = ({ data }) => { this.b = new Float32Array(data); this.i = 0; }; }
    process([e]) { if (this.b) { if (e[0]) this.b.set(e[0].subarray(0, this.b.length - this.i), this.i); this.i += 128; if (this.i >= this.b.length) { this.port.postMessage(this.b); this.b = null; } } return true; } });`;
  await ctx.audioWorklet.addModule(`data:text/javascript,${encodeURIComponent(codigo)}`);
  const oido = new AudioWorkletNode(ctx, 'graba', { channelCount: 1, channelCountMode: 'explicit' });
  app.oscilloscope.inputX.connect(oido); oido.connect(ctx.destination);
  const graba = (s) => new Promise(r => { oido.port.onmessage = ({ data }) => r(data); oido.port.postMessage(Math.round(s * fs)); });
  // Algo que entre por el jack y por el retorno, y que no pare
  const jack = ctx.createOscillator(); jack.frequency.value = 1000; const flojo = ctx.createGain(); flojo.gain.value = 0.05; jack.connect(flojo); jack.start();
  await app.inputAmplifiers.start();
  flojo.connect(app.inputAmplifiers.getInputNode(0)); flojo.connect(app._treatmentReturnModules[0].getInputNode());
  const poner = (k, v) => { const m = mandos.get(k); if (!m) throw new Error(`no hay ${k}`); m.poner(v); };
  poner('osc/1/frequency', 6); poner('osc/1/sawtoothLevel', 1);
  const pin = (m, { r, c }, si) => (m === 'control' ? app.largeMatrixControl : app.largeMatrixAudio).ponerPin(r, c, si ? 'GREY' : null);
  const parte = (b, de, a) => b.subarray(Math.round(de * fs), Math.round(a * fs));
  const media = (b) => b.reduce((m, v) => m + v, 0) / b.length, fuerza = (b) => Math.sqrt(b.reduce((m, v) => m + v * v, 0) / b.length);
  const sale = {};
  for (const { nombre, m, mando, de, a, otros, tension, pin: suyo, entra } of casos) try {
    for (const [k, v] of Object.entries(otros)) poner(k, v);
    const veces = [];
    for (let i = 0; i < 4; i++) {
      poner(mando, de);
      for (const e of entra) pin('audio', e, true);
      pin(m, suyo, true); await espera(250);
      pin(m, suyo, false); for (const e of entra) pin('audio', e, false);
      await espera(250);
      poner(mando, a); await espera(150);
      const toma = graba(0.6); await espera(40);
      for (const e of entra) pin('audio', e, true);
      pin(m, suyo, true);
      const b = await toma, e = b.findIndex(v => Math.abs(v) > 1e-6) / fs;
      const mide = tension ? (x) => 4 * media(x) : (x) => 20 * Math.log10(fuerza(x)), fin = mide(parte(b, 0.45, 0.6));
      veces.push([mide(parte(b, e + 0.003, e + 0.015)) - fin, mide(parte(b, e + 0.015, e + 0.04)) - fin, fin]);
    }
    const mal = (i) => veces.map(v => v[i]).sort((x, y) => Math.abs(y) - Math.abs(x))[0];
    sale[nombre] = { 'de 3 a 15 ms': +mal(0).toFixed(2), 'de 15 a 40 ms': +mal(1).toFixed(2), 'lo que queda': +veces[0][2].toFixed(2), en: tension ? 'V' : 'dB' };
    pin(m, suyo, false); for (const e of entra) pin('audio', e, false);
  } catch (e) { sale[nombre] = { fallo: e.message }; }
  return sale;
}, CASOS);
console.table(r);
if (errores.length) console.log(errores.slice(0, 5));
await cerrar();
