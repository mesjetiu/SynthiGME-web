/**
 * Con el dedo, el cartel de un interruptor se queda unos segundos tras levantarlo, con el valor nuevo;
 * con el ratón, mientras se está encima. Y el voltímetro, uno solo: o el de la lectura o el de su interruptor.
 */
import { describe, it, beforeEach, afterEach, mock } from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import '../mocks/localStorage.mock.js';

const dom = new JSDOM('<!DOCTYPE html><html><body></body></html>');
global.window = dom.window;
global.document = dom.window.document;
global.CustomEvent = dom.window.CustomEvent;
global.requestAnimationFrame = () => 0;
global.cancelAnimationFrame = () => {};

const { Toggle } = await import('../../src/assets/js/ui/toggle.js');
const { Voltmeter } = await import('../../src/assets/js/ui/voltmeter.js');
const { hideAllTooltips } = await import('../../src/assets/js/ui/tooltipManager.js');

const carteles = () => [...document.querySelectorAll('.knob-tooltip.is-visible')].map(t => t.textContent);
function avisa(el, tipo, pointerType, bubbles = true) {
  const ev = new window.Event(tipo, { bubbles });
  Object.assign(ev, { pointerType, pointerId: 1, isPrimary: true });
  el.dispatchEvent(ev);
}
/** Lo que manda el navegador con un toque: el clic llega cuando el dedo ya se ha ido. */
function toca(el, dentroDe = null) {
  avisa(el, 'pointerover', 'touch');
  for (const e of [dentroDe, el]) if (e) avisa(e, 'pointerenter', 'touch', false);
  avisa(el, 'pointerdown', 'touch');
  el.dispatchEvent(new window.Event('touchstart', { bubbles: true }));
  avisa(el, 'pointerup', 'touch');
  for (const e of [el, dentroDe]) if (e) avisa(e, 'pointerleave', 'touch', false);
  el.click();
}

describe('Los carteles al tacto', () => {
  beforeEach(() => { mock.timers.enable({ apis: ['setTimeout'] }); document.body.innerHTML = ''; });
  afterEach(() => { hideAllTooltips(); mock.timers.reset(); });

  const interruptor = (name) => {
    const el = new Toggle({ name, labelA: 'HI', labelB: 'LO' }).createElement();
    document.body.appendChild(el);
    return el;
  };

  it('tras un toque se queda unos segundos, ya con el valor nuevo, y luego se va', () => {
    toca(interruptor('Range'));
    assert.deepEqual(carteles(), ['Range: LO']);
    mock.timers.tick(2900);
    assert.deepEqual(carteles(), ['Range: LO']);
    mock.timers.tick(200);
    assert.deepEqual(carteles(), []);
  });

  it('otro toque empieza la cuenta otra vez', () => {
    const el = interruptor('Range');
    toca(el);
    mock.timers.tick(2000);
    toca(el);
    mock.timers.tick(2000);
    assert.deepEqual(carteles(), ['Range: HI']);
  });

  it('tocar otro mando, tocar fuera o mover la vista lo quita', () => {
    const uno = interruptor('Uno');
    toca(uno);
    toca(interruptor('Dos'));
    assert.deepEqual(carteles(), ['Dos: LO']);
    document.body.dispatchEvent(new window.Event('touchstart', { bubbles: true }));
    assert.deepEqual(carteles(), []);
    toca(uno);
    document.dispatchEvent(new window.CustomEvent('synth:dismissTooltips'));
    assert.deepEqual(carteles(), []);
  });

  it('con el ratón, como siempre: al salir se va', () => {
    const el = interruptor('Range');
    avisa(el, 'pointerenter', 'mouse', false);
    mock.timers.tick(9000);
    assert.deepEqual(carteles(), ['Range: HI']);
    avisa(el, 'pointerleave', 'mouse', false);
    assert.deepEqual(carteles(), []);
  });

  it('el voltímetro: la esfera enseña la lectura, y su interruptor solo el suyo', () => {
    const vm = new Voltmeter({ id: 'vm-tacto', channelIndex: 0 });
    const el = vm.createElement();
    document.body.appendChild(el);
    toca(el);
    assert.equal(carteles().length, 1);
    mock.timers.tick(2900);
    assert.equal(carteles().length, 1);
    toca(vm.toggleEl, el);
    assert.deepEqual(carteles(), ['Mode: CV']);
    mock.timers.tick(3100);
    assert.deepEqual(carteles(), []);
  });
});
