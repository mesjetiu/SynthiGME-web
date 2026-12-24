/**
 * Lo que hay grabado en la pista A y la llave 1 del secuenciador, para saber si un paso está hecho, y grabarlo sin
 * tocar cuando hay que rehacer un tutorial a mitad. Sin DOM ni audio.
 *
 * @module tutoriales/grabado
 */

import { BLOQUES, BYTES_POR_PASO, PASOS_POR_BLOQUE, MemoriaSecuenciador, leerBloque } from '../core/memoriaSecuenciador.js';

/** Voltios de cada peldaño: 7 V en 256. */
const PELDANO = 7 / 255;
const LLAVE = 6;
/** La nota más grave de los teclados, que da 0 V, y lo que dura cada nota de las que se graban sin tocar. */
const GRAVE = 36;
const POR_NOTA = 6;

/** Los voltios de una nota del teclado, con su Pitch en ese punto del dial (9 es una octava por voltio). */
const voltiosDe = (nota, pitch = 9) => (nota - GRAVE) / 12 * pitch / 9;

/** @returns {{ a: number, llave: boolean }[]} cada paso, en voltios, hasta el último que tenga algo */
export function pistaA(sec) {
  const pasos = [];
  let largo = 0;
  for (let i = 0; i < BLOQUES; i++) {
    const texto = sec.getBloque(i);
    const datos = texto ? leerBloque(texto) : null;
    for (let p = 0; p < PASOS_POR_BLOQUE; p++) {
      const [a, llaves] = datos ? [datos[p * BYTES_POR_PASO], datos[p * BYTES_POR_PASO + LLAVE]] : [0, 0];
      pasos.push({ a: a * PELDANO, llave: !!(llaves & 1) });
      if (a || llaves & 1) largo = pasos.length;
    }
  }
  return pasos.slice(0, largo);
}

/** Cuántas notas hay: cada vez que la llave se cierra, o cambia la altura con ella cerrada. */
const notasDe = (pasos) => pasos.filter((p, i) => p.llave && (!pasos[i - 1]?.llave || pasos[i - 1].a !== p.a)).length;

/** ¿Está grabado lo que pide la meta? */
export function estaGrabado(sec, { graba, cuanto = 1, pasos = 1, n = 1 }) {
  const pista = pistaA(sec);
  if (graba === 'notas') return notasDe(pista) >= n;
  const desde = pista.findIndex(p => p.a > 0);
  const voltios = pista.map(p => p.a);
  return desde >= 0 && pista.length - desde >= pasos && Math.max(...voltios) - Math.min(...voltios) >= cuanto;
}

/** El primer paso, contando desde `desde`, en que no está la nota que toca; null si están todas. */
export function porEscribir(sec, { escribe, desde = 1 }, pitch) {
  const pista = pistaA(sec);
  const i = escribe.findIndex((nota, k) => Math.abs((pista[desde + k]?.a ?? 0) - voltiosDe(nota, pitch)) > PELDANO);
  return i < 0 ? null : { paso: desde + i, nota: escribe[i] };
}

/** Escribe en la memoria lo que la meta pide, de golpe. */
export function grabar(sec, meta, pitch) {
  const nota = (n, llave = true) => ({ a: voltiosDe(n, pitch), llave });
  const { desde = 1 } = meta;
  const largo = Math.max(48, meta.pasos ?? 0);
  const pasos = meta.escribe ? meta.escribe.map(n => nota(n, false))
    : meta.graba === 'notas' ? meta.toca.flatMap(n => Array.from({ length: POR_NOTA }, (_, i) => nota(n, i < POR_NOTA - 2)))
      // Sube y baja una vez
      : Array.from({ length: largo }, (_, i) => ({ a: PELDANO + (meta.cuanto ?? 1) * 1.2 * Math.sin(Math.PI * i / (largo - 1)), llave: false }));
  const memoria = new MemoriaSecuenciador();
  for (let i = 0; i < BLOQUES; i++) {
    const datos = leerBloque(sec.getBloque(i));
    if (datos) memoria.poner(i * PASOS_POR_BLOQUE, datos);
  }
  for (const [i, { a, llave }] of pasos.entries()) {
    const bytes = memoria.datos.slice((desde + i) * BYTES_POR_PASO, (desde + i + 1) * BYTES_POR_PASO);
    bytes[0] = Math.max(0, Math.min(255, Math.round(a / PELDANO)));
    bytes[LLAVE] = (bytes[LLAVE] & 0x0E) | (llave ? 1 : 0);
    memoria.poner(desde + i, bytes);
  }
  const ultimo = Math.floor((desde + pasos.length - 1) / PASOS_POR_BLOQUE);
  for (let i = Math.floor(desde / PASOS_POR_BLOQUE); i <= ultimo; i++) sec.setBloque(i, memoria.bloque(i));
}
