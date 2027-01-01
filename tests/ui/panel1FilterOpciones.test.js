/** Lo que se pide para un mando de filtro le llega: las opciones pasan una a una, y la que falte se pierde sin avisar. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import '../mocks/localStorage.mock.js';

const { window } = new JSDOM('<!DOCTYPE html><body></body>');
Object.assign(globalThis, { window, document: window.document, CustomEvent: window.CustomEvent, Event: window.Event });
const { Panel1FilterUI } = await import('../../src/assets/js/ui/panel1Filter.js');

test('el dibujo, las cifras y los cables de un filtro llegan a su mando', () => {
  const [getDibujo, getTooltipInfo, cables] = [() => null, () => '', { mirilla: {} }];
  const ui = new Panel1FilterUI({ id: 'prueba', centers: { frequency: { x: 1, y: 1 }, response: { x: 1, y: 2 }, level: { x: 1, y: 3 } }, knobOptions: { frequency: { min: 0, max: 10, initial: 5, getDibujo, getTooltipInfo, cables } } });
  ui.createElement();
  const mando = ui.knobs.frequency;
  assert.equal(mando.getDibujo, getDibujo);
  assert.equal(mando.getTooltipInfo, getTooltipInfo);
  assert.equal(mando.cables, cables);
  assert.equal(ui.knobs.response.cables, null);
});
