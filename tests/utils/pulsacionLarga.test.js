/**
 * Pulsación larga (utils/pulsacionLarga.js): con la página parada tras el toque, el reloj
 * vence antes de que lleguen los movimientos del dedo, que vienen tras el primer
 * fotograma. Arrastrar la vista desde un pin abría entonces su menú de colores.
 */
import { describe, it, beforeEach, afterEach, mock } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { pulsacionLarga, FOTOGRAMAS } from '../../src/assets/js/utils/pulsacionLarga.js';

describe('pulsación larga', () => {
  let fotogramas;
  let abierto;
  let anular;
  const fotograma = () => { const f = [...fotogramas.values()]; fotogramas.clear(); f.forEach(g => g()); };

  beforeEach(() => {
    mock.timers.enable({ apis: ['setTimeout'] });
    fotogramas = new Map();
    let n = 0;
    globalThis.requestAnimationFrame = (f) => { fotogramas.set(++n, f); return n; };
    globalThis.cancelAnimationFrame = (id) => fotogramas.delete(id);
    abierto = 0;
    anular = pulsacionLarga(500, () => abierto++);
  });
  afterEach(() => {
    mock.timers.reset();
    delete globalThis.requestAnimationFrame;
    delete globalThis.cancelAnimationFrame;
  });

  it('con el dedo quieto, se cumple unos fotogramas después del plazo, y una sola vez', () => {
    mock.timers.tick(499);
    fotograma();
    assert.equal(abierto, 0);
    mock.timers.tick(1);
    for (let i = 1; i < FOTOGRAMAS; i++) fotograma();
    assert.equal(abierto, 0, 'aún pueden quedar movimientos por llegar');
    for (let i = 0; i < 5; i++) fotograma();
    assert.equal(abierto, 1);
  });

  it('anulada antes del plazo, nada', () => {
    mock.timers.tick(300);
    anular();
    mock.timers.tick(1000);
    for (let i = 0; i < 5; i++) fotograma();
    assert.equal(abierto, 0);
  });

  it('página parada: el movimiento llega con el plazo vencido y todavía la anula', () => {
    mock.timers.tick(700);
    fotograma();                 // los movimientos llegan justo después de este
    anular();
    for (let i = 0; i < 5; i++) fotograma();
    assert.equal(abierto, 0);
  });

  it('los dos menús que se abren manteniendo el dedo en la vista pasan por aquí', () => {
    for (const f of ['largeMatrix', 'pipManager']) {
      const js = readFileSync(new URL(`../../src/assets/js/ui/${f}.js`, import.meta.url), 'utf8');
      assert.match(js, /pulsacionLarga\(LONG_PRESS_DURATION,/, f);
    }
  });
});
