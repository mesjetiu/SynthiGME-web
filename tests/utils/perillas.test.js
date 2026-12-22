/**
 * Qué perilla es la que se ha tocado: la usan el menú de reiniciar y MIDI Learn.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { perillaDe } from '../../src/assets/js/utils/perillas.js';

describe('perillaDe', () => {
  const colour = { n: 'colour' };
  const level = { n: 'level' };

  it('por clave, aunque el menú no sepa la posición (-1)', () => {
    assert.equal(perillaDe({ knobs: { colour, level } }, 'level', -1), level);
  });

  it('por posición, en listas y en mapeos sin clave', () => {
    assert.equal(perillaDe({ knobs: [colour, level] }, 'channel2', 1), level);
    assert.equal(perillaDe({ knobs: { colour, level } }, null, 0), colour);
  });

  it('null si no existe, si el módulo no tiene perillas o no hay módulo', () => {
    assert.equal(perillaDe({ knobs: { colour } }, 'otra', -1), null);
    assert.equal(perillaDe({ knobs: { colour } }, 'toString', -1), null);
    assert.equal(perillaDe({}, 'level', 0), null);
    assert.equal(perillaDe(null, 'level', 0), null);
  });
});
