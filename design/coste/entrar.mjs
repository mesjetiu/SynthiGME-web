#!/usr/bin/env node
// Lo que cuesta entrar en un worklet, sin el Synthi: N iguales, cada vez de una clase, y lo que gasta el hilo del sonido por cada uno.
//   node design/coste/entrar.mjs [cuántos=10] [latencia=interactive]      SOLO=<patrón>
import { spawn } from 'node:child_process';
import { abrir } from '../tutoriales/servir.mjs';
import { hilos } from './aplicacion.mjs';

const [cuantos = '10', latencia = 'interactive'] = process.argv.slice(2), N = +cuantos;
const espera = (ms) => new Promise(r => setTimeout(r, ms));
const marcha = spawn(process.execPath, ['-e', 'for(;;);'], { stdio: 'ignore' });
process.on('exit', () => marcha.kill());
const CLASES = {
  'nada': { n: 0 },
  'vacío, sin entradas': { cuerpo: '', o: { numberOfInputs: 0 } },
  'vacío, 1 entrada con señal': { cuerpo: '', o: {}, entra: 1 },
  'vacío, 8 entradas con señal': { cuerpo: '', o: { numberOfInputs: 8 }, entra: 8 },
  'vacío, 8 entradas a ceros': { cuerpo: '', o: { numberOfInputs: 8 }, entra: 8, ceros: true },
  'vacío, 8 entradas sin cable': { cuerpo: '', o: { numberOfInputs: 8 } },
  'vacío, 1 salida de 14 canales': { cuerpo: '', o: { numberOfInputs: 0, outputChannelCount: [14] } },
  'vacío, 8 salidas': { cuerpo: '', o: { numberOfInputs: 0, numberOfOutputs: 8 } },
  'vacío, 8 parámetros quietos (a)': { cuerpo: '', o: { numberOfInputs: 0 }, p: 8, r: 'a-rate' },
  'vacío, 8 parámetros quietos (k)': { cuerpo: '', o: { numberOfInputs: 0 }, p: 8, r: 'k-rate' },
  'vacío, 1 parámetro con señal': { cuerpo: '', o: { numberOfInputs: 0 }, p: 1, r: 'a-rate', modula: true },
  '30 senos, escritos por muestra': { cuerpo: 'const s = o[0][0]; for (let i = 0; i < s.length; i++) { let x = this.f; for (let k = 0; k < 30; k++) x = x * 0.999 + 0.0001 * (x - x * x * x / 6); s[i] = x; this.f = x + 0.001; if (this.f > 1) this.f = -1; }', o: { numberOfInputs: 0 } },
  'ganancia': { nativo: true },
  'un ruido del Synthi': { fichero: 'noiseGenerator.worklet.js', nombre: 'noise-generator', o: { numberOfInputs: 0, processorOptions: { circuito: { colour: { resistencia: 1000, condensador: 1e-7, mando: 1e5 }, salida: { tope: 12, ganancia: 3 }, acoplos: { c3: 0.01, c7: 0.01 }, agc: { carga: 0.01, descarga: 0.5, arranque: 1, nivel: 1 } } } } }
};
for (const [nombre, c] of Object.entries(CLASES).filter(([k]) => k === 'nada' || new RegExp(process.env.SOLO ?? '.').test(k))) {
  const { page, cerrar } = await abrir();
  await page.goto(new URL('assets/js/app.js', page.url()).href);
  await page.evaluate(async ({ c, N, latencia }) => {
    const ctx = window.ctx = new AudioContext({ latencyHint: Number(latencia) || latencia, sampleRate: 48000 });
    const params = JSON.stringify(Array.from({ length: c.p ?? 0 }, (_, i) => ({ name: 'p' + i, defaultValue: 0.5, automationRate: c.r })));
    const code = `registerProcessor("base", class extends AudioWorkletProcessor { process() { return true; } });
      registerProcessor("x", class extends AudioWorkletProcessor { static get parameterDescriptors() { return ${params}; } constructor() { super(); this.f = 0.1; } process(i, o, p) { ${c.cuerpo ?? ''}; return true; } })`;
    await ctx.audioWorklet.addModule(`data:text/javascript,${encodeURIComponent(code)}`);
    if (c.fichero) await ctx.audioWorklet.addModule('/assets/js/worklets/' + c.fichero);
    new AudioWorkletNode(ctx, 'base').connect(ctx.destination);
    const fuente = new ConstantSourceNode(ctx, { offset: c.ceros ? 0 : 0.5 }); fuente.start();
    const callada = new GainNode(ctx, { gain: 0.001 }); callada.connect(ctx.destination);
    for (let n = 0; n < (c.n ?? N); n++) {
      const x = c.nativo ? new GainNode(ctx, { gain: 1 }) : new AudioWorkletNode(ctx, c.nombre ?? 'x', c.o);
      if (c.nativo) fuente.connect(x);
      for (let i = 0; i < (c.entra ?? 0); i++) fuente.connect(x, 0, i);
      if (c.modula) fuente.connect(x.parameters.get('p0'));
      x.connect(callada);
    }
    await ctx.resume();
  }, { c, N, latencia });
  await espera(3000);
  const suma = () => { const m = new Map(); for (const [k, h] of hilos()) if (/Realtime Audio|AudioWorklet/.test(h.nombre)) m.set(k, h.ns); return m; };
  const a = suma(), t = process.hrtime.bigint(); await espera(5000);
  const b = suma(), pasa = Number(process.hrtime.bigint() - t);
  const pct = Math.max(...[...b].map(([k, ns]) => 100 * (ns - (a.get(k) ?? 0)) / pasa));
  CLASES.nada.pct ??= pct;
  const cada = (pct - CLASES.nada.pct) / N;
  console.log(`${nombre.padEnd(34)} ${pct.toFixed(2)} %   cada uno ${cada.toFixed(3)} % · ${(cada * 1e4 / 375).toFixed(1)} µs por bloque`);
  await cerrar();
}
process.exit(0);
