// Grabar a fichero, comprobado: dieciséis ruidos distintos, uno por pista, con el programa de verdad; y lo grabado, contra lo que da el mismo motor a pasos, sin tarjeta y sin grabar.
//   node nativo/grabar.mjs <programa> <grabar> <carpeta> <segundos> [bloque] [estropear]     con TARJETA=<trozo del nombre>, por PipeWire o JACK. <grabar> es tests/motor/grabar.prueba.cpp, compilado
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { tocar } from './vivo.mjs';

const PISTAS = 16, MEZCLA = 40, NODO = 41, EMPIEZA = 200;
const RUIDO = 'circuito.acoplos.c3=0.033 circuito.acoplos.c4=0.00001 circuito.acoplos.c7=0.047 circuito.colour.resistencia=2700 circuito.colour.condensador=4.7e-8 circuito.colour.mando=10000 circuito.agc.carga=0.01 circuito.agc.descarga=1 circuito.agc.nivel=0.86 circuito.agc.arranque=1.2 circuito.salida.ganancia=4.3 circuito.salida.tope=10.5';
const todas = (f) => Array.from({ length: PISTAS }, (_, k) => f(k)).join('\n');
/** Las órdenes: los ruidos suenan, los tres primeros por la salida, y desde EMPIEZA se graban. La última pista se pasa del tope, que en 16 bits recorta */
export const ordenes = (fichero, bloques) => [
  { bloque: 0, texto: `@ 0\n${todas(k => `n ${k + 1} worklet noise-generator 0 1 1 ${RUIDO}\np ${k + 1}.level 1\nn ${k + 21} GainNode\np ${k + 21}.gain ${k === 15 ? 2 : 0.01 * (k + 1)}\n+ ${k + 1} 0 ${k + 21} 0`)}\n+ 21 0 0 0\n+ 22 0 0 0\n+ 23 0 0 0\n` },
  { bloque: EMPIEZA, texto: `! graba ${PISTAS} ${fichero}\n@ ${EMPIEZA}\nn ${MEZCLA} ChannelMergerNode numberOfInputs=${PISTAS}\n${todas(k => `+ ${k + 21} 0 ${MEZCLA} ${k}`)}\nn ${NODO} worklet recording-capture-processor 1 0 -\nv ${NODO} channelCount ${PISTAS}\nv ${NODO} channelCountMode "explicit"\nv ${NODO} channelInterpretation "discrete"\n+ ${MEZCLA} 0 ${NODO} 0\nm ${NODO} command="start"\n` },
  { bloque: bloques - 400, texto: `@ ${bloques - 400}\nm ${NODO} command="stop"\n! graba no\n` }
];
/** Un WAV, con sus partes detrás: lo que dice la cabecera, y las muestras que dice que hay */
export function leerWav(fichero) {
  const partes = []; for (let k = 1, f = fichero; existsSync(f); f = fichero.replace(/\.wav$/, `-${++k}.wav`)) partes.push(f);
  let de; const trozos = partes.map((f) => {
    const b = readFileSync(f), n = b.readUInt32LE(40); if (b.toString('latin1', 0, 4) + b.toString('latin1', 8, 16) + b.toString('latin1', 36, 40) !== 'RIFFWAVEfmt data' || b.readUInt32LE(4) !== n + 36 || b.length < n + 44) throw new Error(`${f} no se puede abrir`);
    de = { pistas: b.readUInt16LE(22), hz: b.readUInt32LE(24), bits: b.readUInt16LE(34) }; return b.subarray(44, 44 + n);
  });
  const b = Buffer.concat(trozos); return { ...de, partes: partes.length, m: new Int16Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)) };
}
/** A 16 bits, como la web (core/recordingEngine.js) */
const a16 = (x) => { const v = Math.max(-1, Math.min(1, x || 0)); return Math.round(v < 0 ? v * 32768 : v * 32767); };
const f32 = (f) => { const b = readFileSync(f); return new Float32Array(b.buffer, b.byteOffset, b.length / 4); };
/** → { distintas, muestras, calladas, desde, bits, suenaDistinto }. `calladas`: las que son silencio en todas las pistas y no tenían que serlo, que son las que faltan */
export function comparar(grabar, carpeta, { m, ...wav }, estropear) {
  const f = (x) => path.join(carpeta, x), lineas = readFileSync(f('apuntado.txt'), 'utf8').split('\n'), es = (l, ...ids) => ids.some(i => l.split(' ').slice(1, 5).includes(String(i)));
  const sin = lineas.filter(l => l[0] === '@' || !/^[nvm+-] /.test(l) || !(/^[nvm] (40|41) /.test(l) || (/^[+-]/.test(l) && es(l, MEZCLA, NODO))));   // como si no se hubiera grabado
  writeFileSync(f('sin.txt'), sin.join('\n')); execFileSync(grabar, [f('sin.txt'), '2', f('sin.f32')]);
  // Las pistas, a la salida. Los tres que sonaban van a una captura parada: sin ir a ningún sitio no se calculan, y empezarían más tarde que al grabar
  const mezcla = lineas.filter(l => !/^[nvm] 41 /.test(l)).flatMap(l => (l === `+ ${MEZCLA} 0 ${NODO} 0` ? `+ ${MEZCLA} 0 0 0` : l === '+ 21 0 0 0' ? ['n 42 worklet recording-capture-processor 1 0 -', '+ 21 0 42 0'] : l.replace(/^(\+ 2[23] 0) 0 0$/, '$1 42 0')));
  writeFileSync(f('pistas.txt'), mezcla.join('\n')); execFileSync(grabar, [f('pistas.txt'), String(PISTAS), f('pistas.f32')]);
  const debe = f32(f('pistas.f32')), sonado = f32(f('sonado.f32')), suelto = f32(f('sin.f32')); let suenaDistinto = Number(sonado.length > suelto.length || sonado.length < 9600); for (let i = 0; i < Math.min(sonado.length, suelto.length); i++) if (sonado[i] !== suelto[i]) suenaDistinto++;
  const picos = Array(PISTAS).fill(0); for (let i = 0; i < m.length; i++) picos[i % PISTAS] = Math.max(picos[i % PISTAS], Math.abs(m[i]));   // que no se compare silencio con silencio
  if (estropear) m[m.length >> 1] ^= 1;
  let desde = -1; for (let b = 0; b < debe.length / 2048 && desde < 0; b++) { let i = 0; while (i < 2048 && a16(debe[b * 2048 + i]) === m[i]) i++; if (i === 2048) desde = b; }
  let distintas = desde < 0 ? m.length : 0, calladas = 0;
  if (desde >= 0) for (let i = 0; i < m.length; i += PISTAS) {
    let mal = 0, algo = 0; for (let k = 0; k < PISTAS; k++) { if (a16(debe[desde * 2048 + i + k]) !== m[i + k]) mal++; algo |= m[i + k]; }
    if (mal) algo ? distintas += mal : calladas++;
  }
  return { ...wav, desde, muestras: m.length / PISTAS, picos, distintas, calladas, suenaDistinto };
}
export async function probar(programa, grabar, carpeta, segundos, { estropear, ...o } = {}) {
  const f = (x) => path.join(carpeta, x), bloques = Math.round(segundos * 375) + EMPIEZA + 400;
  const r = await tocar(programa, ordenes(f('pistas.wav'), bloques), bloques, { ...o, opciones: ['--apunta', f('apuntado.txt'), '--guarda', f('sonado.f32'), ...(o.opciones ?? [])] });
  if (r.codigo) throw new Error(`el programa ha acabado con ${r.codigo}: ${r.mal}`);
  const graba = r.dice.filter(x => x.graba !== undefined).map(x => x.graba);
  return { codigo: r.codigo, mal: r.mal, graba, fin: graba.findLast(x => x.fin), cuentas: r.cuentas, avisos: r.avisos, ...comparar(grabar, carpeta, leerWav(f('pistas.wav')), estropear) };
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [, , programa, grabar, carpeta, segundos, bloque = 256, estropear] = process.argv;
  const r = await probar(programa, grabar, carpeta, +segundos, { bloque: +bloque, estropear, opciones: process.env.TARJETA ? ['--salida', 'jack', '--tarjeta', process.env.TARJETA] : [] });
  console.log(JSON.stringify(r, null, 1)); process.exitCode = r.distintas || r.suenaDistinto || r.calladas !== r.fin?.faltan ? 1 : 0;
}
