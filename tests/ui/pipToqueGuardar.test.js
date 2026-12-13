/**
 * Guardar un panel desplegado: con doble toque, doble clic o la × de su marco,
 * nunca con un toque simple (Carlos, 13-dic-2026): el toque simple es para
 * señalar un módulo o un mando, que se ilumina con lo que tiene conectado.
 * Antes, en la vista de mueble, un toque simple lo guardaba.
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


function puntero(type, { pointerId = 1, clientX = 100, clientY = 100, button = 0 } = {}) {
  const ev = new dom.window.MouseEvent(type, { bubbles: true, cancelable: true, clientX, clientY, button });
  Object.defineProperty(ev, 'pointerId', { value: pointerId });
  return ev;
}

async function abrirDesplegado(vista = 'mueble') {
  localStorage.setItem('synthigme-vista-general', vista);
  const { grid } = resetDom();
  addPanel(grid, 'panel-1');
  const knob = document.createElement('div');
  knob.className = 'knob';
  document.getElementById('panel-1').appendChild(knob);
  pip.openPip('panel-1');
  await tick(400);
  assert.equal(pip.isPipped('panel-1'), true);
  const cont = document.querySelector('.pip-container[data-panel-id="panel-1"]');
  return { fondo: cont.querySelector('.pip-content'), knob, cont };
}

function toque(el, { mover = 0, id = 1 } = {}) {
  el.dispatchEvent(puntero('pointerdown', { pointerId: id }));
  if (mover) el.dispatchEvent(puntero('pointermove', { pointerId: id, clientX: 100 + mover }));
  el.dispatchEvent(puntero('pointerup', { pointerId: id, clientX: 100 + mover }));
}

describe('PiP en la vista de mueble — guardar el panel', () => {
  it('un toque simple en el fondo del panel no lo guarda (es para señalar)', async () => {
    const { fondo } = await abrirDesplegado();
    toque(fondo);
    await tick(400);
    assert.equal(pip.isPipped('panel-1'), true);
  });

  it('tocar un mando tampoco', async () => {
    const { knob } = await abrirDesplegado();
    toque(knob);
    await tick(400);
    assert.equal(pip.isPipped('panel-1'), true);
  });

  it('el doble clic en el fondo lo guarda en el mueble', async () => {
    const { fondo } = await abrirDesplegado();
    fondo.dispatchEvent(new dom.window.MouseEvent('dblclick', { bubbles: true, cancelable: true }));
    await tick(400);
    assert.equal(pip.isPipped('panel-1'), false);
    assert.ok(document.getElementById('panelGrid').contains(document.getElementById('panel-1')));
  });

  it('el doble clic sobre un mando no lo guarda', async () => {
    const { knob } = await abrirDesplegado();
    knob.dispatchEvent(new dom.window.MouseEvent('dblclick', { bubbles: true, cancelable: true }));
    await tick(400);
    assert.equal(pip.isPipped('panel-1'), true);
  });

  it('el marco del PiP lleva el título del panel y su × lo guarda', async () => {
    const { cont } = await abrirDesplegado();
    const marco = cont.querySelector('.pip-marco');
    assert.ok(marco, 'el PiP lleva marco');
    assert.ok(marco.querySelector('.pip-marco__titulo').textContent.trim().length > 0);
    marco.querySelector('.pip-marco__cerrar').click();
    await tick(400);
    assert.equal(pip.isPipped('panel-1'), false);
  });

  it('en la vista plana, igual: el toque simple no guarda', async () => {
    const { fondo } = await abrirDesplegado('plana');
    toque(fondo);
    await tick(400);
    assert.equal(pip.isPipped('panel-1'), true);
  });
});
