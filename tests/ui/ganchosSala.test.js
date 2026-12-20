/**
 * Lo que los mandos y la matriz ofrecen a la sala: moverse desde fuera sin que
 * parezca un gesto de aquí, y poner o quitar un solo pin.
 */
import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';

const dom = new JSDOM('<!DOCTYPE html><html><body></body></html>', { pretendToBeVisual: true });
global.window = dom.window;
global.document = dom.window.document;
global.CustomEvent = dom.window.CustomEvent;
global.HTMLElement = dom.window.HTMLElement;
global.MutationObserver = dom.window.MutationObserver;
global.getComputedStyle = dom.window.getComputedStyle;
global.requestAnimationFrame = (fn) => setTimeout(fn, 0);
global.cancelAnimationFrame = (id) => clearTimeout(id);
global.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };

const { SGME_Oscillator } = await import('../../src/assets/js/ui/sgmeOscillator.js');

describe('setValue con avisar: false', () => {
  let gestos, valores, ui;
  beforeEach(() => {
    gestos = 0; valores = []; document.body.innerHTML = '';
    ui = new SGME_Oscillator({ id: 'panel3-osc-1', knobOptions: Array.from({ length: 7 }, () => ({ min: 0, max: 1, initial: 0, onChange: v => valores.push(v) })), onRangeChange: r => valores.push(r) });
    document.body.appendChild(ui.createElement());
    document.addEventListener('synth:userInteraction', () => { gestos++; }, { once: true });
    valores.length = 0;
  });

  it('mueve el mando y cambia el audio sin contar como gesto', () => {
    ui.knobs[0].setValue(0.5, { avisar: false });
    assert.equal(ui.knobs[0].getValue(), 0.5);
    assert.deepEqual(valores, [0.5]);
    assert.equal(gestos, 0);
    ui.knobs[0].setValue(0.6);
    assert.equal(gestos, 1, 'por defecto sigue contando');
  });

  it('cargar un patch que solo cambia HI/LO recalcula la frecuencia', () => {
    ui.deserialize({ knobs: ui.knobs.map(k => k.getValue()), rangeState: 'lo' });
    assert.deepEqual(valores, ['lo']);
    ui.deserialize({ knobs: ui.knobs.map(k => k.getValue()), rangeState: 'lo' });
    assert.deepEqual(valores, ['lo'], 'y si no cambia, no');
  });

  it('ponerRango no repite el que ya está ni acepta otro', () => {
    ui.ponerRango('hi');
    ui.ponerRango('x');
    assert.deepEqual(valores, []);
    ui.ponerRango('lo');
    assert.deepEqual(valores, ['lo']);
    assert.equal(gestos, 0);
  });
});
