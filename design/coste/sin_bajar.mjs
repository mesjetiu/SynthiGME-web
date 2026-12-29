#!/usr/bin/env node
// Lo que cambia valores sin bajar el volumen: cuánto tarda un salto grande en llegar, y el mayor escalón que suena por el camino.
// Cada caso, como lo hace deshacer (y rehacer, y un paso de un tutorial) y como lo hace una mano; y al final, los reinicios.
//   [SOLO=altura,eco] [NAVEGADOR=firefox] node design/coste/sin_bajar.mjs [web=../../src]
// Llegar: la altura, a 17 cents (1 %) de la final; los niveles, a 0,5 dB. El escalón, como en chasquidos.mjs; «quieto», el que ya tiene la onda antes y después.
import { abrir } from '../tutoriales/servir.mjs';
import { celdaDe } from '../../src/assets/js/tutoriales/filas.js';

const { page, cerrar } = await abrir({ web: process.argv[2] ?? '../../src' });
const F = 'osc/1/frequency', S = 'salida/1', O = 'osc/1/sineSaw', T = 'osc/1/triPulse';
// Qué, por dónde pasa el sonido, de cómo a cómo, y si se mira la altura (A), el nivel (N) o solo el escalón (-)
const CASOS = [
  ['altura, 8 a 6', [[O, S]], { [F]: 8 }, { [F]: 6 }, 'A'], ['altura, 6 a 8', [[O, S]], { [F]: 6 }, { [F]: 8 }, 'A'],
  ['corte del filtro, 9 a 5', [[O, 'lp/1'], ['lp/1', S]], {}, { 'lp/1/frequency': 5 }, 'N'],
  ['joystick, la altura', [[O, S], ['joystick/left/y', F]], { 'joystick/left/rangeY': 5, 'joystick/left/y': 0 }, { 'joystick/left/rangeY': 5, 'joystick/left/y': 0.5 }, 'A'],
  ['nivel del oscilador, 1 a 0,4', [[O, S]], {}, { 'osc/1/sineLevel': 0.4 }, 'N'],
  ['simetría del seno', [[O, S]], { 'osc/1/sineSymmetry': 0.5 }, { 'osc/1/sineSymmetry': 0.1 }, '-'],
  ['ancho del pulso', [[T, S]], { 'osc/1/pulseLevel': 0.6, 'osc/1/pulseWidth': 0.5 }, { 'osc/1/pulseLevel': 0.6, 'osc/1/pulseWidth': 0.2 }, '-'],
  ['nivel de la salida, 10 a 5', [[O, S]], { 'salida/1/level': 10 }, { 'salida/1/level': 5 }, 'N'],
  ['filtro de la salida, 0 a 5', [[O, S]], {}, { 'salida/1/filter': 5 }, 'N'], ['pan de la salida, 0 a 5', [[O, S]], {}, { 'salida/1/pan': 5 }, 'N'],
  ['nivel del filtro, 6 a 4', [[O, 'lp/1'], ['lp/1', S]], {}, { 'lp/1/level': 4 }, 'N'], ['respuesta del filtro, 0 a 4', [[O, 'lp/1'], ['lp/1', S]], { 'lp/1/frequency': 5 }, { 'lp/1/frequency': 5, 'lp/1/response': 4 }, '-'],
  ['anillo, nivel 8 a 5', [[O, 'anillo/1/a'], [O, 'anillo/1/b'], ['anillo/1', S]], { 'anillo/1/level': 8 }, { 'anillo/1/level': 5 }, 'N'],
  ['reverberación, nivel 8 a 5', [[O, 'reverb'], ['reverb', S]], { 'reverb/mix': 0, 'reverb/level': 8 }, { 'reverb/mix': 0, 'reverb/level': 5 }, 'N'],
  ['reverberación, mezcla 0 a 10', [[O, 'reverb'], ['reverb', S]], { 'reverb/mix': 0, 'reverb/level': 6 }, { 'reverb/mix': 10, 'reverb/level': 6 }, '-'],
  ['eco, nivel 8 a 5', [[O, 'eco'], ['eco', S]], { 'eco/mix': 0, 'eco/level': 8 }, { 'eco/mix': 0, 'eco/level': 5 }, 'N'],
  ['eco, mezcla 0 a 10', [[O, 'eco'], ['eco', S]], { 'eco/mix': 0, 'eco/level': 6 }, { 'eco/mix': 10, 'eco/level': 6 }, '-'],
  ['eco, retardo 2 a 6', [[O, 'eco'], ['eco', S]], { 'eco/mix': 10, 'eco/level': 6, 'eco/delay': 2 }, { 'eco/mix': 10, 'eco/level': 6, 'eco/delay': 6 }, '-'],
  ['banco, todo de 7 a 4', [[O, 'octava'], ['octava', S]], ...[7, 4].map(v => Object.fromEntries([1, 2, 3, 4, 5, 6, 7, 8].map(i => [`octava/${i}`, v]))), 'N'],
].map(([que, pines, a, b, mira]) => [que, pines.map(([x, y]) => { const m = x.startsWith('joystick') ? 'control' : 'audio', c = celdaDe([m, x, y]); return [m, c.r, c.c]; }), a, b, mira])
  .filter(([que]) => !process.env.SOLO || process.env.SOLO.split(',').some(q => que.includes(q)));
const filas = await page.evaluate(async ([CASOS, solo]) => {
  const app = window._synthApp, { mandosDe } = await import('./assets/js/sala/mandos.js');
  await app.ensureAudio(); await app.engine.audioCtx.resume(); await app.engine.ensureWorkletReady();
  const mandos = mandosDe(app), ctx = app.engine.audioCtx, fs = ctx.sampleRate, espera = (ms) => new Promise(r => setTimeout(r, ms));
  await ctx.audioWorklet.addModule(URL.createObjectURL(new Blob([`registerProcessor('graba', class extends AudioWorkletProcessor {
    constructor() { super(); this.x = []; this.port.onmessage = () => { this.port.postMessage(this.x); this.x = []; }; }
    process([e]) { this.x.push(...(e[0] ?? new Float32Array(128))); return true; } });`], { type: 'text/javascript' })));
  const graba = new AudioWorkletNode(ctx, 'graba'); app.engine.merger.connect(graba);
  const soltar = () => new Promise(r => { graba.port.onmessage = (e) => r(e.data); graba.port.postMessage(0); });
  const poner = (o) => { for (const [k, v] of Object.entries(o)) mandos.get(k).poner(v); };
  const pin = ([m, r, c], si) => app[m === 'audio' ? 'largeMatrixAudio' : 'largeMatrixControl'].ponerPin(r, c, si ? 'GREY' : null);
  const base = { 'osc/1/frequency': 7, 'osc/1/sineLevel': 1, 'osc/1/sineSymmetry': 0.5, 'osc/1/pulseLevel': 0, 'osc/1/pulseWidth': 0.5, 'joystick/left/y': 0, 'joystick/left/rangeY': 0, 'salida/1/level': 9, 'salida/1/filter': 0, 'salida/1/pan': 0, 'salida/1/power': true, 'lp/1/frequency': 9, 'lp/1/response': 0, 'lp/1/level': 6 };
  let puestos = [];
  const cablear = async (pines) => { puestos.forEach(p => pin(p, false)); puestos = pines; pines.forEach(p => pin(p, true)); await espera(100); };
  const patch = async (o) => { poner({ ...base, ...o }); await espera(100); return structuredClone(app._serializeCurrentState()); };
  /** De dónde a dónde se mueve, según lo que se mira: la altura por vueltas de la onda, el nivel por trozos de 5 ms. */
  const mirar = (x, altura) => {
    const t = [], n = Math.round(0.005 * fs);
    if (altura) for (let i = 1, antes = 0; i < x.length; i++) { if (x[i - 1] < 0 && x[i] >= 0) { const c = i - x[i] / (x[i] - x[i - 1]); if (antes) t.push([antes, c, fs / (c - antes)]); antes = c; } }
    else for (let i = 0; i + n < x.length; i += n) { let s = 0; for (let j = i; j < i + n; j++) s += x[j] * x[j]; t.push([i, i + n, Math.sqrt(s / n)]); }
    const segundo = (de, a) => { let e = 0; for (let i = Math.max(1, de); i < Math.min(a, x.length - 1); i++) e = Math.max(e, Math.abs(x[i + 1] - 2 * x[i] + x[i - 1])); return e; };
    const media = (a) => a.reduce((s, [, , y]) => s + y, 0) / a.length, de = media(t.slice(0, 5)), a = media(t.slice(-10)), lejos = altura ? 0.01 : 0.06;
    const sale = t.find(([, , y]) => Math.abs(y / de - 1) > lejos), llega = t.filter(([, , y]) => Math.abs(y - a) > lejos * Math.max(a, 1e-3)).at(-1);
    return { de, a, ms: sale && llega ? Math.max(0, Math.round((llega[1] - sale[0]) / fs * 1000)) : 0, esc: segundo(0, x.length), quieto: Math.max(segundo(0, Math.round(0.04 * fs)), segundo(x.length - Math.round(0.1 * fs), x.length)) };
  };
  const filas = [];
  const una = async (que, antes, hacer, mira) => {
    const r = [];
    for (let v = 0; v < 6; v++) { await antes(); await espera(600 + 7 * v); await soltar(); await espera(60); await hacer(); await espera(500); r.push(mirar(await soltar(), mira === 'A')); }
    filas.push([que, mira === '-' ? null : r.map(q => q.ms), Math.max(...r.map(q => q.esc)), Math.max(...r.map(q => q.quieto)), r[0].de, r[0].a]);
  };
  for (const [que, pines, a, b, mira] of CASOS) {
    await cablear(pines);
    const pb = await patch(b), pa = await patch(a), antes = () => app._applyPatch(pa);
    await una(`${que}: deshacer`, antes, () => app._applyPatch(pb, { soloDiferencias: true }), mira);
    await una(`${que}: a mano`, antes, () => poner(b), mira);
  }
  if (!solo || solo.includes('reiniciar')) {
    await cablear(CASOS[0]?.[1] ?? []);
    const pr = await patch({ 'osc/1/frequency': 8 }), antes = () => app._applyPatch(pr);
    const reiniciar = (detail) => () => document.dispatchEvent(new CustomEvent('synth:resetContext', { detail }));
    await una('reiniciar el mando de la altura', antes, reiniciar({ level: 'control', panelId: 'panel-3', moduleId: 'panel3-osc-1', knobIndex: 6 }), 'A');
    await una('reiniciar el oscilador 1', antes, reiniciar({ level: 'module', panelId: 'panel-3', moduleId: 'panel3-osc-1' }), 'N');
    await una('reiniciar el panel de salidas', antes, reiniciar({ level: 'panel', panelId: 'panel-output' }), 'N');
  }
  return filas;
}, [CASOS, process.env.SOLO]);
for (const [que, ms, esc, quieto, de, a] of filas) console.log(`${que.padEnd(42)} ${(ms ?? []).map(m => String(m).padStart(4)).join('').padEnd(24)} ms   escalón ${(100 * esc).toFixed(1).padStart(5)} %, quieto ${(100 * quieto).toFixed(1).padStart(4)}   de ${de.toPrecision(3)} a ${a.toPrecision(3)}`);
await cerrar();
process.exit(0);
