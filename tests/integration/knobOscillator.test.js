/**
 * Los mandos de un oscilador, con sus opciones de verdad (getPanelKnobOptions):
 * lo que dicen sus tooltips y cómo se arrastra el de frecuencia.
 */
import { describe, it, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';

const dom = new JSDOM('<!DOCTYPE html><html><body></body></html>', { url: 'http://localhost/' });
global.window = dom.window;
global.document = dom.window.document;
global.localStorage = dom.window.localStorage;
global.CustomEvent = dom.window.CustomEvent;
global.requestAnimationFrame = (cb) => setTimeout(cb, 0);
global.cancelAnimationFrame = (id) => clearTimeout(id);

const { oscillatorConfig } = await import('../../src/assets/js/configs/index.js');
const { getPanelKnobOptions } = await import('../../src/assets/js/panelRouting.js');
const { Knob } = await import('../../src/assets/js/ui/knob.js');

const app = (extra = {}) => ({
  _getOscConfig: () => oscillatorConfig.defaults,
  _hasOscillatorFreqCV: () => false,
  _hasOscillatorPWMCV: () => false,
  _oscillatorUIs: {},
  ...extra
});
const [PULSO, ANCHO, SENO, , TRIANGULO, SIERRA, FRECUENCIA] = [0, 1, 2, 3, 4, 5, 6];
const dice = (mando, valor, extra) => getPanelKnobOptions(3, 0, app(extra))[mando].getTooltipInfo(valor, valor);

describe('Tooltips de los mandos de un oscilador', () => {
  it('frecuencia: tensión del potenciómetro y Hz', () => {
    assert.equal(dice(FRECUENCIA, 6), '2.400 V · 250.00 Hz');
    assert.equal(dice(FRECUENCIA, 8), '7.200 V · 2.30 kHz');
    assert.match(dice(FRECUENCIA, 6, { _oscillatorUIs: { 'panel3-osc-1': { rangeState: 'lo' } } }), /0\.68 Hz/);
    assert.match(dice(FRECUENCIA, 6, { _hasOscillatorFreqCV: () => true }), /\+ CV$/);
  });

  it('niveles: los voltios de cada onda, con el mando logarítmico', () => {
    assert.match(dice(SENO, 1), /^7\.18 Vp-p · ×1\.00/);
    assert.match(dice(SIERRA, 1), /^8\.00 Vp-p/);
    assert.match(dice(TRIANGULO, 1), /^9\.67 Vp-p/);
    assert.match(dice(PULSO, 1), /^8\.18 Vp-p/);
    assert.match(dice(SIERRA, 0.5), /^0\.73 Vp-p · ×0\.09/);
  });

  it('ancho: el ciclo de verdad, que se acaba antes que el recorrido', () => {
    assert.match(dice(ANCHO, 0.55), /Duty: 50%/);
    assert.match(dice(ANCHO, 0.2), /Duty: 0%/);
    assert.match(dice(ANCHO, 0.9), /Duty: 100%/);
  });
});

describe('Mando de frecuencia en pantalla', () => {
  let knobEl;

  beforeEach(() => {
    knobEl = document.createElement('div');
    knobEl.className = 'knob';
    knobEl.innerHTML = '<div class="knob-inner"></div>';
    document.body.appendChild(knobEl);
  });

  afterEach(() => { document.body.innerHTML = ''; });

  it('arranca en el 6, con tres decimales y milésimas de dial por píxel', () => {
    const knob = new Knob(knobEl, getPanelKnobOptions(3, 0, app())[FRECUENCIA]);
    assert.equal(knob.value, 6);
    assert.equal(knob._formatScaleValue(), '6.000');
    assert.equal((knob.max - knob.min) / knob.pixelsForFullRange, 0.001);
    assert.match(knob._generateTooltipContent(), /250\.00 Hz/);
  });
});
