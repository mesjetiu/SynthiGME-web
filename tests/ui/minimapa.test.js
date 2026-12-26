/** El minimapa (ui/minimapa.js): se quita y se recuerda, y qué hace un toque y qué un arrastre. En un navegador, design/minimapa/probar.mjs. */
import { describe, it, beforeEach, mock } from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';

const dom = new JSDOM('<!DOCTYPE html><html><body></body></html>', { url: 'http://localhost/', pretendToBeVisual: true });
dom.window.HTMLCanvasElement.prototype.getContext = () => ({ drawImage() {} });
Object.assign(global, { window: dom.window, document: dom.window.document, CustomEvent: dom.window.CustomEvent, localStorage: dom.window.localStorage });
// Un móvil: con el dedo tampoco se va solo
window.matchMedia = () => ({ matches: true, addEventListener() {} });
window.__synthNavLocks = { panLocked: false, zoomLocked: false };

const { AGUANTE_MS, OPCIONES_MINIMAPA, crearMinimapa, getMinimapa, setMinimapa } = await import('../../src/assets/js/ui/minimapa.js');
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
  it('de serie, siempre; se respeta lo guardado, también el sí y el no de antes', async () => {
    const { STORAGE_KEYS } = await import('../../src/assets/js/utils/constants.js');
    assert.equal(STORAGE_KEYS.MINIMAPA, 'synthigme-minimapa');
    assert.deepEqual([...OPCIONES_MINIMAPA], ['siempre', 'movimiento', 'no']);
    const casos = [[null, 'siempre'], ['true', 'siempre'], ['false', 'no'], ['movimiento', 'movimiento'], ['no', 'no'], ['otra cosa', 'siempre']];
    for (const [i, [guardado, sale]] of casos.entries()) {
      if (guardado === null) localStorage.removeItem('synthigme-minimapa'); else localStorage.setItem('synthigme-minimapa', guardado);
      const recien = await import(`../../src/assets/js/ui/minimapa.js?caso=${i}`);
      assert.equal(recien.getMinimapa(), sale, String(guardado));
    }
    localStorage.removeItem('synthigme-minimapa');
  });

  beforeEach(() => {
    idas.length = 0;
    mudanzas.length = 0;
    setMinimapa('siempre');
    mapa.seguir({ ...VISTA });
  });

  it('quitado, no sale; se recuerda, avisa, y al ponerlo vuelve sin mover la vista', () => {
    assert.ok(getMinimapa() === 'siempre' && visible());
    const avisos = [];
    const oir = e => avisos.push(e.detail.opcion);
    document.addEventListener('synth:minimapaChange', oir);
    setMinimapa('no');
    assert.equal(visible(), false);
    assert.equal(localStorage.getItem('synthigme-minimapa'), 'no');
    mapa.seguir({ ...VISTA, x: -1300 });
    assert.equal(visible(), false);
    setMinimapa('siempre');
    assert.equal(visible(), true);
    assert.deepEqual(avisos, ['no', 'siempre']);
    document.removeEventListener('synth:minimapaChange', oir);
  });

  it('siempre: con la vista quieta, sigue; al moverse: se va al rato, y vuelve con la vista', () => {
    mock.timers.enable({ apis: ['setTimeout'] });
    try {
      mapa.seguir({ ...VISTA, x: -1210 });
      mock.timers.tick(AGUANTE_MS * 5);
      assert.equal(visible(), true, 'siempre');
      setMinimapa('movimiento');
      assert.equal(visible(), true, 'al elegirlo, se ve');
      mock.timers.tick(AGUANTE_MS + 1);
      assert.equal(visible(), false, 'quieta, se va');
      mapa.seguir({ ...VISTA, x: -1210 });
      assert.equal(visible(), false, 'pintar sin moverse no lo trae');
      mapa.seguir({ ...VISTA, x: -1220 });
      assert.equal(visible(), true, 'al moverse, vuelve');
    } finally {
      mock.timers.reset();
    }
  });

  it('de lejos se prepara solo, sin verse, para que el primer arrastre no espere por él', async () => {
    const pintados = [];
    window.HTMLCanvasElement.prototype.getContext = () => ({ drawImage: () => pintados.push(1) });
    window.Image = class { decode() { return Promise.resolve(); } };
    setAplanado(0);
    const otro = crearMinimapa({ irA() {}, moverA() {}, escalaDeEncaje: () => 0.5 });
    window.requestIdleCallback = (f) => setTimeout(f, 0);
    otro.seguir({ s: 0.5, x: 0, y: 0, w: 764, h: 324 });
    assert.equal(otro.el.style.width, '', 'en el fotograma, nada');
    await new Promise(r => setTimeout(r, 20));
    setAplanado(1);
    assert.ok(parseFloat(otro.el.style.width) > 0 && pintados.length, 'medido y dibujado');
    assert.ok(otro.el.classList.contains('esta-listo') && !otro.el.classList.contains('es-visible'));
    const hechos = pintados.length;
    otro.seguir({ ...VISTA, w: 764, h: 324 });
    assert.ok(otro.el.classList.contains('es-visible') && pintados.length === hechos, 'al salir no se vuelve a dibujar');
    otro.el.remove();
  });

  it('se quita de encima de lo que brilla en un tutorial, y vuelve cuando ya no lo tapa', async () => {
    const un = () => new Promise(r => setTimeout(r, 0));
    mapa.el.getBoundingClientRect = () => ({ left: 262, top: 255, right: 380, bottom: 358 });
    const luz = document.createElement('div');
    luz.className = 'tutorial-luz';
    luz.innerHTML = '<div class="tutorial-luz__aro"></div>';
    const aro = (x, y) => Object.assign(luz.firstChild.style, { width: '41px', height: '41px', transform: `translate(${x}px, ${y}px)` });
    aro(257, 317); // lo medido de pie en «El azar»: el mando, debajo
    mapa.seguir({ ...VISTA, w: 390, h: 780 });
    assert.ok(visible());
    document.body.append(luz);
    await un();
    assert.equal(visible(), false, 'debajo de él');
    mapa.seguir({ ...VISTA, x: -1230, w: 390, h: 780 });
    assert.equal(visible(), false, 'aunque se mueva la vista');
    aro(60, 317);
    await un();
    assert.equal(visible(), true, 'el paso siguiente brilla en otro sitio');
    aro(300, 300);
    await un();
    assert.equal(visible(), false);
    luz.remove();
    await un();
    assert.equal(visible(), true, 'se acabó el tutorial');
    delete mapa.el.getBoundingClientRect;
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
    setMinimapa('no');
    puntero('pointermove', x + 20, y);
    puntero('pointerup', x + 20, y);
    assert.deepEqual([idas.length, mudanzas.length], [0, 0]);
  });
});
