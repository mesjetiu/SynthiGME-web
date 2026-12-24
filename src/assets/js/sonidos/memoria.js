/**
 * Lo que un sonido de ejemplo lleva grabado en el secuenciador, escrito como se piensa: por pistas, en voltios y
 * paso a paso, y las llaves con una letra. Sin DOM ni audio.
 *
 *   { A: [0, 0.25, …], B: …, llaves: { 1: 'x.x.', 2: … }, vuelve: true }
 *
 * De 0 a 7 V, en 256 peldaños. En las llaves, «x» es pulsada. Empieza en el paso 1, que es adonde va el primer pulso.
 *
 * Con «vuelve», la llave 4 suena en el último paso: con ella llevada al Reset, el contador cae a 0 en ese momento, y el
 * pulso siguiente es otra vez el 1. El 0 hace entonces de último paso, y lleva sus tensiones, sin llaves.
 *
 * @module sonidos/memoria
 */

import { BYTES_POR_PASO, PASOS, MemoriaSecuenciador } from '../core/memoriaSecuenciador.js';

const PELDANO = 7 / 255;
const PISTAS = ['A', 'B', 'C', 'D', 'E', 'F'];
const LLAVES = 6;

/** Los voltios de una nota del teclado con el Pitch a 9: una octava por voltio desde el do más grave. */
export const voltiosDe = (nota) => (nota - 36) / 12;

/** @returns {string} la memoria entera, como va en los patches */
export function memoriaDe({ llaves = {}, vuelve = false, ...pistas }) {
  const largo = Math.max(...PISTAS.map(p => pistas[p]?.length ?? 0), ...Object.values(llaves).map(l => l.length));
  if (largo >= PASOS) throw new Error(`no caben ${largo} pasos`);
  const bytes = new Uint8Array((largo + 1) * BYTES_POR_PASO);
  const paso = (i, de, conLlaves) => {
    PISTAS.forEach((p, k) => { bytes[i * BYTES_POR_PASO + k] = Math.max(0, Math.min(255, Math.round((pistas[p]?.[de] ?? 0) / PELDANO))); });
    if (conLlaves) for (const [n, golpes] of Object.entries(llaves)) if (golpes[de] === 'x') bytes[i * BYTES_POR_PASO + LLAVES] |= 1 << (n - 1);
  };
  for (let i = 0; i < largo; i++) paso(i + 1, i, true);
  if (vuelve) { paso(0, largo - 1, false); bytes[largo * BYTES_POR_PASO + LLAVES] |= 1 << 3; }
  const memoria = new MemoriaSecuenciador();
  memoria.poner(0, bytes);
  return memoria.texto();
}
