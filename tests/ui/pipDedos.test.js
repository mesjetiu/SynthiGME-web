/**
 * La ventana de un panel con los dedos: de dos a uno sigue moviéndose con el que queda, sin salto; y junto al borde se
 * estira por la chapa, pero donde hay un mando manda él. Con dedos de verdad, en design/sesion/ventana.mjs.
 */

import { describe, it, before, beforeEach, after } from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';

const dom = new JSDOM('<!DOCTYPE html><html><body></body></html>', {
  url: 'http://localhost/'
});

global.window = dom.window;
global.document = dom.window.document;
global.CustomEvent = dom.window.CustomEvent;
global.Event = dom.window.Event;
global.KeyboardEvent = dom.window.KeyboardEvent;
global.Element = dom.window.Element;
global.HTMLElement = dom.window.HTMLElement;
global.SVGElement = dom.window.SVGElement;
global.Node = dom.window.Node;

const storage = new Map();
global.localStorage = {
  getItem(key) {
    return storage.has(key) ? storage.get(key) : null;
  },
  setItem(key, value) {
    storage.set(key, String(value));
  },
  removeItem(key) {
    storage.delete(key);
  },
  clear() {
    storage.clear();
  }
};

Object.defineProperty(window, 'localStorage', { value: global.localStorage, configurable: true });
Object.defineProperty(window, 'innerWidth', { value: 1440, configurable: true, writable: true });
Object.defineProperty(window, 'innerHeight', { value: 900, configurable: true, writable: true });
Object.defineProperty(window, 'matchMedia', {
  configurable: true,
  value: (query) => ({
    matches: query === '(prefers-reduced-motion: reduce)',
    media: query,
    addListener() {},
    removeListener() {},
    addEventListener() {},
    removeEventListener() {}
  })
});

Object.defineProperty(global, 'requestAnimationFrame', {
  configurable: true,
  value: (cb) => setTimeout(() => cb(performance.now()), 0)
});
Object.defineProperty(global, 'cancelAnimationFrame', {
  configurable: true,
  value: (id) => clearTimeout(id)
});

window.__synthNavState = {
  getMinScale: () => 0.4
};

const tick = (ms = 0) => new Promise(resolve => setTimeout(resolve, ms));

let pip;
let pipLayerEl;

function definePanelMetrics(el, { left = 20, top = 20, width = 760, height = 760 } = {}) {
  Object.defineProperty(el, 'offsetWidth', { configurable: true, get: () => width });
  Object.defineProperty(el, 'offsetHeight', { configurable: true, get: () => height });
  el.getBoundingClientRect = () => ({
    left,
    top,
    right: left + width,
    bottom: top + height,
    width,
    height
  });
}

function resetDom() {
  document.body.innerHTML = '';
  if (pipLayerEl) {
    document.body.appendChild(pipLayerEl);
    pipLayerEl.innerHTML = '';
  }

  const viewportOuter = document.createElement('div');
  viewportOuter.id = 'viewportOuter';
  document.body.appendChild(viewportOuter);

  const grid = document.createElement('div');
  grid.id = 'panelGrid';
  viewportOuter.appendChild(grid);
  return { viewportOuter, grid };
}

function addPanel(grid, id, metrics = {}) {
  const panel = document.createElement('section');
  panel.id = id;
  panel.className = 'panel';
  panel.textContent = id;
  panel.style.setProperty('--panel-col', '1');
  panel.style.setProperty('--panel-row', '1');
  definePanelMetrics(panel, metrics);
  grid.appendChild(panel);
  return panel;
}

before(async () => {
  pip = await import('../../src/assets/js/ui/pipManager.js');
  pip.initPipManager();
  pipLayerEl = document.getElementById('pipLayer');
});

beforeEach(async () => {
  pip.closeAllPips();
  await tick(5);
  pip.clearPipState();
  localStorage.clear();
  resetDom();
});

after(async () => {
  if (pip) {
    pip.closeAllPips();
    await tick(250);
    pip.clearPipState();
  }
  localStorage.clear();
  dom.window.close();
});

/** Los dedos puestos, y un aviso como los del navegador: a la ventana llega el dedo, y `touches` con todos. */
const puestos = new Map();
let reloj = 1000;
function avisa(tipo, el, id) {
  const e = new window.Event(tipo, { bubbles: true, cancelable: true });
  Object.defineProperty(e, 'touches', { value: [...puestos.values()] });
  Object.defineProperty(e, 'changedTouches', { value: [{ identifier: id, clientX: 0, clientY: 0 }] });
  Object.defineProperty(e, 'timeStamp', { value: reloj });
  el.dispatchEvent(e);
}
const pon = (id, el, x, y) => { puestos.set(id, { identifier: id, target: el, clientX: x, clientY: y }); avisa('touchstart', el, id); };
const mueve = (id, x, y) => { const d = puestos.get(id); d.clientX = x; d.clientY = y; avisa('touchmove', d.target, id); };
const quita = (id, tipo = 'touchend') => { const { target } = puestos.get(id); puestos.delete(id); avisa(tipo, target, id); };
const ventana = () => window.__synthPipDebug.list()[0];

async function abre() {
  puestos.clear();
  const grid = document.getElementById('panelGrid');
  const panel = addPanel(grid, 'panel-1');
  const mando = panel.appendChild(document.createElement('div'));
  mando.className = 'knob';
  pip.openPip('panel-1', { x: 300, y: 200, width: 400, height: 400, scale: 400 / 760 });
  await tick(20);
  return { panel, mando, caja: document.querySelector('.pip-container') };
}

for (const seVa of [0, 1]) describe(`de dos dedos a uno, al levantar el ${seVa + 1}.º`, () => {
  const queda = 1 - seVa;
  for (const sobre of ['la chapa', 'un mando', 'el marco']) it(`sigue con el que queda, sobre ${sobre}`, async () => {
    const { panel, mando, caja } = await abre();
    const el = { 'la chapa': panel, 'un mando': mando, 'el marco': caja.querySelector('.pip-marco') }[sobre];
    pon(0, queda === 0 ? el : panel, 400, 400);
    pon(1, queda === 1 ? el : panel, 500, 400);
    mueve(1, 520, 400);
    reloj += 100;
    quita(seVa);
    const v = ventana();
    const { clientX: x } = puestos.get(queda);
    // Lo que tarda en soltarse un pellizco no la mueve, y luego sigue desde donde está
    reloj += 20;
    mueve(queda, x + 30, 400);
    reloj += 100;
    mueve(queda, x + 40, 400);
    mueve(queda, x + 90, 430);
    assert.equal(window.__synthPipGestureActive, true, 'el mando de debajo no gira');
    quita(queda);
    const w = ventana();
    assert.deepEqual([w.x - v.x, w.y - v.y, w.width - v.width].map(Math.round), [50, 30, 0]);
  });
});

describe('lo que rodea al gesto', () => {
  it('poner el segundo dedo no la devuelve a donde estaba', async () => {
    const { panel } = await abre();
    const v = ventana();
    pon(0, panel, 400, 400);
    mueve(0, 440, 420);
    pon(1, panel, 500, 400);
    assert.deepEqual([ventana().x - v.x, ventana().y - v.y], [40, 20]);
  });
  it('si el otro se levanta fuera de la ventana, y aquí no llega, también sigue', async () => {
    const { panel } = await abre();
    pon(0, panel, 400, 400);
    pon(1, panel, 500, 400);
    puestos.delete(1);
    const v = ventana();
    mueve(0, 402, 400);
    reloj += 100;
    mueve(0, 420, 400);
    mueve(0, 460, 400);
    quita(0);
    assert.equal(ventana().x - v.x, 40);
  });
  it('si el sistema se queda con los dedos, no deja el pellizco a medias', async () => {
    const { panel, caja } = await abre();
    pon(0, panel, 400, 400);
    pon(1, panel, 500, 400);
    mueve(1, 540, 400);
    quita(0, 'touchcancel');
    quita(1, 'touchcancel');
    assert.equal(caja.style.transform, '');
  });
  it('levantar los dos casi en el mismo sitio no es un doble toque, que la cerraría', async () => {
    const { panel } = await abre();
    pon(0, panel, 400, 400);
    pon(1, panel, 420, 400);
    quita(0);
    quita(1);
    assert.ok(pip.isPipped('panel-1'));
  });
});

describe('estirarla junto al borde con el dedo', () => {
  const baja = async (sobre) => {
    const { panel, mando, caja } = await abre();
    caja.querySelector('.pip-content').getBoundingClientRect = () => ({ left: 300, top: 200, right: 700, bottom: 600, width: 400, height: 400 });
    const el = sobre === 'mando' ? mando : panel;
    el.setPointerCapture = () => {};
    const e = new window.Event('pointerdown', { bubbles: true, cancelable: true });
    Object.assign(e, { pointerId: 7, pointerType: 'touch', isPrimary: true, button: 0, clientX: 690, clientY: 400 });
    el.dispatchEvent(e);
    const estira = caja.classList.contains('pip-container--resizing');
    document.dispatchEvent(new window.Event('pointerup'));
    return estira;
  };
  it('por la chapa, sí', async () => assert.equal(await baja('chapa'), true));
  it('en un mando manda él', async () => assert.equal(await baja('mando'), false));
});
