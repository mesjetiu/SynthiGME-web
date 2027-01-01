// Un trozo de una demo, tal cual: lo que había puesto al llegar, de golpe, y lo que pasa desde ahí, a su hora.
import { readFileSync } from 'fs';

/** @param {string} fichero la sesión @param {number} desde ms @param {number} hasta ms @param {number} espera lo que se está quieto antes, ms */
export function trozo(fichero, desde, hasta, espera = 3000) {
  const s = JSON.parse(readFileSync(fichero, 'utf8'));
  const parte = s.claves.indexOf('parte');
  const estado = new Map();
  const eventos = [];
  for (const [ms, c, v] of s.eventos) {
    if (c === parte) continue;
    if (ms < desde) estado.set(c, v); else if (ms < hasta) eventos.push([ms - desde + espera, c, v]);
  }
  const { demo, ...resto } = s;
  return { ...resto, nombre: 'prueba de la luz', duracion: hasta - desde + espera + 2500, eventos: [...[...estado].map(([c, v]) => [0, c, v]), ...eventos] };
}
