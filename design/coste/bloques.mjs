#!/usr/bin/env node
// ¿Suena igual con bloques de otro tamaño? Abre la aplicación, monta un caso y graba lo que saldría por los altavoces, con 128, 256 o 512.
//   node design/coste/bloques.mjs <carpeta> <caso> <bloque> [segundos=15] [vez=a]     deja <caso>-<bloque>-<vez>.wav (32 bits)
// Los números los saca bloques.py. Los casos de abajo son lazos de la matriz; cualquier otro nombre es un sonido de ejemplo (`ritmo`), y `bombo` es `ritmo` solo con su canal 1.
import { writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { abrir } from '../tutoriales/servir.mjs';
import { montar } from './aplicacion.mjs';

const canal = (nivel = 6) => ({ 'salida/1/power': true, 'salida/1/level': nivel });
const hz = (f) => 6 + Math.log2(f / 250) / 1.6;      // el dial de un oscilador, en HI
const ruido = { 'ruido/1/colour': 5, 'ruido/1/level': 5 };
const seno = (n, f, nivel = 0.7) => ({ [`osc/${n}/frequency`]: hz(f), [`osc/${n}/sineLevel`]: nivel });
const CASOS = {
  // Un filtro que se oye a sí mismo: abierto (manda el bloque) y a media altura (manda más el filtro)
  'filtro-abierto': { mandos: { ...ruido, 'lp/1/frequency': 9, 'lp/1/response': 0, 'lp/1/level': 7, ...canal() }, pines: [['audio', 'ruido/1', 'lp/1'], ['audio', 'lp/1', 'lp/1'], ['audio', 'lp/1', 'salida/1']] },
  'filtro-flojo': { mandos: { ...ruido, 'lp/1/frequency': 9, 'lp/1/response': 0, 'lp/1/level': 4, ...canal() }, pines: [['audio', 'ruido/1', 'lp/1'], ['audio', 'lp/1', 'lp/1'], ['audio', 'lp/1', 'salida/1']] },
  'filtro-medio': { mandos: { ...ruido, 'lp/1/frequency': 5, 'lp/1/response': 4, 'lp/1/level': 7, ...canal() }, pines: [['audio', 'ruido/1', 'lp/1'], ['audio', 'lp/1', 'lp/1'], ['audio', 'lp/1', 'salida/1']] },
  // El corte del filtro, movido por lo que sale de él
  'filtro-corte': { mandos: { 'osc/1/frequency': hz(110), 'osc/1/sawtoothLevel': 0.7, 'lp/1/frequency': 5, 'lp/1/response': 5, 'lp/1/level': 8, ...canal(), 'salida/2/level': 8 }, pines: [['audio', 'osc/1/sineSaw', 'lp/1'], ['audio', 'lp/1', 'salida/1'], ['audio', 'lp/1', 'salida/2'], ['control', 'salida/2', 'lp/1/frequency']] },
  // Un oscilador que se modula a sí mismo, grave y agudo (del panel 5 al 6 se pasa por un canal de salida); y dos que se modulan el uno al otro
  'osc-grave': { mandos: { ...seno(1, 110), ...canal(), 'salida/2/level': 8 }, pines: [['audio', 'osc/1/sineSaw', 'salida/2'], ['control', 'salida/2', 'osc/1/frequency'], ['audio', 'osc/1/sineSaw', 'salida/1']] },
  'osc-agudo': { mandos: { ...seno(1, 880), ...canal(), 'salida/2/level': 8 }, pines: [['audio', 'osc/1/sineSaw', 'salida/2'], ['control', 'salida/2', 'osc/1/frequency'], ['audio', 'osc/1/sineSaw', 'salida/1']] },
  'osc-cruzados': { mandos: { ...seno(1, 220), ...seno(2, 330), ...canal(), 'salida/2/level': 8, 'salida/3/level': 8 }, pines: [['audio', 'osc/1/sineSaw', 'salida/2'], ['control', 'salida/2', 'osc/2/frequency'], ['audio', 'osc/2/sineSaw', 'salida/3'], ['control', 'salida/3', 'osc/1/frequency'], ['audio', 'osc/1/sineSaw', 'salida/1']] },
  // El eco y la reverberación que vuelven por la matriz
  'eco-vuelve': { mandos: { ...ruido, 'eco/delay': 3, 'eco/mix': 10, 'eco/feedback': 0, 'eco/level': 6, ...canal() }, pines: [['audio', 'ruido/1', 'eco'], ['audio', 'eco', 'eco'], ['audio', 'eco', 'salida/1']] },
  'eco-mitad': { mandos: { ...ruido, 'eco/delay': 3, 'eco/mix': 5, 'eco/feedback': 0, 'eco/level': 6, ...canal() }, pines: [['audio', 'ruido/1', 'eco'], ['audio', 'eco', 'eco'], ['audio', 'eco', 'salida/1']] },
  'reverb-mitad': { mandos: { ...ruido, 'reverb/mix': 5, 'reverb/level': 6, ...canal() }, pines: [['audio', 'ruido/1', 'reverb'], ['audio', 'reverb', 'reverb'], ['audio', 'reverb', 'salida/1']] },
  bombo: { sonido: 'ritmo', despues: { 'salida/2/power': false, 'salida/3/power': false } }
};
const [carpeta, caso, bloque = '128', segundos = '15', vez = 'a'] = process.argv.slice(2);
const c = CASOS[caso] ?? { sonido: caso };

const ANTES = `(${(bloque) => {
  const Real = AudioContext, conecta = AudioNode.prototype.connect, suelta = AudioNode.prototype.disconnect, salen = window.__salen = [];
  if (bloque !== 128) window.AudioContext = class extends Real { constructor(o = {}) { super({ ...o, renderSizeHint: bloque }); } };
  AudioNode.prototype.connect = function (a, ...r) { if (a instanceof AudioDestinationNode) salen.push([this, r[0] ?? 0]); return conecta.call(this, a, ...r); };
  AudioNode.prototype.disconnect = function (...a) { if (!a.length || typeof a[0] === 'number' || a[0] instanceof AudioDestinationNode) for (let i = salen.length; i--;) if (salen[i][0] === this) salen.splice(i, 1); return suelta.apply(this, a); };
}})(${+bloque})`;
const { page, cerrar, errores } = await abrir({ antes: ANTES, args: ['--enable-blink-features=WebAudioConfigurableRenderQuantum'] });
await montar(page, c);
if (c.despues) await page.evaluate(async (m) => { const app = window._synthApp, { mandosDe } = await import('./assets/js/sala/mandos.js'), l = mandosDe(app); for (const [k, v] of Object.entries(m)) l.get(k).poner(v); }, c.despues);
await new Promise(r => setTimeout(r, 4000));
const { datos, fs, real, faltan, salen } = await page.evaluate(async (segundos) => {
  const ctx = window._synthApp.engine.audioCtx;
  const graba = `registerProcessor('__graba', class extends AudioWorkletProcessor { constructor() { super(); this.f = null; } process([e]) { const n = currentFrame, l = e[0]?.length ?? globalThis.renderQuantumSize ?? 128;
    const o = new Float32Array(2 * l); if (e[0]) { const d = e[1] ?? e[0]; for (let i = 0; i < l; i++) { o[2 * i] = e[0][i]; o[2 * i + 1] = d[i]; } }
    this.port.postMessage([n, o], [o.buffer]); return true; } })`;
  await ctx.audioWorklet.addModule(`data:text/javascript,${encodeURIComponent(graba)}`);
  const n = new AudioWorkletNode(ctx, '__graba', { numberOfOutputs: 0 }), total = Math.round(segundos * ctx.sampleRate), suelo = new Float32Array(2 * total);
  let primero = null, van = 0;
  await new Promise(fin => {
    n.port.onmessage = ({ data: [f, o] }) => { primero ??= f; const en = 2 * (f - primero); if (en + o.length > suelo.length) return fin(); suelo.set(o, en); van += o.length / 2; };
    for (const [de, s] of window.__salen) if (de.context === ctx) de.connect(n, s);
  });
  let t = ''; const b = new Uint8Array(suelo.buffer); for (let i = 0; i < b.length; i += 32768) t += String.fromCharCode(...b.subarray(i, i + 32768));
  return { datos: btoa(t), fs: ctx.sampleRate, real: ctx.renderQuantumSize ?? 128, faltan: total - van, salen: window.__salen.filter(([d]) => d.context === ctx).length };
}, +segundos);
await cerrar();
if (real !== +bloque) { console.error(`pedidos ${bloque} y el navegador da ${real}`); process.exit(1); }
const cuerpo = Buffer.from(datos, 'base64'), cab = Buffer.alloc(44);
cab.write('RIFF'); cab.writeUInt32LE(36 + cuerpo.length, 4); cab.write('WAVEfmt ', 8); cab.writeUInt32LE(16, 16); cab.writeUInt16LE(3, 20); cab.writeUInt16LE(2, 22); cab.writeUInt32LE(fs, 24); cab.writeUInt32LE(fs * 8, 28); cab.writeUInt16LE(8, 32); cab.writeUInt16LE(32, 34); cab.write('data', 36); cab.writeUInt32LE(cuerpo.length, 40);
await mkdir(carpeta, { recursive: true });
await writeFile(path.join(carpeta, `${caso}-${bloque}-${vez}.wav`), Buffer.concat([cab, cuerpo]));
console.log(`${caso} ${bloque} ${vez}: ${segundos} s a ${fs} Hz, de ${salen} nodos${faltan >= +bloque ? `, faltan ${faltan} muestras` : ''}${errores.length ? ` · errores: ${[...new Set(errores)].join(' | ').slice(0, 300)}` : ''}`);
process.exit(0);
