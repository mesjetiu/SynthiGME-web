/** El minimapa (ui/minimapa.js): se quita y se recuerda, y qué hace un toque y qué un arrastre. En un navegador, design/minimapa/probar.mjs. */
import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';

const dom = new JSDOM('<!DOCTYPE html><html><body></body></html>', { url: 'http://localhost/', pretendToBeVisual: true });
dom.window.HTMLCanvasElement.prototype.getContext = () => ({ drawImage() {} });
Object.assign(global, { window: dom.window, document: dom.window.document, CustomEvent: dom.window.CustomEvent, localStorage: dom.window.localStorage });
window.__synthNavLocks = { panLocked: false, zoomLocked: false };

const { crearMinimapa, getMinimapa, setMinimapa } = await import('../../src/assets/js/ui/minimapa.js');
const { setAplanado, setModoTrabajo, setVistaGeneral } = await import('../../src/assets/js/utils/muebleState.js');
setModoTrabajo('zoom');
setVistaGeneral('mueble');
setAplanado(1);

const VISTA = { s: 2, x: -1200, y: -500, w: 1280, h: 800 };
const idas = [];
const mudanzas = [];
const mapa = crearMinimapa({ irA: p => idas.push(p), moverA: v => mudanzas.push(v), escalaDeEncaje: () => 0.5 });
const visible = () => mapa.el.classList.contains('es-visible');
const puntero = (tipo, x, y, extra = {}) => {
  const ev = new window.MouseEvent(tipo, { clientX: x, clientY: y, bubbles: true, cancelable: true, button: 0 });
  Object.assign(ev, { pointerId: 1, isPrimary: true, pointerType: 'mouse', ...extra });
  mapa.el.dispatchEvent(ev);
};
/** El medio del recuadro, de sus rayas. */
const medio = () => {
  const [x, y, w, h] = mapa.el.querySelector('.minimapa__dentro').style.transform.match(/[\d.]+/g).map(Number);
  return [x + w / 2, y + h / 2];
};

describe('el minimapa', () => {
  beforeEach(() => {
    idas.length = 0;
    mudanzas.length = 0;
    setMinimapa(true);
    mapa.seguir({ ...VISTA });
  });

  it('quitado, no sale; se recuerda, avisa, y al ponerlo vuelve sin mover la vista', () => {
    assert.ok(getMinimapa() && visible());
    const avisos = [];
    const oir = e => avisos.push(e.detail.puesto);
    document.addEventListener('synth:minimapaChange', oir);
    setMinimapa(false);
    assert.equal(visible(), false);
    assert.equal(localStorage.getItem('synthigme-minimapa'), 'false');
    mapa.seguir({ ...VISTA, x: -1300 });
    assert.equal(visible(), false);
    setMinimapa(true);
    assert.equal(visible(), true);
    assert.deepEqual(avisos, [false, true]);
    document.removeEventListener('synth:minimapaChange', oir);
  });

  it('arrastrar el recuadro mueve la vista sin viaje, a lo contrario y con el mismo zoom', () => {
    const [x, y] = medio();
    puntero('pointerdown', x + 2, y);
    puntero('pointermove', x + 3, y);
    assert.equal(mudanzas.length, 0, 'un temblor no es un arrastre');
    puntero('pointermove', x + 12, y);
    puntero('pointerup', x + 12, y);
    assert.equal(mudanzas.length, 1);
    assert.ok(mudanzas[0].offsetX < VISTA.x);
    assert.ok(Math.abs(mudanzas[0].offsetY - VISTA.y) < 0.001);
    assert.deepEqual(idas, [], 'al soltar no viaja');
    puntero('pointermove', x + 30, y);
    assert.equal(mudanzas.length, 1, 'suelto, ya no la mueve');
  });

  it('pulsar fuera viaja al bajar; dentro, al soltar sin haberlo movido', () => {
    puntero('pointerdown', 2, 2);
    assert.equal(idas.length, 1);
    puntero('pointerup', 2, 2);
    assert.equal(idas.length, 1);
    const [x, y] = medio();
    puntero('pointerdown', x, y);
    assert.equal(idas.length, 1);
    puntero('pointerup', x, y);
    assert.equal(idas.length, 2);
    assert.equal(mudanzas.length, 0);
  });

  it('empezado fuera, el recuadro alcanza al puntero a los pocos px, aunque sean pasos cortos', () => {
    puntero('pointerdown', 150, 100);
    for (let k = 1; k <= 14; k++) puntero('pointermove', 150 - 2 * k, 100);
    const v = mudanzas.at(-1);
    mapa.seguir({ ...VISTA, x: v.offsetX, y: v.offsetY });
    puntero('pointerup', 122, 100);
    assert.ok(Math.abs(medio()[0] - 122) < 0.5 && Math.abs(medio()[1] - 100) < 0.5, String(medio()));
  });

  it('si se va a medio arrastre, se suelta; y un segundo dedo no lo coge', () => {
    const [x, y] = medio();
    puntero('pointerdown', x, y);
    puntero('pointermove', x + 20, y, { pointerId: 2 });
    assert.equal(mudanzas.length, 0);
    setMinimapa(false);
    puntero('pointermove', x + 20, y);
    puntero('pointerup', x + 20, y);
    assert.deepEqual([idas.length, mudanzas.length], [0, 0]);
  });
});
