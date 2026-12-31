// Compara lo que suena con lo escrito, nota por nota: afinación y entrada de cada voz.
//   node design/felicitacion/afinar.mjs <carpeta de una toma>
import { readFile } from 'node:fs/promises';
import * as P from './partitura.mjs';
const d = process.argv[2];
const { sr } = JSON.parse(await readFile(`${d}/toma.json`));
const b = await readFile(`${d}/toma.f32`); const f = new Float32Array(b.buffer, b.byteOffset, b.length / 4);
const N = f.length / 128000;
const canal = (c) => { const x = new Float32Array(N * 12800); for (let i = 0; i < N; i++) x.set(f.subarray((i * 10 + c) * 12800, (i * 10 + c + 1) * 12800), i * 12800); return x; };
const fuerza = (x, a, n, hz) => { let [r, i] = [0, 0]; for (let k = 0; k < n; k++) { const v = (x[a + k] || 0) * (0.5 - 0.5 * Math.cos(2 * Math.PI * k / n)), w = 2 * Math.PI * hz * k / sr; r += v * Math.cos(w); i += v * Math.sin(w); } return Math.hypot(r, i) / n * 4; };
const voces = { mano: [2, P.MANO, 1], melodía: [2, P.MELODIA, 1], bajo: [3, P.NOTAS_BAJO, 2], arpegio: [6, P.ARPEGIO.filter(x => x.b < 123), 1], campanas: [7, P.CAMPANAS, 1], discanto: [9, P.SUCESOS.filter(x => x.que === 'nota' && x.lado === 'upper' && x.b > 104), 1] };
const med = (v) => [...v].sort((p, q) => p - q)[v.length >> 1];
for (const [nombre, [c, notas, arm]] of Object.entries(voces)) {
  if (P.segundos(notas[0].b) + 1 > N * 12800 / sr) continue;
  const x = canal(c); const difs = []; const tarde = []; let mudas = 0;
  for (const n of notas) {
    if (P.segundos(n.b + n.d) + 1 > N * 12800 / sr) break;
    const t = P.segundos(n.b) + 0.3; const dur = P.segundos(n.b + Math.min(n.d, 3)) + 0.3 - t;
    const L = Math.round(Math.min(0.35, Math.max(0.12, dur * 0.7)) * sr); const a = Math.round((t + dur * 0.2) * sr);
    const hz = 440 * 2 ** ((n.n - 69) / 12) * arm;
    let m = [0, 0]; for (let q = -70; q <= 70; q += 5) { const v = fuerza(x, a, L, hz * 2 ** (q / 1200)); if (v > m[0]) m = [v, q]; }
    if (m[0] < 1e-3) mudas++; else difs.push(m[1]);
    // entrada: cuándo pasa esa nota de la mitad de su fuerza
    const antes = notas[notas.indexOf(n) - 1];
    if (n.d >= 1 && antes && Math.abs(antes.n - n.n) % 12) { let k = -0.25; const W = Math.round(0.03 * sr); const tope = fuerza(x, Math.round((t + 0.1) * sr), W, hz); while (k < 0.3 && fuerza(x, Math.round((t + k) * sr) - (W >> 1), W, hz) < tope * 0.5) k += 0.005; tarde.push(k * 1000); }
  }
  const p = (v, q) => [...v].sort((r, s) => r - s)[Math.floor(q * (v.length - 1))];
  console.log(nombre.padEnd(9), `notas ${notas.length}, mudas ${mudas}; centésimas: ${p(difs, .1)} / ${med(difs)} / ${p(difs, .9)}; fuera de 10: ${difs.filter(v => Math.abs(v) > 10).length}; entrada ms: ${tarde.length ? [.1, .5, .9].map(q => Math.round(p(tarde, q))).join(' / ') : '-'}`);
}
