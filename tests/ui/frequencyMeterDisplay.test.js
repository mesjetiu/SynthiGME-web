/**
 * Tests para ui/frequencyMeterDisplay.js — las ocho cifras del frecuencímetro
 *
 * El punto, los ceros apagados y el desbordamiento como los maneja el contador
 * (ICM7216), y que no toque el DOM si la lectura no cambia.
 */

import { describe, it, beforeEach, mock } from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';

const dom = new JSDOM('<!doctype html><body></body>');
globalThis.document = dom.window.document;

const { FrequencyMeterDisplay, digitsFor, textFor, DIGIT_SEGMENTS } =
  await import('../../src/assets/js/ui/frequencyMeterDisplay.js');

const read = (count, dp, overflow = false) => textFor(digitsFor({ count, overflow }, dp));

describe('frequencyMeterDisplay — formato', () => {
  it('440 Hz en kHz con cada RANGE', () => {
    assert.equal(read(4, 2), '0.4');
    assert.equal(read(44, 3), '0.44');
    assert.equal(read(440, 4), '0.440');
    assert.equal(read(4400, 5), '0.4400');
  });

  it('a cero: los ceros de la izquierda del punto se apagan, los de la derecha no', () => {
    assert.equal(read(0, 3), '0.00');
    const cells = digitsFor({ count: 0 }, 3);
    assert.deepEqual(cells.slice(0, 5).map(c => c.digit), [null, null, null, null, null]);
    assert.deepEqual(cells.slice(5).map(c => c.digit), [0, 0, 0]);
  });

  it('la autoprueba: 10000.0, 10000.00 y 10000.000 kHz', () => {
    assert.equal(read(100000, 2), '10000.0');
    assert.equal(read(1000000, 3), '10000.00');
    assert.equal(read(10000000, 4), '10000.000');
  });

  it('desbordado: punto en la primera cifra y todos los ceros encendidos', () => {
    const cells = digitsFor({ count: 0, overflow: true }, 5);
    assert.ok(cells.every(c => c.digit === 0));
    assert.deepEqual(cells.map(c => c.point), [true, false, false, true, false, false, false, false]);
  });

  it('ocho cifras llenas', () => {
    assert.equal(read(99999999, 2), '9999999.9');
    assert.equal(read(12345678, 1), '12345678');
  });
});

describe('FrequencyMeterDisplay — dibujo', () => {
  let display;
  beforeEach(() => { display = new FrequencyMeterDisplay(); });

  const lit = (i) => Object.entries(display._cells[i].segments)
    .filter(([, el]) => el.classList.contains('is-on')).map(([n]) => n).join('');

  it('ocho cifras de siete segmentos y punto', () => {
    assert.equal(display._cells.length, 8);
    assert.equal(display.element.querySelectorAll('.freq-meter-display__seg').length, 64);
  });

  it('enciende los segmentos de cada cifra y lo dice en aria-label', () => {
    display.show({ count: 6729 }, 3);
    assert.equal(lit(3), '');
    assert.equal(lit(4), DIGIT_SEGMENTS[6]);
    assert.equal(lit(5), `${DIGIT_SEGMENTS[7]}point`);
    assert.equal(lit(6), DIGIT_SEGMENTS[2]);
    assert.equal(display.text, '67.29');
    assert.equal(display.element.getAttribute('aria-label'), '67.29');
  });

  it('con la misma lectura no hay ni una mutación', async () => {
    display.show({ count: 440 }, 4);
    const seen = [];
    const obs = new dom.window.MutationObserver(m => seen.push(...m));
    obs.observe(display.element, { attributes: true, childList: true, subtree: true });
    display.show({ count: 440 }, 4);
    display.show({ count: 440, overflow: false }, 4);
    seen.push(...obs.takeRecords());
    assert.equal(seen.length, 0);
    display.show({ count: 441 }, 4);
    // Del 0 al 1 solo cambian a, d, e, f (y el texto accesible)
    assert.equal(obs.takeRecords().filter(m => m.attributeName === 'class').length, 4);
    obs.disconnect();
  });

  it('con el mueble entero a la vista, una cifra cada 2 s, y acaba en la última', () => {
    mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 1000000 });
    try {
      const d = new FrequencyMeterDisplay({ overviewRefreshMs: 2000 });
      const panel = document.createElement('div');
      panel.className = 'panel en-lienzo';
      panel.appendChild(d.element);
      d.show({ count: 1 }, 1);
      d.show({ count: 2 }, 1);
      mock.timers.tick(1900);
      assert.equal(d.text, '0');
      mock.timers.tick(200);
      assert.equal(d.text, '2');
      d.show({ count: 2 }, 2);
      assert.equal(d.text, '0.2', 'al girar un mando, en el acto');
      d.show({ count: 2 }, 1);
      panel.classList.remove('en-lienzo');
      d.show({ count: 3 }, 1);
      assert.equal(d.text, '3', 'de cerca, en el acto');
    } finally {
      mock.timers.reset();
    }
  });
});
