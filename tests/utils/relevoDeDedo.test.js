/** De dos dedos a uno, y por qué borde se estira una ventana: las cuentas, sin DOM. */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { FRANJA_PX, RELEVO_MS, bordeEn, mueveElQueQueda } from '../../src/assets/js/utils/relevoDeDedo.js';

describe('el dedo que queda', () => {
  const relevo = { x: 100, y: 100, t: 1000 };
  it('no mueve nada mientras se suelta el pellizco, por lejos que vaya', () => {
    assert.equal(mueveElQueQueda(relevo, 160, 100, 1000 + RELEVO_MS - 1), false);
  });
  it('ni si no se mueve más que un toque', () => assert.equal(mueveElQueQueda(relevo, 106, 106, 3000), false));
  it('y después sí', () => assert.equal(mueveElQueQueda(relevo, 120, 100, 1000 + RELEVO_MS), true));
});

describe('por qué borde se estira', () => {
  const caja = { left: 0, top: 0, right: 200, bottom: 200 };
  const dentro = FRANJA_PX - 1;
  for (const [borde, x, y] of [['left', dentro, 100], ['right', 200 - dentro, 100], ['top', 100, dentro], ['bottom', 100, 200 - dentro], ['corner', 195, 195], [null, 100, 100], [null, FRANJA_PX, FRANJA_PX]]) {
    it(`en ${x},${y}: ${borde}`, () => assert.equal(bordeEn(caja, x, y), borde));
  }
});
