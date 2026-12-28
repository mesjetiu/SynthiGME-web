#!/usr/bin/env node
// Los mismos gestos con el suavizado de hoy y con el elegido, para oírlos: node design/coste/suavizado_audio.mjs <carpeta>  (WAV, mono)
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { OCTAVAS_POR_UNIDAD_DE_DIAL as OCT } from '../../src/assets/js/utils/osciladorD100.js';
import { FS, pedido, FORMAS as F, gira } from './suavizado.js';
const sale = process.argv[2]; if (!sale) throw new Error('falta la carpeta');
const une = (...tramos) => { const g = []; let t = 0; for (const [tramo, dura] of tramos) { g.push(...tramo.map(([s, v]) => [s + t, v])); t += dura; } return [g, t]; };
const quieto = (v) => [[0, v]], RATON = 1 / 60, PASO = 10 / 127 * OCT;   // un paso de MIDI, en octavas
const hz = (f) => (x) => f(x.map(o => 100 * 2 ** o)).map(h => Math.log2(h / 100));
/** Un tono con cinco armónicos. */
const tono = (oct, nivel) => { let f = 0; return Float64Array.from(oct, (o, n) => { f = (f + 110 * 2 ** o / FS) % 1; let s = 0; for (let k = 1; k <= 5; k++) s += Math.sin(2 * Math.PI * k * f) / k; return 0.35 * s * (nivel ? nivel[n] : 1); }); };
const wav = (nombre, y) => {
  const b = Buffer.alloc(44 + 2 * y.length), r = FS * 0.02;
  b.write('RIFF', 0); b.writeUInt32LE(36 + 2 * y.length, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(FS, 24); b.writeUInt32LE(2 * FS, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(2 * y.length, 40);
  y.forEach((v, n) => b.writeInt16LE(Math.round(32767 * v * Math.min(1, n / r, (y.length - n) / r)), 44 + 2 * n));
  writeFileSync(path.join(sale, `${nombre}.wav`), b);
};
const ALTURA = { hoy: hz(F.hoy(0.2 / 3, true)), recta50: F.recta(0.05), recta80: F.recta(0.08) }, NIVEL = { hoy: F.hoy(0.06), elegido: F.hoy(0.015) };
const midi = (pasos, cada, de = 0) => [gira({ de, a: de + pasos * PASO, dura: Math.abs(pasos) * cada, cada, pasos: Math.abs(pasos), empieza: 0.3 }), Math.abs(pasos) * cada + 0.9];
const mano = (de, a, dura) => [gira({ de, a, dura, cada: RATON, empieza: 0.2 }), dura + 0.8];
const casos = {
  'midi': une(midi(24, 0.024), midi(-24, 0.079, 24 * PASO), [quieto(0), 0.3]),
  'arrastre': une(mano(0, 3, 0.25), mano(3, 1, 0.15), mano(1, 2, 0.1), mano(2, 0, 0.2), [quieto(0), 0.3])
};
for (const [c, [g, dura]] of Object.entries(casos)) for (const [k, f] of Object.entries(ALTURA)) wav(`altura-${c}-${k}`, tono(f(pedido(g, dura))));
const [g, dura] = une(mano(1, 0, 0.2), mano(0, 1, 0.1), midi127(1, 0), midi127(0, 1), [[[0, 1], [0.2, 0], [0.7, 1], [1.2, 0], [1.7, 1]], 2.2]);
function midi127(de, a) { return [gira({ de, a, dura: 1, cada: 1 / 127, pasos: 127, empieza: 0.2 }), 1.5]; }
for (const [k, f] of Object.entries(NIVEL)) { const n = f(pedido(g, dura)); wav(`nivel-${k}`, tono(new Float64Array(n.length), n)); }
