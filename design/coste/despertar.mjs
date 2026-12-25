#!/usr/bin/env node
// Lo que duerme sale del grafo (utils/latido.js): ¿se nota al volver, o al irse?
//   [NAVEGADOR=firefox|webkit] node design/coste/despertar.mjs [web=../../src]
// Un seno por el canal 1. Se le pone el pin, se le quita, se baja el fader con el canal dormido y se le vuelve a poner.
import { abrir } from '../tutoriales/servir.mjs';
import { celdaDe } from '../../src/assets/js/tutoriales/filas.js';

const { page, errores, cerrar } = await abrir({ web: process.argv[2] ?? '../../src' });
const celda = celdaDe(['audio', 'osc/1/sineSaw', 'salida/1']);
const r = await page.evaluate(async (celda) => {
  const espera = (ms) => new Promise(r => setTimeout(r, ms));
  const app = window._synthApp, { engine } = app;
  const mandos = (window.__mandosDe ?? (await import('./assets/js/sala/mandos.js')).mandosDe)(app);
  await app.ensureAudio(); await engine.audioCtx.resume(); await engine.ensureWorkletReady();
  const ctx = engine.audioCtx, fs = ctx.sampleRate;
  const codigo = `registerProcessor('graba', class extends AudioWorkletProcessor {
    constructor() { super(); this.b = null; this.n = 0; this.port.onmessage = ({ data }) => { if (data) { this.b = new Float32Array(data); this.i = 0; } else this.port.postMessage(this.n); }; }
    process([e]) { this.n++; if (this.b) { if (e[0]) this.b.set(e[0].subarray(0, this.b.length - this.i), this.i); this.i += 128; if (this.i >= this.b.length) { this.port.postMessage(this.b); this.b = null; } } return true; } });`;
  await ctx.audioWorklet.addModule(`data:text/javascript,${encodeURIComponent(codigo)}`);
  const oido = new AudioWorkletNode(ctx, 'graba');
  engine.merger.connect(oido);
  const pide = (n, m) => new Promise(r => { n.port.onmessage = ({ data }) => r(data); n.port.postMessage(m); });
  const graba = (s) => pide(oido, Math.round(s * fs));
  const pin = (si) => app.largeMatrixAudio.ponerPin(celda.r, celda.c, si ? 'GREY' : null);
  const pico = (b, de, a) => { let m = 0; for (let i = Math.round(de * fs); i < Math.min(b.length, a * fs); i++) m = Math.max(m, Math.abs(b[i])); return m; };
  const salto = (b, de, a) => { let m = 0; for (let i = Math.max(1, Math.round(de * fs)); i < Math.min(b.length, a * fs); i++) m = Math.max(m, Math.abs(b[i] - b[i - 1])); return m; };
  const entra = (b) => { const e = b.findIndex(v => Math.abs(v) > 1e-5) / fs, fin = pico(b, 1.5, 2); return { 'nivel al final': fin, 'primeros 10 ms': pico(b, e, e + 0.01) / fin, 'de 10 a 50 ms': pico(b, e + 0.01, e + 0.05) / fin }; };
  const sale = {};

  mandos.get('salida/1/power').poner(true); mandos.get('osc/1/frequency').poner(5); mandos.get('osc/1/sineLevel').poner(1); mandos.get('salida/1/level').poner(8); mandos.get('salida/1/pan').poner(-0.5);
  await espera(2500);
  let g = graba(2); await espera(100); await pin(true); sale['al enchufar'] = entra(await g);
  g = graba(3); await espera(100); await pin(false); let b = await g;
  let fin = b.length - 1; while (fin > 0 && Math.abs(b[fin]) > 1e-3) fin--;
  sale['al quitarlo, escalón a partir de 0,5 s'] = salto(b, 0.6, 3);
  await espera(1500);
  sale['lo que queda a los 4,5 s'] = pico(await graba(0.3), 0, 0.3);
  mandos.get('salida/1/level').poner(4);
  await espera(500);
  g = graba(2); await espera(100); await pin(true); sale['otra vez, bajado el fader mientras dormía'] = entra(await g);

  // Con el seno sonando, los otros canales salen del grafo y vuelven: a este no se le ha de notar
  await espera(1500);
  const otros = [1, 2, 3, 4, 7].map(i => engine.outputBuses[i].latido).filter(Boolean);
  g = graba(3);
  for (let i = 0; i < 30; i++) { for (const l of otros) { if (i % 2) l._seguir(); else l._parar(); } await espera(61 + i); }
  b = await g;
  let peor = 0; for (let i = 1; i < b.length - 1; i++) peor = Math.max(peor, Math.abs(b[i + 1] - 2 * b[i] + b[i - 1]));
  sale['lo que salta al entrar y salir otros canales'] = peor;
  pin(false);

  // La envolvente en Free Run enciende su piloto sin un pin; y luego se para y no se enciende más
  const env = app._envelopeShaperModules[0]; let veces = 0; const antes = env.onActiveChange;
  env.onActiveChange = (v) => { veces++; antes?.(v); };
  env.setAttack(3); env.setDecay(3); env.setRelease(3); env.setMode(1); await espera(2000); sale['cambios del piloto en Free Run, 2 s'] = veces;
  env.setMode(2); await espera(1500); veces = 0; await espera(1000); sale['y en Gated, quieta'] = veces;
  env.setGate(true); await espera(300); env.setGate(false); await espera(1500); sale['con el pulsador'] = veces;

  // ¿Entra el navegador en un worklet con un solo cable, a un nodo que no sigue?
  const suelto = new AudioWorkletNode(ctx, 'graba'), ciego = ctx.createGain();
  suelto.connect(ciego); await espera(200);
  const n0 = await pide(suelto, 0); await espera(1000);
  sale['bloques por segundo, uno apartado'] = await pide(suelto, 0) - n0;
  ciego.connect(ctx.destination); const n1 = await pide(suelto, 0); await espera(1000);
  sale['y devuelto'] = await pide(suelto, 0) - n1;
  return sale;
}, celda);
for (const [k, v] of Object.entries(r)) console.log(k.padEnd(48), typeof v === 'number' ? +v.toFixed(5) : Object.entries(v).map(([a, b]) => `${a} ${b.toFixed(3)}`).join(' · '));
if (process.env.ERRORES) console.log([...new Set(errores)].join('\n').slice(0, 600));
await cerrar();
process.exit(0);
