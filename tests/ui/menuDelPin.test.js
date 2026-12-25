/** El dedo quieto en un pin: sale su menú de colores, solo ese, y entero en la pantalla. */
import { describe, it, before } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';

const dom = new JSDOM('<!DOCTYPE html><body><div id="viewportOuter"><section class="panel" id="panel-5"><i></i><table class="matrix"></table></section></div></body>', { pretendToBeVisual: true, url: 'http://localhost/' });
for (const k of ['window', 'document', 'CustomEvent', 'Event', 'KeyboardEvent', 'Element', 'HTMLElement', 'SVGElement', 'Node', 'MutationObserver', 'localStorage', 'getComputedStyle']) global[k] = k === 'window' ? dom.window : dom.window[k];
global.requestAnimationFrame = (f) => setTimeout(f, 0);
global.cancelAnimationFrame = (id) => clearTimeout(id);
window.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} });
const { LargeMatrix } = await import('../../src/assets/js/ui/largeMatrix.js');
const { getPinColorMenu } = await import('../../src/assets/js/ui/pinColorMenu.js');
const { initPipManager } = await import('../../src/assets/js/ui/pipManager.js');
const espera = (ms) => new Promise(r => setTimeout(r, ms));

describe('El menú de un pin, al tacto', () => {
  let capa;
  before(() => {
    const mapa = () => new Map([[0, {}], [1, {}], [2, {}]]);
    new LargeMatrix(document.querySelector('table'), {
      rows: 3, cols: 3, box: { x: 0, y: 0, w: 36, h: 36 }, sourceMap: mapa(), destMap: mapa(), panelId: 'panel-5', defaultPinColor: 'WHITE', onToggle: () => true
    }).build();
    capa = document.querySelector('.matrix-pines');
    initPipManager();
  });

  const dedo = (el, tipo, touches) => {
    const ev = new window.Event(tipo, { bubbles: true, cancelable: true });
    const punto = { clientX: 18, clientY: 18 };
    Object.defineProperties(ev, { touches: { value: touches ? [punto] : [] }, changedTouches: { value: [punto] }, offsetX: { value: 18 }, offsetY: { value: 18 }, pointerType: { value: 'touch' } });
    el.dispatchEvent(ev);
    return ev;
  };
  const abiertos = () => [!!document.querySelector('.pin-color-menu.is-visible'), !!document.querySelector('.pip-context-menu')];

  it('en el panel, el del panel; en un pin, solo el de colores', async () => {
    const panel = document.querySelector('.panel i');
    dedo(panel, 'touchstart', true);
    await espera(650);
    assert.deepEqual(abiertos(), [false, true]);
    dedo(panel, 'touchend');
    document.querySelector('.pip-context-menu').remove();

    dedo(capa, 'pointerdown', true); // el que precede siempre al toque: trae el punto
    dedo(capa, 'touchstart', true);
    await espera(650);
    assert.deepEqual(abiertos(), [true, false]);
    assert.equal(dedo(capa, 'touchend').defaultPrevented, true, 'el clic que vendría detrás lo cerraría');
  });

  it('se coloca por lo que mide de verdad, no por lo encogido que sale', async () => {
    const menu = getPinColorMenu();
    [window.innerWidth, window.innerHeight] = [390, 780];
    Object.defineProperties(menu.element, { offsetWidth: { value: 200 }, offsetHeight: { value: 500 } });
    menu.element.getBoundingClientRect = () => ({ left: 300, top: 400, right: 490, bottom: 875, width: 190, height: 475 });
    menu.show(300, 400, null, { context: 'audio', isActive: false, onSelect() {} });
    await espera(20);
    assert.deepEqual([menu.element.style.left, menu.element.style.top], ['182px', '272px']);
    menu.hide();
  });

  it('en una pantalla baja, en dos columnas y sin salirse', () => {
    const css = readFileSync(new URL('../../src/assets/css/main.css', import.meta.url), 'utf8');
    const de = css.indexOf('@media (max-height: 580px) {\n  .pin-color-menu {');
    assert.ok(de > css.indexOf('\n.pin-color-menu__sections {'), 'después de lo que cambia');
    assert.match(css.slice(de, de + 500), /max-height: calc\(100dvh - 16px - var\(--libre-top\) - var\(--libre-bottom\)\);\n\s+overflow-y: auto;[\s\S]*columns: 2;/);
  });
});
