#!/usr/bin/env node
// El worklet de los osciladores, el de otra versión contra el de ahora, en Node: si quieto suena igual, muestra a muestra, y lo que cuesta.
//   node design/coste/oscilador_antes_y_ahora.mjs <raíz de la otra versión>
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
globalThis.sampleRate = 48000; globalThis.AudioWorkletProcessor = class { constructor() { this.port = { postMessage() {} }; } };
const N = 128, clases = [];
globalThis.registerProcessor = (n, c) => clases.push(c);
for (const raiz of [process.argv[2], new URL('../..', import.meta.url).pathname]) await import(pathToFileURL(resolve(raiz, 'src/assets/js/worklets/synthOscillator.worklet.js')));
const monta = (C) => { const o = new C({ processorOptions: { mode: 'multi' } }), sale = [[new Float32Array(N)], [new Float32Array(N)]]; o.sale = sale; o.toca = (p, e = [[]]) => o.process(e, sale, p); return o; };
const P = (o) => ({ frequency: 250, minFrequency: 1, maxFrequency: 20000, detune: 0, pulseWidth: 0.4, symmetry: 0.6, gain: 1, sineLevel: 0.8, sawLevel: 0.3, triLevel: 0.5, pulseLevel: 0.2, ...o });
const F = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, v.length ? v : Float32Array.of(v)]));
let distintas = 0, total = 0;
for (const frequency of [1.7, 250, 3333.3]) for (const voltaje of [false, true]) {
  const [a, b] = clases.map(monta);
  for (let k = 0; k < 2000; k++) {
    const onda = (g) => Float32Array.from({ length: N }, (_, i) => g * Math.sin((k * N + i) / 50)), p = F(P({ frequency, ...(voltaje ? { detune: onda(700), pulseWidth: onda(0.3).map(v => v + 0.5) } : {}) })), e = [[onda(voltaje ? 1 : 0)]];
    a.toca(p, e); b.toca(p, e);
    for (const s of [0, 1]) for (let i = 0; i < N; i++) { total++; if (a.sale[s][0][i] !== b.sale[s][0][i]) distintas++; }
  }
}
console.log(`quieto: ${distintas} muestras distintas de ${total}`);
const casos = { quieto: () => ({}), 'la altura moviéndose': (k) => ({ frequency: 250 + (k >> 3) % 100 }), 'todo moviéndose': (k) => { const x = ((k >> 3) % 100) / 100; return { frequency: 250 + 100 * x, symmetry: x, sineLevel: x, sawLevel: x, triLevel: x, pulseLevel: x }; } };
for (const [nombre, f] of Object.entries(casos)) {
  const ps = Array.from({ length: 800 }, (_, k) => F(P(f(k)))), [a, b] = clases.map(monta), razones = [];
  const mide = (o) => { const t = process.hrtime.bigint(); for (let v = 0; v < 3; v++) for (const p of ps) o.toca(p); return Number(process.hrtime.bigint() - t); };
  for (let i = 0; i < 80; i++) { const [x, y] = i % 2 ? [mide(a), mide(b)] : [mide(b), mide(a)].reverse(); if (i > 10) razones.push(y / x); }
  console.log(`${nombre}: ${razones.sort((p, q) => p - q)[razones.length >> 1].toFixed(3)} de lo de antes`);
}
