#!/usr/bin/env node
// Un aviso por el puerto y un valor de AudioParam puestos en la misma tarea: ¿llegan a la vez al worklet? Y si no, ¿cuánto va uno por delante?
//   [NAVEGADOR=firefox|webkit] node design/coste/orden_de_llegada.mjs
import { abrir } from '../tutoriales/servir.mjs';

const { page, cerrar } = await abrir();
const r = await page.evaluate(async () => {
  const ctx = new AudioContext(); await ctx.resume();
  await ctx.audioWorklet.addModule(`data:text/javascript,${encodeURIComponent(`registerProcessor('orden', class extends AudioWorkletProcessor {
    static get parameterDescriptors() { return [{ name: 'v', defaultValue: 0 }]; }
    constructor() { super(); this.aviso = {}; this.n = 0; this.port.onmessage = ({ data }) => { this.aviso[data] = currentFrame; }; }
    process(e, s, { v }) { const x = v[v.length - 1]; if (x !== this.n) { this.n = x; this.port.postMessage([x, this.aviso[x] ?? null, currentFrame]); } return true; } });`)}`);
  const n = new AudioWorkletNode(ctx, 'orden'); n.connect(ctx.destination);
  const adelanta = [];
  n.port.onmessage = ({ data: [, aviso, valor] }) => adelanta.push(aviso === null ? 'después' : +((valor - aviso) / ctx.sampleRate * 1000).toFixed(1));
  await new Promise(r => setTimeout(r, 500));
  for (let i = 1; i <= 40; i++) {
    n.port.postMessage(i);
    const p = n.parameters.get('v'); p.cancelScheduledValues(ctx.currentTime); p.setValueAtTime(i, ctx.currentTime);
    await new Promise(r => setTimeout(r, 60 + Math.random() * 40));
  }
  await new Promise(r => setTimeout(r, 200));
  return adelanta;
});
console.log('ms que el aviso va por delante del valor («después»: llegó primero el valor):', r.join(' '));
await cerrar();
