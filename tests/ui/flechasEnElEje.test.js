/**
 * El ▼ que señala el cero de un mando cae en el eje de ese mando, en todos los
 * paneles. Carlos lo vio en RANGE del ENVELOPE FOLLOWER 2: con el dial en 5, la
 * flecha quedaba 1,75 px a la derecha, porque el dibujo calcaba lo que cada
 * mando se desvía en la foto. Lo mismo, medido en la página:
 * design/panels/medir/pagina.mjs.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import panel1 from '../../src/assets/js/panelBlueprints/panel1.blueprint.js';
import panel4 from '../../src/assets/js/panelBlueprints/panel4.blueprint.js';

const TOLERANCIA = 0.05;   // px del panel (760×760)
const leer = (rel) => readFileSync(new URL(`../../${rel}`, import.meta.url), 'utf8');

/** Puntas de los ▼ (tres puntos, la base horizontal arriba) de un trozo de SVG. */
function puntas(trozo) {
  return [...trozo.matchAll(/ d="(M[^"]*?)Z"/gi)]
    .filter(([, d]) => /^M[^A-Z]*L[^A-Z]*(L[^A-Z]*)?$/i.test(d))
    .map(([, d]) => d.match(/-?\d*\.?\d+/g).map(Number))
    .filter(n => n.length === 6 && Math.abs(n[1] - n[3]) < 0.05 && n[5] - n[1] > 4)
    .map(n => [n[4], n[5]]);
}

/** Todas las de un panel, también las que pone cada <use>. */
function flechas(n) {
  const svg = leer(`src/assets/panels/panel${n}_bg.svg`);
  const dibujos = new Map([...svg.matchAll(/<g id="([^"]+)">(.*?)<\/g>/gs)].map(m => [m[1], puntas(m[2])]));
  const puestas = [...svg.matchAll(/<use href="#([^"]+)" transform="translate\((-?[\d.]+)[ ,](-?[\d.]+)\)"/g)]
    .flatMap(([, id, x, y]) => (dibujos.get(id) ?? []).map(([px, py]) => [px + Number(x), py + Number(y)]));
  return [...puestas, ...puntas(svg.replace(/<defs>.*?<\/defs>/gs, ''))];
}

function enSuEje(n, mandos, cuantas) {
  const todas = flechas(n);
  let con = 0;
  for (const [nombre, x, y] of mandos) {
    const suya = todas.find(([px, py]) => Math.abs(px - x) < 6 && y - py > 25 && y - py < 45);
    if (!suya) continue;
    con++;
    assert.ok(Math.abs(suya[0] - x) <= TOLERANCIA, `panel ${n}, ${nombre}: el ▼ a ${(suya[0] - x).toFixed(2)} px de su eje`);
  }
  assert.equal(con, cuantas, `panel ${n}: mandos con ▼`);
}

describe('el ▼ de cada mando, en su eje', () => {
  it('panel 1', () => {
    const L = panel1.layout;
    const modulos = [...[L.filters, L.envelopeShapers, L.ringModulators].flatMap(g => Object.entries(g.modules)),
      ['reverb', L.reverberation], ['echo', L.echo]];
    enSuEje(1, modulos.flatMap(([m, { box, centers }]) =>
      Object.entries(centers).map(([k, c]) => [`${m}.${k}`, box.x + c.x, box.y + c.y])), 54);
  });

  it('panel 4', () => {
    enSuEje(4, Object.entries(panel4.layout).flatMap(([m, { box, knobs = [] }]) =>
      knobs.map(k => [`${m} ${k.name}`, box.x + k.x, box.y + k.y])), 19);
  });

  // En estos tres, los centros los tiene el generador: cada <use> del ▼ va en su mando, y el dibujo, en x = 0.
  it('paneles 2, 3 y 7: el dibujo del ▼ no lleva desvío, y los de una columna están en línea', () => {
    for (const [n, ids] of [[2, ['p2-tri-octavas', 'p2-tri-entradas', 'p2-tri-envios']], [3, ['p3-tri-fila']],
      [7, ['p7-tri', 'p7-range-tri']]]) {
      const svg = leer(`src/assets/panels/panel${n}_bg.svg`);
      for (const id of ids) {
        const [[x]] = puntas(svg.match(new RegExp(`<g id="${id}">(.*?)</g>`))[1]);
        assert.ok(Math.abs(x) <= TOLERANCIA, `${id}: punta a ${x} px`);
      }
    }
    const xs = (n, id) => [...leer(`src/assets/panels/panel${n}_bg.svg`)
      .matchAll(new RegExp(`<use href="#${id}" transform="translate\\((-?[\\d.]+)`, 'g'))].map(m => Number(m[1]));
    const columnas = xs(2, 'p2-tri-octavas');
    assert.equal(columnas.length, 8);
    assert.deepEqual(xs(2, 'p2-tri-entradas'), columnas);
    assert.deepEqual(xs(2, 'p2-tri-envios'), columnas);
    const canales = xs(7, 'p7-tri').sort((a, b) => a - b);
    assert.equal(canales.length, 16);
    for (let i = 0; i < 16; i += 2) assert.equal(canales[i], canales[i + 1], `canal ${i / 2 + 1}: Filter y Pan`);
  });
});
