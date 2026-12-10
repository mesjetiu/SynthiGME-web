/**
 * El «100» de SYNTHI 100 en los fondos de los paneles 4 y 7.
 *
 * Fija lo que se dio por bueno al ver que los dos ceros se tocaban:
 * la Microgramma negrita tiene las cifras más anchas que la chapa, y encajar
 * «100» entero en su anchura de la foto con letter-spacing lo apretaba hasta
 * juntar los ceros (−0,38 px en el 7, −6,88 px en el 4). En la foto los dos
 * huecos son iguales (~6 px en el 7, ~4 px en el 4), así que cada cifra va en
 * su caja de tinta medida, estrechada con scale(e,1) para llenarla
 * (texto_en_cajas en design/panels/piezas_svg.py).
 */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const leer = (rel) => readFileSync(path.join(ROOT, rel), 'utf8');

/** Las cifras del 100 en el SVG: texto, x en px del panel, escala y clase. */
function cifras(svg, base) {
  const re = new RegExp(
    `<text x="([-\\d.]+)" y="${base}" transform="scale\\(([\\d.]+),1\\)" class="([\\w]+)">([10])</text>`, 'g');
  return [...svg.matchAll(re)].map(m => ({ c: m[4], x: Number(m[1]) * Number(m[2]), e: Number(m[2]), clase: m[3] }));
}

// Separación entre los orígenes de los dos ceros = la de su tinta en la foto
// (los dos ceros se estrechan casi igual, así que su origen se desplaza igual).
const PANELES = [
  { panel: 'panel7', base: '43.05', ceros: 668.1 - 630.0 },
  { panel: 'panel4', base: '63.45', ceros: 630.4 - 591.0 },
  { panel: 'panel4', base: '64.35', ceros: 630.4 - 591.0 }, // la sombra
];

describe('SYNTHI 100 - el 100, cifra a cifra como en la chapa', () => {
  for (const { panel, base, ceros } of PANELES) {
    const svg = leer(`src/assets/panels/${panel}_bg.svg`);

    it(`${panel} (y=${base}): ya no va «100» de una pieza apretado con letter-spacing`, () => {
      assert.ok(!svg.includes('>100</text>'), 'el 100 tiene que ir cifra a cifra');
    });

    it(`${panel} (y=${base}): 1, 0, 0 sueltos, estrechados y a la distancia de la foto`, () => {
      const cs = cifras(svg, base);
      assert.deepEqual(cs.map(c => c.c).join(''), '100');
      for (const { e } of cs) assert.ok(e > 0.85 && e < 1, `escala ${e}: estrecha, pero no deformada`);
      assert.ok(cs[0].x < cs[1].x && cs[1].x < cs[2].x, 'en orden');
      const d = cs[2].x - cs[1].x;
      assert.ok(Math.abs(d - ceros) < 0.6, `los ceros a ${d.toFixed(2)} px; en la foto, ${ceros.toFixed(2)}`);
    });
  }
});
