/** Ajustes → Manejo → «Pines con un solo toque»: de serie, el primer toque solo dice qué une el pin. */
import { it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';

const dom = new JSDOM('<!DOCTYPE html><body></body>', { pretendToBeVisual: true, url: 'http://localhost/' });
for (const k of ['window', 'document', 'CustomEvent', 'HTMLElement', 'MutationObserver', 'localStorage', 'getComputedStyle']) global[k] = k === 'window' ? dom.window : dom.window[k];
dom.window.matchMedia = () => ({ matches: false });
const { MatrixTooltip } = await import('../../src/assets/js/ui/matrixTooltip.js');
const { STORAGE_KEYS } = await import('../../src/assets/js/utils/constants.js');

let pin, clics;
beforeEach(() => {
  localStorage.clear();
  document.body.innerHTML = '<table><tr><td><button class="pin-btn" data-row="0" data-col="0"></button></td></tr></table>';
  const table = document.querySelector('table');
  new MatrixTooltip().attachToMatrix(table, { sourceMap: new Map([[0, { kind: 'echo' }]]), destMap: new Map([[0, { kind: 'reverbInput' }]]) });
  pin = table.querySelector('button');
  clics = 0;
  table.addEventListener('click', () => clics++);
});
/** Lo que hace el navegador: tras el dedo, un clic, salvo que alguien lo haya impedido. */
function toque() {
  const dedo = { clientX: 5, clientY: 5 };
  const suceso = (tipo, touches) => {
    const ev = new window.Event(tipo, { bubbles: true, cancelable: true });
    Object.defineProperties(ev, { touches: { value: touches }, changedTouches: { value: [dedo] } });
    return pin.dispatchEvent(ev);
  };
  suceso('touchstart', [dedo]);
  if (suceso('touchend', [])) pin.click();
}

it('de serie, el segundo toque es el que pone', () => {
  toque();
  assert.equal(clics, 0);
  assert.ok(document.querySelector('.matrix-tooltip.is-visible'));
  toque();
  assert.equal(clics, 1);
});

it('con el ajuste, el primero ya lo pone, y también dice qué une', () => {
  localStorage.setItem(STORAGE_KEYS.SINGLE_TAP_PINS, 'true');
  toque();
  assert.equal(clics, 1);
  assert.ok(document.querySelector('.matrix-tooltip.is-visible'));
});

it('un toque que cayó cuando su panel aún no oía llega solo como clic, y cuenta igual: el primero no lo pone', () => {
  const soloClic = () => {
    const ev = new window.MouseEvent('click', { bubbles: true, cancelable: true });
    Object.defineProperty(ev, 'pointerType', { value: 'touch' });
    pin.dispatchEvent(ev);
  };
  soloClic();
  assert.equal(clics, 0);
  assert.ok(document.querySelector('.matrix-tooltip.is-visible'));
  soloClic();
  assert.equal(clics, 1);
});

/** Un clic del navegador, con su cuenta (1, el primero; 2, el segundo de uno doble). */
const clic = (detail) => pin.dispatchEvent(new window.MouseEvent('click', { bubbles: true, cancelable: true, detail }));
const doble = () => pin.dispatchEvent(new window.MouseEvent('dblclick', { bubbles: true, cancelable: true, detail: 2 }));

it('los dos toques seguidos, que el navegador toma además por un doble clic, ponen el pin y no lo quitan', () => {
  toque();
  toque();
  doble();
  assert.equal(clics, 1);
  // Y otra vez, ya puesto: los dos llegan como clic, y el doble cuenta como uno
  clic(1);
  clic(2);
  doble();
  assert.equal(clics % 2, 0, 'quitado');
});

it('con el ratón, un doble clic cambia el pin una vez, aunque acabe de haber otro clic', () => {
  clic(1);
  clic(2);
  doble();
  assert.equal(clics, 3);
  clic(1);
  assert.equal(clics, 4);
  clic(1);
  clic(2);
  doble();
  assert.equal(clics, 7);
});
