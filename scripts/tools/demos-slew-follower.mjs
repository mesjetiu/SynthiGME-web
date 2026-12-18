#!/usr/bin/env node
/**
 * Demos sonoras de los slew limiters y los envelope followers.
 *
 * Carga los worklets de verdad en un entorno mínimo (como los tests) y los
 * hace pasar muestra a muestra. Como los dos dan voltaje de control, en las
 * demos ese voltaje mueve un oscilador a 1 V/octava o la ganancia de un VCA,
 * igual que en un patch.
 *
 * Uso: node scripts/tools/demos-slew-follower.mjs <carpeta de salida>
 * Escribe un .wav por demo y un index.html (los .m4a se sacan con ffmpeg).
 */

import fs from 'node:fs';
import path from 'node:path';

const SR = 48000;
const BLOCK = 128;
const outDir = process.argv[2];
if (!outDir) {
  console.error('Uso: node scripts/tools/demos-slew-follower.mjs <carpeta de salida>');
  process.exit(1);
}
fs.mkdirSync(outDir, { recursive: true });

// ── Entorno de AudioWorklet mínimo ─────────────────────────────────────────
globalThis.sampleRate = SR;
globalThis.AudioWorkletProcessor = class { constructor() { this.port = { postMessage() {}, onmessage: null }; } };
const registered = {};
globalThis.registerProcessor = (name, cls) => { registered[name] = cls; };
await import('../../src/assets/js/worklets/slewLimiter.worklet.js');
await import('../../src/assets/js/worklets/envelopeFollower.worklet.js');

/** Pasa una señal (voltios) por un procesador; cv opcional (voltios). */
function runWorklet(name, initial, input, cv = null) {
  const opts = name === 'slew-limiter' ? { initialRate: initial } : { initialLevel: initial };
  const p = new registered[name]({ processorOptions: opts });
  const n = input.length;
  const out = new Float32Array(n);
  for (let s = 0; s < n; s += BLOCK) {
    const len = Math.min(BLOCK, n - s);
    const inp = new Float32Array(BLOCK);
    const c = new Float32Array(BLOCK);
    for (let j = 0; j < len; j++) {
      inp[j] = input[s + j] / 4;
      c[j] = cv ? cv[s + j] / 4 : 0;
    }
    const o = [[new Float32Array(BLOCK)]];
    p.process([[inp]], o, { slewCV: c });
    for (let j = 0; j < len; j++) out[s + j] = o[0][0][j] * 4;
  }
  return out;
}

// ── Utilidades de síntesis ─────────────────────────────────────────────────

/** Oscilador de diente de sierra suavizado, 1 V/octava sobre baseHz. */
function vco(volts, baseHz, shape = 'saw') {
  const y = new Float32Array(volts.length);
  let ph = 0;
  for (let i = 0; i < volts.length; i++) {
    const f = baseHz * Math.pow(2, volts[i]);
    ph += f / SR;
    ph -= Math.floor(ph);
    if (shape === 'sine') {
      y[i] = Math.sin(2 * Math.PI * ph);
    } else {
      // Sierra con algo de redondeo: suma de los 12 primeros armónicos
      let s = 0;
      for (let k = 1; k <= 12; k++) {
        if (f * k > SR / 2.2) break;
        s += Math.sin(2 * Math.PI * k * ph) / k;
      }
      y[i] = s * 0.6;
    }
  }
  return y;
}

/** Escalera de voltajes: [[duración s, voltios], …]. */
function staircase(steps) {
  const total = steps.reduce((a, [d]) => a + d, 0);
  const y = new Float32Array(Math.round(total * SR));
  let i = 0;
  for (const [d, v] of steps) {
    const n = Math.round(d * SR);
    y.fill(v, i, Math.min(y.length, i + n));
    i += n;
  }
  return y;
}

function seconds(s) { return new Float32Array(Math.round(s * SR)); }

function mix(...sigs) {
  const n = Math.max(...sigs.map(([s]) => s.length));
  const y = new Float32Array(n);
  for (const [s, g] of sigs) for (let i = 0; i < s.length; i++) y[i] += s[i] * g;
  return y;
}

/** Nota percutida: senoide con ataque corto y caída exponencial. */
function struck(freq, amp, dur, decay) {
  const y = seconds(dur);
  for (let i = 0; i < y.length; i++) {
    const t = i / SR;
    const env = Math.min(1, t / 0.004) * Math.exp(-t / decay);
    y[i] = amp * env * (Math.sin(2 * Math.PI * freq * t) + 0.35 * Math.sin(2 * Math.PI * 2.01 * freq * t));
  }
  return y;
}

function place(target, sig, atS) {
  const i0 = Math.round(atS * SR);
  for (let i = 0; i < sig.length && i0 + i < target.length; i++) target[i0 + i] += sig[i];
}

function fades(y, ms = 15) {
  const n = Math.round(ms / 1000 * SR);
  for (let i = 0; i < n && i < y.length; i++) {
    y[i] *= i / n;
    y[y.length - 1 - i] *= i / n;
  }
  return y;
}

function writeWav(file, y) {
  let peak = 0;
  for (const v of y) peak = Math.max(peak, Math.abs(v));
  const g = peak > 0 ? 0.89 / peak : 1;   // −1 dBFS
  const buf = Buffer.alloc(44 + y.length * 2);
  buf.write('RIFF', 0); buf.writeUInt32LE(36 + y.length * 2, 4); buf.write('WAVE', 8);
  buf.write('fmt ', 12); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(SR, 24); buf.writeUInt32LE(SR * 2, 28); buf.writeUInt16LE(2, 32); buf.writeUInt16LE(16, 34);
  buf.write('data', 36); buf.writeUInt32LE(y.length * 2, 40);
  for (let i = 0; i < y.length; i++) {
    buf.writeInt16LE(Math.round(Math.max(-1, Math.min(1, y[i] * g)) * 32767), 44 + i * 2);
  }
  fs.writeFileSync(path.join(outDir, file), buf);
}

// ── Las demos ──────────────────────────────────────────────────────────────

const demos = [];
function demo(file, title, y) {
  writeWav(`${file}.wav`, fades(y));
  demos.push({ file, title });
  console.log(`${file}: ${title}`);
}

// Una melodía de saltos grandes (en voltios = octavas sobre 110 Hz)
const melody = [
  [0.6, 0], [0.6, 2], [0.6, 1], [0.6, 2.58], [0.6, 0.58], [0.6, 3], [0.6, 1.58], [0.9, 0],
  [0.6, 2.32], [0.6, 0.32], [0.6, 3.32], [0.9, 1]
];
const stairs = staircase(melody);

demo('1-escalera-sin-slew', 'Referencia: la escalera de un teclado o un secuenciador, saltos de hasta tres octavas, sin slew',
  vco(stairs, 110));
demo('2-slew-rate-0', 'Slew Rate a 0 (~92 V/s, una octava en 11 ms): casi igual que sin slew, como dice el Handbook',
  vco(runWorklet('slew-limiter', 0, stairs), 110));
demo('3-slew-rate-8', 'Slew Rate a 8 (~14,5 V/s, 70 ms por octava): portamento corto, más largo cuanto mayor el salto',
  vco(runWorklet('slew-limiter', 8, stairs), 110));
demo('4-slew-rate-9', 'Slew Rate a 9 (~4,8 V/s, 0,2 s por octava): glissando; los saltos grandes casi no llegan',
  vco(runWorklet('slew-limiter', 9, stairs), 110));
demo('5-slew-rate-9_4', 'Slew Rate a 9,4 (~1 V/s): la «tendencia» del Handbook, la voz apunta a cada nota nueva sin alcanzarla',
  vco(runWorklet('slew-limiter', 9.4, stairs), 110));

// El gesto del folleto de 1971: la fuerza de la pulsación al SLEW CONTROL
{
  const notes = [
    [0.7, 0, 0.1], [0.7, 2, 0.9], [0.7, 0.58, 0.2], [0.7, 2.58, 1], [0.7, 1, 0.3],
    [0.7, 3, 0.95], [0.7, 0.32, 0.15], [1.0, 2.32, 1]
  ];
  const pitch = staircase(notes.map(([d, v]) => [d, v]));
  // Velocidad 0..1 → 0..+3,5 V en SLEW CONTROL (positivo frena)
  const vel = staircase(notes.map(([d, , k]) => [d, 3.5 * k]));
  demo('6-slew-por-velocidad', 'Slew Rate a 6 y la velocidad de pulsación al SLEW CONTROL: las notas fuertes resbalan, las suaves saltan',
    vco(runWorklet('slew-limiter', 6, pitch, vel), 110));
}

// Con audio: una cuadrada se vuelve triángulo
{
  const sq = seconds(3);
  for (let i = 0; i < sq.length; i++) sq[i] = ((i * 55 / SR) % 1) < 0.5 ? 1 : -1;
  demo('7a-cuadrada-55hz', 'Una cuadrada de 55 Hz de ±1 V, tal cual (referencia)', sq);
  demo('7b-cuadrada-por-slew', 'La misma cuadrada por un slew a 0: sale un triángulo (no le da tiempo a llegar)',
    runWorklet('slew-limiter', 0, sq));
}

// Envelope follower: notas percutidas con dinámicas distintas
const hits = seconds(8);
const pattern = [
  [0.0, 220, 0.6], [0.8, 330, 0.08], [1.4, 262, 0.25], [2.2, 196, 0.9], [3.2, 294, 0.04],
  [3.7, 247, 0.4], [4.6, 220, 0.15], [5.3, 330, 0.7], [6.3, 175, 0.02], [6.8, 262, 0.5]
];
for (const [t, f, a] of pattern) place(hits, struck(f, a, 1.6, 0.35), t);

demo('8a-entrada-percutida', 'Entrada para los followers: notas percutidas con dinámicas muy distintas (de ppp a ff)', hits);
{
  const env = runWorklet('envelope-follower', 10, hits);
  // 1 V/octava: el oscilador sube con cada 6 dB de la entrada
  const follower = vco(Float32Array.from(env, v => v / 3), 110, 'sine');
  demo('8b-follower-a-oscilador', 'Follower (Range 10) a la frecuencia de un oscilador: cada golpe lo sube según su fuerza y cae con él',
    mix([hits, 0.6], [follower, 0.5]));
}
{
  const env = runWorklet('envelope-follower', 10, hits);
  // El voltaje al VCA de un ruido: el ruido «respira» con la entrada
  const noise = seconds(hits.length / SR);
  let lp = 0;
  for (let i = 0; i < noise.length; i++) {
    lp += 0.15 * ((Math.random() * 2 - 1) - lp);
    noise[i] = lp * Math.max(0, env[i]) / 10;
  }
  demo('9-follower-a-vca-de-ruido', 'Follower (Range 10) al nivel de un ruido: el ruido sigue la dinámica de las notas (en escala de dB)',
    mix([hits, 0.35], [noise, 1]));
}
{
  const env = runWorklet('envelope-follower', 0, hits);
  const follower = vco(Float32Array.from(env, v => 3.3 + v / 3), 110, 'sine');
  demo('10-follower-invertido', 'Range a 0 (invertido): ahora cada golpe hace bajar al oscilador',
    mix([hits, 0.6], [follower, 0.5]));
}

// ── Índice ─────────────────────────────────────────────────────────────────
const html = `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Slew limiters y envelope followers</title><body style="font-family:sans-serif;max-width:640px;margin:auto;padding:12px">
<h2>Slew limiters y envelope followers — muestras</h2><p>Renderizadas con los worklets nuevos. Lo que sale de ellos es voltaje de control: aquí mueve un oscilador a 1 V/octava o el nivel de un VCA. Cada audio va normalizado a su pico: no compares volúmenes entre ellos.</p>
${demos.map(d => `<p><b>${d.title}</b><br><audio controls preload="none" src="${d.file}.m4a" style="width:100%"></audio></p>`).join('\n')}
`;
fs.writeFileSync(path.join(outDir, 'index.html'), html);
