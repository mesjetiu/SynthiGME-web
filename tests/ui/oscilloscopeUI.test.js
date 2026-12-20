/**
 * Los mandos del Gould OS300 en el panel 2 (ui/oscilloscopeUI.js y sus botones
 * y deslizantes, ui/gouldControls.js).
 */

import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';

const dom = new JSDOM('<!DOCTYPE html><body></body>');
global.window = dom.window;
global.document = dom.window.document;
global.CustomEvent = dom.window.CustomEvent;
global.Path2D = class { moveTo() {} lineTo() {} };
const context = { clearRect() {}, fillRect() {}, stroke() {} };
dom.window.HTMLCanvasElement.prototype.getContext = () => context;
global.requestAnimationFrame = (cb) => setTimeout(cb, 0);
global.cancelAnimationFrame = (id) => clearTimeout(id);
await import('../mocks/localStorage.mock.js');

const { createOscilloscopeUI, formatScale } = await import('../../src/assets/js/ui/oscilloscopeUI.js');
const { OscilloscopeModule } = await import('../../src/assets/js/modules/oscilloscope.js');
const { initialControls, oscilloscopeControls } = await import('../../src/assets/js/modules/oscilloscopeModel.js');
const { default: panel2 } = await import('../../src/assets/js/panelBlueprints/panel2.blueprint.js');

const layout = panel2.layout.oscilloscope;
let module, ui, changes;

beforeEach(() => {
  module = new OscilloscopeModule({ audioCtx: null });
  changes = [];
  ui = createOscilloscopeUI(layout, module, (key, value) => changes.push([key, value]));
});
const click = (el, options = {}) => el.dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true, detail: 1, ...options }));

describe('createOscilloscopeUI', () => {
  it('cada mando del aparato tiene el suyo, en su valor de partida', () => {
    assert.deepEqual(Object.keys(ui.controls).sort(), Object.keys(oscilloscopeControls).sort());
    for (const [key, value] of Object.entries(initialControls())) {
      const control = ui.controls[key];
      assert.equal(control.getValue(), value, key);
      assert.deepEqual([control.min, control.max], [oscilloscopeControls[key].min, oscilloscopeControls[key].max], key);
    }
  });

  it('el mando mueve el módulo y avisa hacia fuera (OSC)', () => {
    ui.controls.voltsCh1.setValue(5);
    ui.controls.magnifier.setValue(1);
    ui.controls.couplingCh2.setValue(0);
    assert.equal(module.controls.voltsCh1, 5);
    assert.equal(module.controls.magnifier, 1);
    assert.equal(module.controls.couplingCh2, 0);
    assert.deepEqual(changes, [['voltsCh1', 5], ['magnifier', 1], ['couplingCh2', 0]]);
  });

  it('un patch pone los mandos, y con ellos el módulo; lo que no conoce lo deja', () => {
    ui.deserialize({ mode: 0, varSweep: 2.5, slope: 1, timeScale: 3 });
    assert.deepEqual(ui.serialize(), { ...initialControls(), mode: 0, varSweep: 2.5, slope: 1 });
    ui.deserialize(undefined);
    ui.deserialize(initialControls());
    assert.deepEqual(module.controls, initialControls());
  });

  it('la luz roja va con INTENSITY, que lleva el interruptor', () => {
    const led = ui.element.querySelector('.gould-led');
    assert.ok(led.classList.contains('is-on'));
    ui.controls.intensity.setValue(0);
    assert.ok(!led.classList.contains('is-on'));
  });

  it('cada mando avisa de que el dibujo del tubo ha cambiado', () => {
    const before = ui.display.canvas.dataset.drawing;
    ui.controls.positionCh1.setValue(1);
    assert.notEqual(ui.display.canvas.dataset.drawing, before);
  });

  it('el menú y MIDI learn saben qué mando es cada uno', () => {
    const named = [...ui.element.querySelectorAll('[data-knob], [data-switch-name]')]
      .map((el) => el.dataset.knob || el.dataset.switchName);
    assert.deepEqual(named.sort(), Object.keys(oscilloscopeControls).sort());
    for (const control of Object.values(ui.controls)) assert.ok(control.rootEl);
  });
});

describe('botones', () => {
  it('se quedan metidos y salen al volver a tocarlos', () => {
    const { element } = ui.controls.invert;
    click(element);
    assert.equal(module.controls.invert, 1);
    assert.ok(element.classList.contains('is-in'));
    assert.equal(element.getAttribute('aria-pressed'), 'true');
    assert.equal(element.getAttribute('aria-label'), 'CH2 Inv: On');
    click(element);
    assert.equal(module.controls.invert, 0);
  });

  it('como interruptores de MIDI: b, metido', () => {
    ui.controls.slope.setState('b');
    assert.equal(module.controls.slope, 1);
    ui.controls.slope.setState('a');
    assert.equal(module.controls.slope, 0);
  });
});

describe('deslizantes AC · Gnd · DC', () => {
  it('van a donde se toca, y con las flechas', () => {
    const { element } = ui.controls.couplingCh1;
    element.getBoundingClientRect = () => ({ left: 100, width: 60 });
    click(element, { clientX: 110 });
    assert.equal(module.controls.couplingCh1, 0);
    click(element, { clientX: 130 });
    assert.equal(module.controls.couplingCh1, 1);
    element.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key: 'ArrowRight' }));
    element.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key: 'ArrowRight' }));
    assert.equal(module.controls.couplingCh1, 2);
    assert.equal(element.dataset.value, '2');
  });
});

describe('formatScale', () => {
  it('con los prefijos del aparato', () => {
    assert.deepEqual(
      [[10, 'V'], [0.005, 'V'], [0.5, 'V'], [0.002, 's'], [0.5e-6, 's']].map(([v, u]) => formatScale(v, u)),
      ['10 V', '5 mV', '500 mV', '2 ms', '0.5 µs']
    );
  });
});
