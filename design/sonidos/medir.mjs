/**
 * Los sonidos de ejemplo, medidos sin navegador (tests/mocks/motorDeAudio.js): cuánto suenan, si topan, qué
 * frecuencias llevan y cuánto da cada módulo. `node design/sonidos/medir.mjs [id…] [--segundos N]`
 */
import { SONIDOS } from '../../src/assets/js/sonidos/catalogo.js';
import { sonar } from './sonar.mjs';
import { FS } from '../../tests/mocks/motorDeAudio.js';

const args = process.argv.slice(2);
const i = args.indexOf('--segundos');
const segundos = i >= 0 ? Number(args.splice(i, 2)[1]) : 8;
const pico = (x) => x.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
const eficaz = (x) => Math.sqrt(x.reduce((s, v) => s + v * v, 0) / x.length);
const dB = (v) => (v > 0 ? 20 * Math.log10(v) : -99).toFixed(0);

/** Los tonos más fuertes de un trozo, en Hz. */
export function tonos(x, cuantos = 6) {
  const n = 16384, re = new Float64Array(n), im = new Float64Array(n);
  for (let k = 0; k < n; k++) re[k] = (x[k] ?? 0) * (0.5 - 0.5 * Math.cos(2 * Math.PI * k / n));
  for (let k = 0, j = 0; k < n; k++) { if (k < j) [re[k], re[j]] = [re[j], re[k]]; let m = n >> 1; while (m >= 1 && j & m) { j ^= m; m >>= 1; } j |= m; }
  for (let l = 2; l <= n; l <<= 1) for (let k = 0; k < n; k += l) for (let j = 0; j < l / 2; j++) {
    const a = -2 * Math.PI * j / l, c = Math.cos(a), s = Math.sin(a), p = k + j, q = p + l / 2;
    const r = re[q] * c - im[q] * s, t = re[q] * s + im[q] * c;
    re[q] = re[p] - r; im[q] = im[p] - t; re[p] += r; im[p] += t;
  }
  const m = Array.from({ length: n / 2 }, (_, k) => Math.hypot(re[k], im[k]) * 4 / n);
  return m.map((v, k) => [v, k * FS / n]).filter(([v], k) => k > 2 && v >= m[k - 1] && v > (m[k + 1] ?? 0)).sort((a, b) => b[0] - a[0]).slice(0, cuantos).map(([v, f]) => `${f.toFixed(0)}(${dB(v)})`);
}

for (const sonido of SONIDOS.filter(s => !args.length || args.includes(s.id))) {
  const { izq, der, modulos } = await sonar(sonido, { segundos });
  const mono = izq.map((v, k) => (v + der[k]) / 2);
  const trozo = FS / 4;
  const marcha = Array.from({ length: Math.floor(mono.length / trozo) }, (_, k) => dB(eficaz(mono.subarray(k * trozo, (k + 1) * trozo))));
  console.log(`\n${sonido.id}: pico ${pico(izq).toFixed(2)} / ${pico(der).toFixed(2)} · eficaz ${dB(eficaz(izq))} / ${dB(eficaz(der))} dB`);
  console.log(`  cada ¼ s: ${marcha.join(' ')}`);
  for (const s of [1, segundos * 0.6]) console.log(`  a los ${s.toFixed(1)} s: ${tonos(mono.subarray(s * FS)).join(' ')}`);
  console.log(`  picos (V): ${Object.entries(modulos).filter(([, x]) => pico(x) > 0.01).map(([k, x]) => `${k} ${(pico(x) * 4).toFixed(1)}`).join(' · ')}`);
}
