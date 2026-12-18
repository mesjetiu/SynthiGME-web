/**
 * Un dedo en un pin de la vista general del modo zoom: hasta saber si es un toque o un
 * arrastre de la vista, la matriz no toca la página. Poner el pin como elemento e iluminar
 * sus cabeceras repinta el panel, y la vista tardaba unos 200 ms más en seguir al dedo
 * (design/zoom-general/ESTUDIO.md, «El tirón del arranque»).
 */
import { describe, it, beforeEach, afterEach, mock } from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';

const dom = new JSDOM('<!DOCTYPE html><html><body></body></html>', { pretendToBeVisual: true });
for (const k of ['window', 'document', 'CustomEvent', 'HTMLElement', 'MutationObserver', 'getComputedStyle']) {
  global[k] = k === 'window' ? dom.window : dom.window[k];
}
global.requestAnimationFrame = (fn) => setTimeout(fn, 0);
global.cancelAnimationFrame = (id) => clearTimeout(id);
global.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };

const { LargeMatrix } = await import('../../src/assets/js/ui/largeMatrix.js');
const { ponerArbitro } = await import('../../src/assets/js/utils/mandosAlTacto.js');

const CELDA = 12;
const tic = () => Promise.resolve().then(() => {}).then(() => {});

describe('un dedo en un pin de la vista general', () => {
  let m, capa, luces, cambios, observador;

  beforeEach(() => {
    document.body.innerHTML = '<div id="viewportInner"><div class="matrix-container"><table class="matrix"></table></div></div>';
    const mapa = () => new Map([[0, {}], [1, {}], [2, {}]]);
    m = new LargeMatrix(document.querySelector('table'), {
      rows: 3, cols: 3, box: { x: 0, y: 0, w: 36, h: 36 }, sourceMap: mapa(), destMap: mapa(),
      panelId: 'panel-5', defaultPinColor: 'WHITE', onToggle: () => true
    });
    m.build();
    capa = document.querySelector('.matrix-pines');
    luces = [];
    m.alCambiarSonda = (pin) => luces.push(pin);
    ponerArbitro(() => true);
    cambios = 0;
    observador = new window.MutationObserver(l => { cambios += l.length; });
    observador.observe(capa, { childList: true, subtree: true });
  });
  afterEach(() => {
    observador.disconnect();
    dedo('pointercancel', 0, 0);
    ponerArbitro(() => false);
    mock.timers.reset();
  });

  /** Un dedo en el centro de una celda, corrido `dx` px. */
  function dedo(tipo, r, c, dx = 0, pointerType = 'touch') {
    const ev = new window.MouseEvent(tipo, { bubbles: true, clientX: c * CELDA + 6 + dx, clientY: r * CELDA + 6 });
    Object.defineProperties(ev, { pointerType: { value: pointerType }, pointerId: { value: 7 }, isPrimary: { value: true },
      offsetX: { value: c * CELDA + 6 + dx }, offsetY: { value: r * CELDA + 6 } });
    capa.dispatchEvent(ev);
  }
  const apoyarTouch = (r, c) => {
    const ev = new window.Event('touchstart', { bubbles: true });
    Object.defineProperty(ev, 'touches', { value: [{ clientX: c * CELDA + 6, clientY: r * CELDA + 6 }] });
    capa.dispatchEvent(ev);
  };
  const enPagina = () => [...capa.querySelectorAll('.pin-btn')].map(b => `${b.dataset.row}:${b.dataset.col}`);

  it('al apoyarse no cambia nada; al levantarse, si es un toque, el pin y su luz', async () => {
    dedo('pointerdown', 1, 2);
    apoyarTouch(1, 2);
    await tic();
    assert.deepEqual([cambios, enPagina(), luces], [0, [], []]);
    dedo('pointerup', 1, 2, 4);
    await tic();
    assert.deepEqual([enPagina(), luces], [['1:2'], [{ r: 1, c: 2 }]]);
  });

  it('si era un arrastre, la página no se toca en ningún momento', async () => {
    dedo('pointerdown', 1, 0);
    await tic();
    dedo('pointerup', 1, 0, 20);
    await tic();
    assert.deepEqual([cambios, enPagina(), luces.filter(Boolean), m.pinesCreados], [0, [], [], 0]);
  });

  it('la luz de un pin tocado antes se apaga al arrastrar desde otro', async () => {
    dedo('pointerdown', 0, 0);
    dedo('pointerup', 0, 0);
    dedo('pointerdown', 2, 2);
    dedo('pointerup', 2, 2, 20);
    await tic();
    assert.equal(luces.at(-1), null);
    assert.deepEqual(enPagina(), []);
  });

  it('un pin que se conecta mientras tanto no se pierde', async () => {
    dedo('pointerdown', 1, 1);
    m.getPinElement(1, 1).classList.add('active');
    dedo('pointerup', 1, 1, 20);
    await tic();
    assert.deepEqual(enPagina(), ['1:1']);
  });

  it('con la pulsación larga, el pin está en la página cuando sale su menú', () => {
    mock.timers.enable({ apis: ['setTimeout'] });
    let visto = null;
    m._showColorMenu = (btn) => { visto = btn.isConnected; };
    dedo('pointerdown', 1, 1);
    apoyarTouch(1, 1);
    mock.timers.tick(500);
    for (let i = 0; i < 5; i++) mock.timers.tick(1);
    assert.equal(visto, true);
    assert.deepEqual(luces, [{ r: 1, c: 1 }]);
  });

  it('con ratón, o si no manda la vista, el pin se pone al momento', async () => {
    dedo('pointerdown', 0, 1, 0, 'mouse');
    assert.deepEqual([enPagina(), luces.at(-1)], [['0:1'], { r: 0, c: 1 }]);
    ponerArbitro(() => false);
    dedo('pointerdown', 2, 1);
    await tic();
    assert.deepEqual(enPagina(), ['2:1']);
  });
});
