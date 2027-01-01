// Las grabaciones de órdenes, sin navegador: leerlas, estropearlas y comparar dos sonidos.
import { gunzipSync } from 'node:zlib';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const AQUI = path.dirname(fileURLToPath(import.meta.url));

/** El texto de una grabación: una de las del repo, por su nombre, o un fichero. */
export function grabacion(cual) {
  const suya = path.join(AQUI, 'grabaciones', `${cual}.txt.gz`), f = existsSync(suya) ? suya : cual, b = readFileSync(f);
  return f.endsWith('.gz') ? gunzipSync(b).toString() : b.toString();
}

/** Lo más que se separan, en dB del pico del primero, y en qué bloque. −Infinity, idénticos. */
export function comparar(a, b) {
  let pico = 0, dif = 0, donde = -1, distintas = 0, primera = -1;
  if (a.length !== b.length || a[0].length !== b[0].length) throw new Error(`no miden lo mismo: ${a[0].length} y ${b[0].length}`);
  a.forEach((x, c) => { for (let i = 0; i < x.length; i++) {
    const d = Math.abs(x[i] - b[c][i]); if (!(d < Infinity)) throw new Error(`no es un número: canal ${c}, muestra ${i}`);
    pico = Math.max(pico, Math.abs(x[i])); if (d) { distintas++; if (primera < 0 || i < primera) primera = i; } if (d > dif) { dif = d; donde = i; }
  } });
  if (!pico) throw new Error('la primera está callada: no hay con qué comparar');
  return { pico, dB: 20 * Math.log10(dif / pico), bloque: donde < 0 ? null : Math.floor(donde / 128), distintas, desde: primera < 0 ? null : Math.floor(primera / 128) };
}

/** Estropear una grabación: quitarle una orden, o mover una tanda un bloque. La de en medio de las que mandan una nota; si no hay teclado, de las que pulsan un botón del secuenciador. */
export function estropear(texto, como) {
  const l = texto.split('\n'), cuales = (re) => l.flatMap((x, i) => (re.test(x) ? [i] : [])), teclas = cuales(/^m \d+ type="noteOn"/), notas = teclas.length ? teclas : cuales(/^m \d+ type="button"/), i = notas[Math.floor(notas.length / 2)];
  if (como === 'quitar') return l.toSpliced(i, 1).join('\n');
  let j = i; while (l[j][0] !== '@') j--;
  return l.with(j, `@ ${+l[j].slice(2) + 1}`).join('\n');
}
