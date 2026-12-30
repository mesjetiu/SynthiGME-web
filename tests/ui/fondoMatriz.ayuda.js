/**
 * Lee el dibujo de los fondos de las matrices (panel5_bg.svg, panel6_bg.svg): sus líneas y la caja
 * de cada letra, en mm. Para los tests de ui/nivelesCabeceras.js.
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

const PARES = { M: 1, L: 1, Q: 2, C: 3 };

/** Los puntos de cada subtrazo de un `d` (los de control incluidos), en absoluto. */
export function subtrazos(d) {
  const fichas = d.match(/[a-zA-Z]|[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/g);
  const salida = [];
  let i = 0, x = 0, y = 0, x0 = 0, y0 = 0, orden = '', actual = null;
  const num = () => Number(fichas[i++]);
  while (i < fichas.length) {
    if (/[a-zA-Z]/.test(fichas[i])) orden = fichas[i++];
    const O = orden.toUpperCase(), rel = orden !== O;
    if (O === 'Z') { x = x0; y = y0; continue; }
    if (O === 'M') { actual = []; salida.push(actual); }
    if (O === 'H') x = num() + (rel ? x : 0);
    else if (O === 'V') y = num() + (rel ? y : 0);
    else if (PARES[O]) {
      let px = x, py = y;
      for (let k = 0; k < PARES[O]; k++) {
        px = num() + (rel ? x : 0);
        py = num() + (rel ? y : 0);
        if (k < PARES[O] - 1) actual.push([px, py]);
      }
      x = px; y = py;
    } else throw new Error(`orden de trazo sin leer: ${orden}`);
    if (O === 'M') { x0 = x; y0 = y; orden = rel ? 'l' : 'L'; }
    actual.push([x, y]);
  }
  return salida;
}

const caja = (puntos) => ({
  x0: Math.min(...puntos.map((p) => p[0])), x1: Math.max(...puntos.map((p) => p[0])),
  y0: Math.min(...puntos.map((p) => p[1])), y1: Math.max(...puntos.map((p) => p[1]))
});

/**
 * @param {5|6} n
 * @returns {{v: {x:number, y0:number, y1:number}[], h: {y:number, x0:number, x1:number}[],
 *   letras: {x0:number, x1:number, y0:number, y1:number}[]}}
 */
export function leerFondo(n) {
  const svg = readFileSync(path.join(RAIZ, `src/assets/panels/panel${n}_bg.svg`), 'utf8');
  const corte = svg.lastIndexOf('<g class="p');
  const v = [], h = [], letras = [];
  for (const [, d, matriz] of svg.slice(0, corte).matchAll(/<path class="p\dc\d+" d="([^"]*)"(?: transform="matrix\(([^)]*)\)")?/g)) {
    const [a, b, e, f, dx, dy] = matriz ? matriz.split(/[ ,]+/).map(Number) : [1, 0, 0, 1, 0, 0];
    const c = caja(subtrazos(d).flat().map(([x, y]) => [a * x + e * y + dx, b * x + f * y + dy]));
    // Las flechas de los joysticks cuentan como letras: su palo es una curva, y las puntas llevan matriz
    if (matriz || /c/.test(d)) letras.push(c);
    else if (c.x1 - c.x0 < 0.01) v.push({ x: c.x0, y0: c.y0, y1: c.y1 });
    else if (c.y1 - c.y0 < 0.01) h.push({ y: c.y0, x0: c.x0, x1: c.x1 });
  }
  for (const [, resto] of svg.slice(corte).matchAll(/<path ([^>]*)>/g)) {
    const k = Number(resto.match(/scale\(([\d.]+)\)/)?.[1] ?? 1);
    const [dx, dy] = (resto.match(/translate\(([^)]*)\)/)?.[1] ?? '0,0').split(/[ ,]+/).map(Number);
    for (const s of subtrazos(resto.match(/ ?d="([^"]*)"/)[1])) {
      const c = caja(s);
      letras.push({ x0: c.x0 * k + dx, x1: c.x1 * k + dx, y0: c.y0 * k + dy, y1: c.y1 * k + dy });
    }
  }
  return { v, h, letras };
}
