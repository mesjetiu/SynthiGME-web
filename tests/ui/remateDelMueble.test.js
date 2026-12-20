/**
 * El remate de los costados del mueble (estudio.md, «El remate de los costados»): ni la madera
 * acaba a escuadra ni el cuero del fondo asoma por la esquina.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PROPORCIONES_MUEBLE as P } from '../../src/assets/js/utils/muebleProporciones.js';

const leer = (pieza) => readFileSync(new URL(`../../src/assets/panels/mueble_${pieza}.svg`, import.meta.url), 'utf8')
  .replace(/data:image[^"]+/g, '');
const trazo = (svg, id) => svg.match(new RegExp(`<clipPath id="${id}"><path d="([^"]+)"`))?.[1];
const ancho = P.costado * 2 + P.panel * 4 + (P.separador.madera * 2 + P.separador.canal) * 3;

describe('El remate de los costados', () => {
  it('la punta cae a plomo y acaba antes que el cuero, en los dos lados', () => {
    const svg = leer('reposabrazos');
    for (const [id, desdeFuera] of [['punta-izq', x => x], ['punta-der', x => ancho - x]]) {
      const d = trazo(svg, id);
      assert.ok(d, id);
      const [, x, abajo] = d.match(/^M(-?[\d.]+),0 V([\d.]+) /) || [];
      assert.ok(x, `${id}: el canto no es vertical (${d})`);
      assert.ok(desdeFuera(+x) > 0, `${id}: la esquina no está redondeada`);
      assert.ok(+abajo > P.reposabrazos * 0.7 && +abajo < P.reposabrazos * 0.9, `${id}: acaba a ${abajo}`);
    }
  });

  it('el pupitre entero, también el cuero del fondo, va recortado con la esquina redondeada', () => {
    const svg = leer('pupitre');
    assert.ok(trazo(svg, 'esquinas'));
    const dentro = svg.slice(svg.indexOf('</defs>') + 7).trim();
    assert.match(dentro, /^<g clip-path="url\(#esquinas\)">[\s\S]*<\/g>\s*<\/svg>\s*$/);
  });
});
