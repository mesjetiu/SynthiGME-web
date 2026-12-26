/**
 * Los rótulos de los mandos de los paneles 1, 3, 4 y 7, centrados en el eje de su mando y a la misma altura sobre él, y los
 * títulos en el de su barra. En la foto se iban hasta 1,7 px a lo ancho y 2 de alto, y el dibujo lo calcaba. Aquí no hay con qué medir la tinta de las letras: se
 * fija dónde empieza cada texto, que con ese ancho lo deja centrado. Medido por la tinta: design/panels/medir/textos.py.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import panel1 from '../../src/assets/js/panelBlueprints/panel1.blueprint.js';

const leer = (n) => readFileSync(new URL(`../../src/assets/panels/panel${n}_bg.svg`, import.meta.url), 'utf8');
const svg = leer(1);
const textos = (trozo) => [...trozo.matchAll(/<text x="(-?[\d.]+)" y="(-?[\d.]+)"[^>]*>([^<]*)<\/text>/g)]
  .map(([, x, y, s]) => ({ s, x: Number(x), y: Number(y) }));
const sueltos = textos(svg.replace(/<defs>.*?<\/defs>|<mask.*?<\/mask>/gs, ''));
const cerca = (a, b, que) => assert.ok(Math.abs(a - b) <= 0.06, `${que}: ${a.toFixed(2)}, y debería ser ${b}`);

/** Cada título calado, por lo que dice: dónde empieza contado desde el centro de su barra, y el centro de la barra. */
const titulos = (fondo) => Object.fromEntries([...fondo.matchAll(/<mask id=.*?<\/mask>/gs)].map(([m]) => {
  const [, x, ancho] = m.match(/<rect x="([\d.]+)" y="[\d.]+" width="([\d.]+)"/).map(Number);
  const t = textos(m);
  return [t.map(({ s }) => s).join(' '), { desde: t[0].x - x - ancho / 2, eje: x + ancho / 2 }];
}));
const comprobarTitulos = (fondo, esperados) => {
  const hay = titulos(fondo);
  for (const [s, desde] of Object.entries(esperados)) {
    assert.ok(hay[s], `el título ${s}`);
    cerca(hay[s].desde, desde, `el título ${s}`);
  }
};

const L = panel1.layout;
const centros = (grupo) => Object.values(L[grupo].modules).map(({ box, centers }) =>
  Object.fromEntries(Object.entries(centers).map(([k, c]) => [k, [box.x + c.x, box.y + c.y]])));

/** Dónde empieza la primera palabra del rótulo, contada desde el eje de su mando. */
const EMPIEZA = {
  filters: { frequency: ['FREQUENCY', -27.44], response: ['RESPONSE', -23.32], level: ['LEVEL', -13.82] },
  envelopeShapers: { delay: ['DELAY', -14.51], attack: ['ATTACK', -16.76], decay: ['DECAY', -14.56], sustain: ['SUSTAIN', -20.62],
    release: ['RELEASE', -21.32], envelopeLevel: ['ENVELOPE', -44.46], signalLevel: ['SIGNAL', -31.06] },
  ringModulators: { level: ['LEVEL', -13.77] }
};

describe('los rótulos del panel 1, en su sitio', () => {
  for (const [grupo, mandos] of Object.entries(EMPIEZA)) {
    it(grupo, () => {
      for (const modulo of centros(grupo)) {
        for (const [mando, [s, dx]] of Object.entries(mandos)) {
          const [cx, cy] = modulo[mando];
          const suyo = sueltos.find(t => t.s === s && Math.abs(t.x - cx - dx) < 3 && Math.abs(cy - t.y - 40.95) < 3);
          assert.ok(suyo, `${s} encima de ${mando} (${cx}, ${cy})`);
          cerca(suyo.x - cx, dx, `${s}, a lo ancho`);
          cerca(cy - suyo.y, 40.95, `${s}, de alto`);
        }
      }
    });
  }

  it('las barras FILTER n, en el eje de su mando y a la misma altura', () => {
    const barras = [...svg.matchAll(/<rect x="([\d.]+)" y="([\d.]+)" width="54.4" height="6" mask=/g)].map(m => [Number(m[1]) + 27.2, Number(m[2])]);
    const mandos = centros('filters').map(c => c.frequency);
    assert.equal(barras.length, 8);
    barras.forEach(([x, y], i) => { cerca(x, mandos[i][0], `barra ${i + 1}`); cerca(mandos[i][1] - y, 67.6, `alto de la barra ${i + 1}`); });
  });
});

describe('los textos del panel 3, en su sitio', () => {
  const p3 = leer(3);

  it('los rótulos de abajo, en el eje de su mando', () => {
    const EMPIEZA_3 = { colour: -18.43, level: -13.85, mean: -13.4, variance: -22.11, v1: -22, v2: -23.04, key: -8.8 };
    for (const [mando, x] of Object.entries(EMPIEZA_3)) {
      const [primero] = textos(p3.match(new RegExp(`<g id="p3-rotulo-${mando}">.*?</g>`, 's'))[0]);
      cerca(primero.x, x, `${mando}, a lo ancho`);
      cerca(-primero.y, 42.59, `${mando}, de alto`);
    }
  });

  it('los títulos, en el centro de su barra', () => comprobarTitulos(p3, {
    'OSCILLATOR 1': -34.48, 'OSCILLATOR 2': -35.35, 'OSCILLATOR 3': -35.33, 'OSCILLATOR 4': -35.53,
    'OSCILLATOR 5': -35.33, 'OSCILLATOR 6': -35.29, 'OSCILLATOR 7': -35.2, 'OSCILLATOR 8': -35.27,
    'OSCILLATOR 9': -35.3, 'OSCILLATOR 10': -37.02, 'OSCILLATOR 11': -36.17, 'OSCILLATOR 12': -36.87,
    'NOISE GENERATOR 1': -50.72, 'NOISE GENERATOR 2': -51.59, 'RANDOM CONTROL VOLTAGE GENERATOR': -100.7
  }));
});
