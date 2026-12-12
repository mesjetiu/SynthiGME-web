/**
 * Mínimos de fps por navegador de `npm run perf:ui -- --comprobar`.
 *
 * Fija el paso 4 del plan «Firefox fluido» (ESTRATEGIA-PLATAFORMAS.md): Firefox entra en la
 * medida automática con su propio mínimo, para que la mejora de la matriz ligera y de los fondos
 * como imagen no se pierda sin que nadie lo note. La medida en sí necesita navegador y no va en
 * npm test; aquí se fija que exista, que mida los dos navegadores y la PiP de la matriz, y que la
 * comprobación falle cuando debe.
 */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { MINIMOS, comprobarMinimos } from '../../scripts/perf/minimos.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const medidor = readFileSync(path.join(ROOT, 'scripts/perf/measure-ui.mjs'), 'utf8');

describe('Mínimos de rendimiento por navegador', () => {
  it('hay mínimo para Chromium y para Firefox, en la PiP del panel 1 y de la matriz', () => {
    for (const nav of ['chromium', 'firefox']) {
      for (const esc of ['pip-pan-panel-1', 'pip-zoom-panel-1', 'pip-pan-panel-5', 'pip-zoom-panel-5']) {
        assert.ok(MINIMOS[nav]?.[esc] > 0, `${nav} · ${esc}`);
      }
    }
  });

  it('los mínimos son fps posibles (entre 1 y 60)', () => {
    for (const tabla of Object.values(MINIMOS)) {
      for (const v of Object.values(tabla)) assert.ok(v >= 1 && v <= 60, String(v));
    }
  });

  it('measure-ui.mjs mide Firefox, los escenarios de la matriz y usa los mínimos con --comprobar', () => {
    assert.match(medidor, /import \{ chromium, firefox \} from 'playwright'/);
    assert.match(medidor, /from '\.\/minimos\.mjs'/);
    assert.match(medidor, /--comprobar/);
    assert.match(medidor, /pip-\$\{mode\}-panel-5/);
    // cada escenario con mínimo existe en el medidor
    for (const tabla of Object.values(MINIMOS)) {
      for (const esc of Object.keys(tabla)) {
        const existe = medidor.includes(`'${esc}'`) || (esc.endsWith('-panel-5') && medidor.includes('pip-${mode}-panel-5'));
        assert.ok(existe, `el medidor no tiene el escenario ${esc}`);
      }
    }
  });

  describe('comprobarMinimos', () => {
    const minimos = { firefox: { a: 30, b: 25 } };

    it('nada que decir si todo llega', () => {
      assert.deepEqual(comprobarMinimos('firefox', { a: 30, b: 40 }, minimos), []);
    });

    it('señala el escenario que se queda corto', () => {
      assert.deepEqual(comprobarMinimos('firefox', { a: 29.9, b: 40 }, minimos),
        [{ escenario: 'a', fps: 29.9, minimo: 30 }]);
    });

    it('un escenario sin medir cuenta como fallo', () => {
      assert.deepEqual(comprobarMinimos('firefox', { a: 50 }, minimos),
        [{ escenario: 'b', fps: null, minimo: 25 }]);
      assert.deepEqual(comprobarMinimos('firefox', { a: 50, b: NaN }, minimos),
        [{ escenario: 'b', fps: null, minimo: 25 }]);
    });

    it('un navegador sin tabla no se comprueba', () => {
      assert.deepEqual(comprobarMinimos('webkit', {}, minimos), []);
    });
  });
});
