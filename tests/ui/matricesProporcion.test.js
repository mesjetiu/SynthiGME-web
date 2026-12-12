/**
 * Matrices (paneles 5 y 6) a su proporción real: 760 × 722, sin estirar.
 *
 * El dibujo de las matrices se hizo sobre la foto llevada a un cuadrado, con
 * lo vertical × 1/0,94, y los pines iban cada 9,11 px en horizontal y cada
 * 9,66 en vertical. En la chapa van al mismo paso en los dos ejes. Fase B de
 * module_research/mueble/pupitre-foto.md: el panel mide 722 de alto, la
 * rejilla es cuadrada (ui/largeMatrix.js) y el fondo y la caja del marco se
 * encogen en vertical, desde y = 0, lo mismo que la fila de 12 px se encoge a
 * la columna (design/panels/Matrices/generar_matrices.py).
 *
 * Fija que las tres cosas casan entre sí: paso de los pines, caja del
 * blueprint y escala del fondo.
 */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { altoPanel, PANEL_ANCHO } from '../../src/assets/js/utils/panelBox.js';
import { posicionesPines } from '../../src/assets/js/ui/largeMatrix.js';
import panel5 from '../../src/assets/js/panelBlueprints/panel5.audio.blueprint.js';
import panel6 from '../../src/assets/js/panelBlueprints/panel6.control.blueprint.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const leer = (rel) => readFileSync(path.join(ROOT, rel), 'utf8');

// La caja del marco antes de la fase B (panel cuadrado, filas de 12 px).
const CAJA_CUADRADA = {
  5: { y: 85.578125, h: 609.640625 },
  6: { y: 85.96875, h: 609.46875 }
};

const MATRICES = [
  { n: 5, id: 'panel-5', bp: panel5 },
  { n: 6, id: 'panel-6', bp: panel6 }
];

/** Paso de los pines en px del panel, como lo deja resizeToFit. */
function pasoEnPanel(bp) {
  const { rows, cols } = bp.grid;
  const { w, h } = bp.ui.box;
  const { pasoX, pasoY } = posicionesPines(w, cols, rows);
  const s = 0.999 * Math.min(w / (cols * pasoX), h / (rows * pasoY));
  return { x: pasoX * s, y: pasoY * s, celda: pasoX };
}

describe('Matrices a su proporción real (760 × 722)', () => {
  for (const { n, id, bp } of MATRICES) {
    describe(`panel ${n}`, () => {
      it('mide 760 × 722', () => {
        assert.equal(PANEL_ANCHO, 760);
        assert.equal(altoPanel(id), 722);
      });

      it('los pines, al mismo paso en los dos ejes: 9,10 px', () => {
        const p = pasoEnPanel(bp);
        assert.equal(p.x, p.y);
        assert.ok(Math.abs(p.x - 9.10) < 0.02, `paso ${p.x}`);
      });

      it('la caja del marco, la de antes encogida en vertical como la fila (12 px → la columna)', () => {
        const k = pasoEnPanel(bp).celda / 12;
        const { y, h } = bp.ui.box;
        assert.ok(Math.abs(y - CAJA_CUADRADA[n].y * k) <= 1 / 64, `y ${y}`);
        assert.ok(Math.abs(h - CAJA_CUADRADA[n].h * k) <= 1 / 64, `h ${h}`);
        for (const v of Object.values(bp.ui.box)) assert.equal(v * 64, Math.round(v * 64), 'en 1/64 px');
      });

      it('el fondo, a la proporción del panel y con cada capa encogida igual que la caja', () => {
        const k = pasoEnPanel(bp).celda / 12;
        const alto = 210 * altoPanel(id) / PANEL_ANCHO;
        for (const ruta of [`src/assets/panels/panel${n}_bg.svg`, `design/panels/Panel${n}/panel${n}_source.svg`]) {
          const svg = leer(ruta);
          const vb = svg.match(/<svg\b[^>]*\sviewBox="([^"]+)"/)[1].split(/\s+/).map(Number);
          assert.deepEqual(vb, [0, 0, 210, alto], ruta);
        }
        // fuente: todas las capas (layerN y la generada), con la escala delante
        const fuente = leer(`design/panels/Panel${n}/panel${n}_source.svg`);
        const capas = [...fuente.matchAll(/<g\b[^>]*\sid="(?:layer\d+|rotulos-generados)"[^>]*>/g)].map((m) => m[0]);
        assert.ok(capas.length >= 4, `${capas.length} capas`);
        for (const c of capas) {
          const t = c.match(/\stransform="scale\(1,([0-9.]+)\)/);
          assert.ok(t, `capa sin encoger: ${c.replace(/\s+/g, ' ')}`);
          assert.ok(Math.abs(Number(t[1]) - k) < 1e-9, `escala ${t[1]} ≠ ${k}`);
        }
        // publicado: la misma escala, una vez por capa
        const bg = leer(`src/assets/panels/panel${n}_bg.svg`);
        assert.equal(bg.split(`scale(1,${Number(k.toPrecision(10))})`).length - 1, capas.length);
      });

      it('el dibujo encogido cabe en el panel: 760 × 722 deja abajo el margen real', () => {
        const k = pasoEnPanel(bp).celda / 12;
        const fondoDibujo = 760 * k;          // y = 210 del dibujo, en px del panel
        assert.ok(fondoDibujo < altoPanel(id), `${fondoDibujo}`);
        const { y, h } = bp.ui.box;
        assert.ok(y + h < altoPanel(id) - 60, 'la rejilla no llega al borde de abajo');
      });
    });
  }
});
