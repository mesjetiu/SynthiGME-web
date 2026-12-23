/**
 * La forma del seno, comprobada por otro camino: el circuito del plano D100-02 C1
 * resuelto pieza a pieza (sin usar nada del código de la aplicación) contra lo
 * que da el worklet. Escribe una tabla, y con una carpeta de destino, además, los
 * datos para dibujarlos y un audio que recorre el mando de lado a lado.
 *
 *   node design/osciladores/seno.mjs [carpeta] [worklet-de-antes.mjs]
 */
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const SR = 48000;
const [carpeta, antes] = process.argv.slice(2);
const aqui = new URL('../../src/assets/js/worklets/synthOscillator.worklet.js', import.meta.url).href;

// ── El circuito ────────────────────────────────────────────────────────────
const VT = 0.02585;
const F = 250;
const FINO = 32;   // muestras de más, para que el triángulo tenga su pico de verdad

/** Una vuelta de la onda en voltios, a SR·FINO, ya asentada. `r42` y `rv4`, en ohmios. */
function circuito(dial, { r42 = 24e3, rv4 = 100e3 } = {}) {
  const n = Math.round(SR * FINO / F);
  const vMando = -12 + 24 * dial / 10;
  const rMando = 10e3 * (dial / 10) * (1 - dial / 10);              // lo que se ve desde el cursor
  const menos = vMando * 2200 / (2200 + 100e3 + rMando);            // pata 2 de IC 11: R50 y R48
  const iabc = (12 - (-12 + 0.7)) / 270e3;                          // pata 5: R49
  const a = 1 - Math.exp(-2 * Math.PI / (2 * Math.PI * 47e3 * 220e-12) / (SR * FINO)); // R51 y C12
  const y = new Float64Array(n);
  let v = null;
  for (let vuelta = 0; vuelta < 6; vuelta++) {
    for (let i = 0; i < n; i++) {
      const p = i / n;
      const chip = 4 * (p < 0.5 ? 2 * p : 2 - 2 * p);               // CEM 3340: de 0 a Vcc/3
      const ic4 = chip * (1 + 10e3 / 10e3 + 10e3 / r42) - 12 * 10e3 / r42;
      const mas = ic4 * 2200 / (2200 + 47e3 + rv4);                 // pata 3: VR4, R46 y R47
      const ic12 = -47e3 * iabc * Math.tanh((mas - menos) / (2 * VT));
      v = v === null ? ic12 : v + a * (ic12 - v);
      y[i] = -v;                                                    // IC 6 le da otra vuelta
    }
  }
  return y;
}

// ── El worklet ─────────────────────────────────────────────────────────────
globalThis.sampleRate = SR;
globalThis.AudioWorkletProcessor = class { constructor() { this.port = { postMessage() {} }; } };
async function cargar(url) {
  let clase;
  globalThis.registerProcessor = (nombre, c) => { if (nombre === 'synth-oscillator') clase = c; };
  await import(url);
  return clase;
}
/** `symmetry`, un número o una función de la muestra. En voltios. */
function sonar(Clase, symmetry, muestras) {
  const osc = new Clase({ processorOptions: { mode: 'multi' } });
  const fijo = { frequency: F, minFrequency: 0.8, maxFrequency: 71000, detune: 0, pulseWidth: 0.5, gain: 1,
    sineLevel: 1, sawLevel: 0, triLevel: 0, pulseLevel: 0 };
  const y = new Float32Array(muestras);
  for (let t = 0; t < muestras; t += 128) {
    const p = Object.fromEntries(Object.entries(fijo).map(([k, v]) => [k, new Float32Array([v])]));
    p.symmetry = new Float32Array([typeof symmetry === 'function' ? symmetry(t) : symmetry]);
    const s = [[new Float32Array(128)], [new Float32Array(128)]];
    osc.process([[]], s, p);
    for (let i = 0; i < 128 && t + i < muestras; i++) y[t + i] = s[0][0][i] * 4;
  }
  return y;
}
const vuelta = (Clase, dial) => sonar(Clase, dial / 10, SR).slice(-SR / F);

// ── Medidas ────────────────────────────────────────────────────────────────
function armonicos(x, cuantos = 8) {
  return Array.from({ length: cuantos }, (_, h) => {
    let re = 0, im = 0;
    x.forEach((v, i) => { const f = 2 * Math.PI * (h + 1) * i / x.length; re += v * Math.cos(f); im += v * Math.sin(f); });
    return 2 * Math.hypot(re, im) / x.length;
  });
}
const vpp = x => Math.max(...x) - Math.min(...x);
const media = x => x.reduce((s, v) => s + v, 0) / x.length;
const thd = a => 100 * Math.hypot(...a.slice(1)) / a[0];
const db = a => a.slice(1, 4).map(v => (20 * Math.log10(v / a[0])).toFixed(0)).join(' ');

const Ahora = await cargar(aqui);
const Antes = antes ? await cargar(pathToFileURL(resolve(antes)).href) : null;

console.log('mando | circuito Vpp, continua, THD %, arm. 2-4 dB | aplicación, lo mismo | mayor diferencia (V)');
const datos = [];
for (const dial of [0, 1, 2, 2.5, 3, 3.5, 4, 4.5, 5, 5.5, 6, 6.5, 7, 7.5, 8, 9, 10]) {
  const c = circuito(dial), w = vuelta(Ahora, dial);
  // La fase del worklet, buscada: la de menor diferencia
  const c48 = Array.from(w, (_, i) => c[i * FINO]);
  let mejor = Infinity;
  for (let d = 0; d < w.length; d++) mejor = Math.min(mejor, Math.max(...w.map((v, i) => Math.abs(v - c48[(i + d) % w.length]))));
  const f = x => `${vpp(x).toFixed(3)} ${media(x).toFixed(2)} ${thd(armonicos(x)).toFixed(1)} [${db(armonicos(x))}]`;
  console.log(`${dial} | ${f(c)} | ${f(w)} | ${mejor.toFixed(3)}`);
  datos.push({ dial, circuito: c48, ahora: [...w], antes: Antes ? [...vuelta(Antes, dial)] : null });
}
console.log('\nLo más puro que se puede ajustar (VR4 a cada valor, mando a 5): THD %');
for (const rv4 of [0, 25e3, 50e3, 75e3, 100e3]) console.log(`  VR4 ${rv4 / 1e3}K: ${thd(armonicos(circuito(5, { rv4 }))).toFixed(2)}`);
console.log('Y según lo que sea R42, borrosa en el plano:');
for (const r42 of [22e3, 24e3, 25e3, 27e3]) {
  let mejor = [Infinity];
  for (let d = 4.5; d <= 5.5; d += 0.01) { const t = thd(armonicos(circuito(d, { r42 }))); if (t < mejor[0]) mejor = [t, d]; }
  console.log(`  R42 ${r42 / 1e3}K: el seno más limpio, con el mando a ${mejor[1].toFixed(2)}, ${mejor[0].toFixed(2)} %`);
}

if (carpeta) {
  writeFileSync(`${carpeta}/ondas.json`, JSON.stringify(datos));
  const wav = (x, nombre) => {
    const b = Buffer.alloc(44 + x.length * 2);
    b.write('RIFF', 0); b.writeUInt32LE(36 + x.length * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16);
    b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(SR, 24); b.writeUInt32LE(SR * 2, 28);
    b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(x.length * 2, 40);
    let dcIn = 0, dcOut = 0;   // sin continua, como llega a un altavoz
    x.forEach((v, i) => { dcOut = v - dcIn + 0.9995 * dcOut; dcIn = v; b.writeInt16LE(Math.max(-32767, Math.min(32767, dcOut / 10 * 32767)), 44 + i * 2); });
    writeFileSync(`${carpeta}/${nombre}.wav`, b);
  };
  const barrido = t => Math.min(1, Math.max(0, (t / SR - 1) / 14));
  wav(sonar(Ahora, barrido, SR * 16), 'recorrido-ahora');
  if (Antes) wav(sonar(Antes, barrido, SR * 16), 'recorrido-antes');
}
