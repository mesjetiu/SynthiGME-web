/**
 * Los rótulos de los mandos del panel 1, centrados en el eje de su mando y a la misma altura sobre él. En la foto se iban
 * hasta 1,3 px a la derecha y 1,2 de alto, y el dibujo lo calcaba. Aquí no hay con qué medir la tinta de las letras: se
 * fija dónde empieza cada texto, que con ese ancho lo deja centrado. Medido por la tinta: design/panels/medir/textos.py.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import panel1 from '../../src/assets/js/panelBlueprints/panel1.blueprint.js';

const svg = readFileSync(new URL('../../src/assets/panels/panel1_bg.svg', import.meta.url), 'utf8');
const textos = (trozo) => [...trozo.matchAll(/<text x="(-?[\d.]+)" y="(-?[\d.]+)"[^>]*>([^<]*)<\/text>/g)]
  .map(([, x, y, s]) => ({ s, x: Number(x), y: Number(y) }));
const sueltos = textos(svg.replace(/<defs>.*?<\/defs>|<mask.*?<\/mask>/gs, ''));
const cerca = (a, b, que) => assert.ok(Math.abs(a - b) <= 0.06, `${que}: ${a.toFixed(2)}, y debería ser ${b}`);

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
