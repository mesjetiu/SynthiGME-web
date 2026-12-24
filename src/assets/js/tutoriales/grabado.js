/**
 * Lo que hay grabado en el secuenciador (una de sus pistas, la llave 1 y las marcas de la 4), para saber si un paso está
 * hecho, y grabarlo sin tocar cuando hay que rehacer un tutorial a mitad. Sin DOM ni audio.
 *
 * @module tutoriales/grabado
 */

import { BLOQUES, BYTES_POR_PASO, PASOS_POR_BLOQUE, MemoriaSecuenciador, leerBloque } from '../core/memoriaSecuenciador.js';

/** Voltios de cada peldaño: 7 V en 256. */
const PELDANO = 7 / 255;
/** En el orden de sus bytes, y detrás el de las llaves, una por bit. */
export const PISTAS = 'ABCDEF';
const LLAVES = 6;
const bitDe = (llave) => 1 << (llave - 1);
/** La nota más grave de los teclados, que da 0 V, y lo que dura cada nota de las que se graban sin tocar. */
const GRAVE = 36;
const POR_NOTA = 6;

/** Los voltios de una nota del teclado, con su Pitch en ese punto del dial (9 es una octava por voltio). */
const voltiosDe = (nota, pitch = 9) => (nota - GRAVE) / 12 * pitch / 9;

/** Los bytes de cada paso, uno detrás de otro; null donde el bloque está en blanco. */
function* pasosDe(sec) {
  for (let i = 0; i < BLOQUES; i++) {
    const texto = sec.getBloque(i);
    const datos = texto ? leerBloque(texto) : null;
    for (let p = 0; p < PASOS_POR_BLOQUE; p++) yield datos && datos.subarray(p * BYTES_POR_PASO, (p + 1) * BYTES_POR_PASO);
  }
}

/** @returns {{ v: number, llave: boolean }[]} cada paso de una pista, en voltios y con la llave 1, hasta el último que tenga algo */
export function pistaDe(sec, letra = 'A') {
  const pasos = [];
  let largo = 0;
  for (const bytes of pasosDe(sec)) {
    const v = bytes?.[PISTAS.indexOf(letra)] ?? 0;
    const llave = !!((bytes?.[LLAVES] ?? 0) & bitDe(1));
    pasos.push({ v: v * PELDANO, llave });
    if (v || llave) largo = pasos.length;
  }
  return pasos.slice(0, largo);
}

/** Cuántas notas hay: cada vez que la llave se cierra, o cambia la altura con ella cerrada. */
const notasDe = (pasos) => pasos.filter((p, i) => p.llave && (!pasos[i - 1]?.llave || pasos[i - 1].v !== p.v)).length;

/** El primer paso en que está puesta una llave; -1 si no lo está en ninguno. */
export const marcaDe = (sec, llave) => [...pasosDe(sec)].findIndex(bytes => bytes && bytes[LLAVES] & bitDe(llave));

/** ¿Está grabado lo que pide la meta? */
export function estaGrabado(sec, { graba, pista: letra, cuanto = 1, pasos = 1, n = 1 }) {
  const pista = pistaDe(sec, letra);
  if (graba === 'notas') return notasDe(pista) >= n;
  const voltios = pista.map(p => p.v);
  const desde = voltios.findIndex(v => v > 0);
  return desde >= 0 && pista.length - desde >= pasos && Math.max(...voltios) - Math.min(...voltios) >= cuanto;
}

/** El primer paso, contando desde `desde`, en que no está la nota que toca; null si están todas. */
export function porEscribir(sec, { escribe, desde = 1 }, pitch) {
  const pista = pistaDe(sec);
  const i = escribe.findIndex((nota, k) => Math.abs((pista[desde + k]?.v ?? 0) - voltiosDe(nota, pitch)) > PELDANO);
  return i < 0 ? null : { paso: desde + i, nota: escribe[i] };
}

/** Cambia los bytes de unos pasos, sin tocar los demás. */
function cambiar(sec, pasos) {
  const memoria = new MemoriaSecuenciador();
  for (let i = 0; i < BLOQUES; i++) {
    const datos = leerBloque(sec.getBloque(i));
    if (datos) memoria.poner(i * PASOS_POR_BLOQUE, datos);
  }
  const tocados = new Set();
  for (const [paso, cambio] of pasos) {
    const bytes = memoria.datos.slice(paso * BYTES_POR_PASO, (paso + 1) * BYTES_POR_PASO);
    cambio(bytes);
    memoria.poner(paso, bytes);
    tocados.add(Math.floor(paso / PASOS_POR_BLOQUE));
  }
  for (const i of tocados) sec.setBloque(i, memoria.bloque(i));
}

const ponerLlave = (bytes, llave, si) => { bytes[LLAVES] = (bytes[LLAVES] & ~bitDe(llave)) | (si ? bitDe(llave) : 0); };

/** Pone una llave en un solo paso de toda la memoria. */
export function marcar(sec, { marca, en }) {
  const puestos = [...pasosDe(sec)].flatMap((bytes, i) => (bytes && bytes[LLAVES] & bitDe(marca) ? [i] : []));
  cambiar(sec, [...puestos.map(i => [i, (bytes) => ponerLlave(bytes, marca, false)]), [en, (bytes) => ponerLlave(bytes, marca, true)]]);
}

/** Escribe en la memoria lo que la meta pide, de golpe. */
export function grabar(sec, meta, pitch) {
  const nota = (n, llave = true) => ({ v: voltiosDe(n, pitch), llave });
  const { desde = 1, pista: letra = 'A' } = meta;
  const largo = Math.max(48, meta.pasos ?? 0);
  const pasos = meta.escribe ? meta.escribe.map(n => nota(n, false))
    : meta.graba === 'notas' ? meta.toca.flatMap(n => Array.from({ length: POR_NOTA }, (_, i) => nota(n, i < POR_NOTA - 2)))
      // Sube y baja una vez
      : Array.from({ length: largo }, (_, i) => ({ v: PELDANO + (meta.cuanto ?? 1) * 1.2 * Math.sin(Math.PI * i / (largo - 1)), llave: false }));
  cambiar(sec, pasos.map(({ v, llave }, i) => [desde + i, (bytes) => {
    bytes[PISTAS.indexOf(letra)] = Math.max(0, Math.min(255, Math.round(v / PELDANO)));
    // La llave 1 va con la palanca de la pista A
    if (letra === 'A') ponerLlave(bytes, 1, llave);
  }]));
}
