// La misma melodía por los dos caminos, para oírla: voz-web.wav (los worklets) y voz-programa.wav (voz.h).  node nativo/melodia.mjs <igual> <carpeta>
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { FS, MODULOS, comparar, largo, programa, web } from './igual.mjs';
const [, , bin, carpeta] = process.argv;
const NIVEL = 0.6;   // el mismo para las dos: con él no satura
const o = [], en = (s) => Math.round(s * FS / 128) * 128;
const nota = (n, s, dura) => o.push([en(s), 'baja', n], [en(s + dura), 'sube', n]);
// Cortas, sueltas
[50, 57, 62, 65, 64, 62, 57, 60].forEach((n, i) => nota(n, 0.2 + i * 0.25, 0.12));
// Larga, con el corte que se abre y se cierra, y su caída
nota(50, 2.4, 2.6);
for (let i = 0; i <= 40; i++) o.push([en(2.6 + i * 0.05), 'corte', 4.3 + 2.1 * Math.sin(Math.PI * i / 40)]);
// Ligadas: la que entra pisa a la anterior; suben, que manda la más aguda
[57, 60, 62, 65, 69].forEach((n, i) => nota(n, 6 + i * 0.4, i < 4 ? 0.46 : 1));
o.push([en(8.7), 'corte', 5.4]);
// Cortas otra vez, con más resonancia y el corte bajando nota a nota
o.push([en(8.75), 'resonancia', 3.4]);
[62, 74, 69, 65, 62, 57, 53, 50].forEach((n, i) => { o.push([en(9 + i * 0.25), 'corte', 6 - i * 0.2]); nota(n, 9 + i * 0.25, 0.15); });
// Las cuatro ondas, y el final largo
o.push([en(11.2), 'resonancia', 2], [en(11.2), 'corte', 5.8]);
[[62, 3], [60, 2], [57, 1], [58, 0]].forEach(([n, onda], i) => { o.push([en(11.4 + i * 0.7), 'onda', onda]); nota(n, 11.45 + i * 0.7, 0.55); });
nota(38, 14.4, 2.4);
for (let i = 0; i <= 40; i++) o.push([en(14.5 + i * 0.06), 'corte', 5.8 - 1.7 * i / 40]);
o.sort((a, b) => a[0] - b[0]);
const n = largo(18.5), M = MODULOS.length;
const deWeb = web(o, n), deC = programa(bin, o, n);
for (const [nombre, x] of [['voz-web', deWeb], ['voz-programa', deC]]) {
  const b = Buffer.alloc(44 + n * 2);
  b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
  b.writeUInt32LE(FS, 24); b.writeUInt32LE(FS * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 2, 40);
  let pico = 0, suma = 0;
  for (let i = 0; i < n; i++) { const v = x[i * M + M - 1] * NIVEL; pico = Math.max(pico, Math.abs(v)); suma += v * v; b.writeInt16LE(Math.round(v * 32767), 44 + i * 2); }
  writeFileSync(join(carpeta, `${nombre}.wav`), b);
  console.log(`${nombre}.wav: ${(n / FS).toFixed(1)} s, pico ${(20 * Math.log10(pico)).toFixed(1)} dB, media ${(10 * Math.log10(suma / n)).toFixed(1)} dB`);
}
for (const x of comparar(deWeb, deC)) console.log(`  ${x.nombre}: ${x.dB === -Infinity ? 'idéntico' : `${x.dB.toFixed(0)} dB`}`);
