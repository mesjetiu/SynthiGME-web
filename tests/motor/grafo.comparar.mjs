// Lo que comparten el test, el que graba y la prueba de WebAssembly: compilar, tocar en C++, medir y guardar las grabaciones de Chromium.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { brotliCompressSync, brotliDecompressSync, constants } from 'node:zlib';

const N = 128, REFERENCIAS = new URL('./grafo.referencias.br', import.meta.url);
export const LISTON = -120, FRECUENCIAS = [48000, 44100];

export function compilar(carpeta, que = 'nativo') {
  execFileSync('bash', [new URL('../../motor/compilar.sh', import.meta.url).pathname, que, carpeta], { stdio: ['ignore', 'inherit', 'inherit'] });
}

/** Toca los casos en el programa de C++; da las muestras de cada uno, los canales uno detrás de otro. `baraja`, los cables en otro orden */
export function tocar(carpeta, casos, fs, baraja = 0) {
  const entrada = casos.map((c, i) => `caso ${fs} ${c.canales} ${c.bloques} ${baraja && baraja + i}\n${c.texto}\nfin\n`).join('');
  return partir(execFileSync(`${carpeta}/grafo`, { input: entrada, maxBuffer: 1 << 30 }), casos);
}
function partir(octetos, casos) {
  const todo = new Float32Array(new Uint8Array(octetos).buffer);
  let en = 0;
  const sale = casos.map(c => todo.subarray(en, en += c.canales * c.bloques * N));
  if (en !== todo.length) throw new Error(`se esperaban ${en} muestras y hay ${todo.length}`);
  return sale;
}

/** La mayor diferencia, en dB del pico de lo que se espera, y dónde. -Infinity, si es lo mismo. */
export function diferencia(sale, espera) {
  if (sale.length !== espera.length) return { dB: Infinity, en: 'no miden lo mismo' };
  let pico = 0, peor = 0, en = 0;
  for (let i = 0; i < espera.length; i++) {
    const d = Math.abs(sale[i] - espera[i]);
    if (!(d <= peor)) { peor = Number.isNaN(d) ? Infinity : d; en = i; }
    pico = Math.max(pico, Math.abs(espera[i]));
  }
  return { dB: peor ? 20 * Math.log10(peor / pico) : -Infinity, pico, en: `bloque ${Math.floor(en / N)}, muestra ${en % N}: ${sale[en]} y no ${espera[en]}` };
}

const huella = casos => createHash('sha256').update(JSON.stringify(casos)).digest('hex');

/** Las grabaciones, en un fichero: la huella de los casos y las muestras, los octetos del mismo peso juntos, que así abulta menos */
export function guardar(casos, grabado) {
  const todo = Buffer.concat(grabado.map(m => Buffer.from(m.buffer, m.byteOffset, m.byteLength))), n = todo.length / 4, junto = Buffer.alloc(todo.length);
  for (let i = 0; i < todo.length; i++) junto[(i % 4) * n + (i >> 2)] = todo[i];
  writeFileSync(REFERENCIAS, brotliCompressSync(Buffer.concat([Buffer.from(huella(casos), 'hex'), junto]), { params: { [constants.BROTLI_PARAM_LGWIN]: 24 } }));
}
export function referencias(casos) {
  const todo = brotliDecompressSync(readFileSync(REFERENCIAS)), junto = todo.subarray(32), n = junto.length / 4, suelto = Buffer.alloc(junto.length);
  if (todo.toString('hex', 0, 32) !== huella(casos)) throw new Error('los casos han cambiado: hay que volver a grabar (node tests/motor/grafo.grabar.mjs)');
  for (let i = 0; i < suelto.length; i++) suelto[i] = junto[(i % 4) * n + (i >> 2)];
  return partir(suelto, casos);
}

/**
 * Lo que se mueve un caso con solo sumar los cables en otro orden, que en Chromium no es fijo: en 60 órdenes al azar, lo más que se
 * separa del de siempre, y lo menos que se separa de Chromium.
 */
export function otroOrden(carpeta, caso, fs, deChromium) {
  const [recto] = tocar(carpeta, [caso], fs), otros = tocar(carpeta, Array(60).fill(caso), fs, 1);
  return { mueve: Math.max(...otros.map(m => diferencia(m, recto).dB)), cerca: Math.min(...otros.map(m => diferencia(m, deChromium).dB)) };
}
