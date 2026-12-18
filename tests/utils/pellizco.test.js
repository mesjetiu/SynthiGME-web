/**
 * El pellizco de la vista general sigue a los dedos a cualquier distancia. Antes no
 * hacía nada con los dedos a menos de 180 px: en un móvil apaisado (324 px de alto),
 * medio pellizco perdido (design/zoom-general/ESTUDIO.md, 18-dic-2026).
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { factorDePellizco, PELLIZCO_MIN_DIST } from '../../src/assets/js/utils/pellizco.js';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
/** Lo que amplía un pellizco entero, de una distancia a otra en `n` pasos. */
const pellizco = (de, a, n = 30) => {
  let k = 1;
  let antes = de;
  for (let i = 1; i <= n; i++) { const d = de + ((a - de) * i) / n; k *= factorDePellizco(antes, d); antes = d; }
  return k;
};

describe('Pellizco de la vista general', () => {
  it('de 90 a 180 px amplía al doble: lo que se separan los dedos', () => {
    assert.ok(Math.abs(pellizco(90, 180) - 2) < 1e-9);
    assert.ok(Math.abs(pellizco(180, 90) - 0.5) < 1e-9);
    assert.ok(PELLIZCO_MIN_DIST <= 60);
  });

  it('muy juntos se amortigua, pero siempre amplía, sin saltos', () => {
    let antes = 20;
    for (let d = 22; d <= 80; d += 2) {
      const f = factorDePellizco(antes, d);
      assert.ok(f > 1.01 && f < 1.05, `${antes}→${d}: ${f}`);
      antes = d;
    }
    assert.ok(pellizco(20, 60) < 3);
  });

  it('la navegación usa esta cuenta, con el tope por paso de siempre', () => {
    const nav = readFileSync(path.join(RAIZ, 'src/assets/js/navigation/viewportNavigation.js'), 'utf8');
    assert.match(nav, /const zoomFactor = factorDePellizco\(lastDist, dist\);/);
    assert.match(nav, /const MAX_ZOOM_DELTA = 0\.12;/);
    assert.doesNotMatch(nav, /MIN_DIST_FOR_STABLE_RATIO/);
  });
});
