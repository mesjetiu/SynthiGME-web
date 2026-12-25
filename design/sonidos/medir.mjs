/**
 * Los sonidos de ejemplo, medidos sin navegador (tests/mocks/motorDeAudio.js): cuánto suenan, si topan, qué
 * frecuencias llevan y cuánto da cada módulo. `node design/sonidos/medir.mjs [id…] [--segundos N]`
 */
import { SONIDOS } from '../../src/assets/js/sonidos/catalogo.js';
import { sonar } from './sonar.mjs';
import { tonos } from './tonos.mjs';
import { FS } from '../../tests/mocks/motorDeAudio.js';

const args = process.argv.slice(2);
const i = args.indexOf('--segundos');
const segundos = i >= 0 ? Number(args.splice(i, 2)[1]) : 8;
const pico = (x) => x.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
const eficaz = (x) => Math.sqrt(x.reduce((s, v) => s + v * v, 0) / x.length);
const dB = (v) => (v > 0 ? 20 * Math.log10(v) : -99).toFixed(0);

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
