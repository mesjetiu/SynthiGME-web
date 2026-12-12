/**
 * Interruptores de palanca sin filtros SVG vivos en la página.
 *
 * Los canales de salida, los osciladores (rango HI/LO) y el secuenciador
 * dibujan el interruptor con dos <img> (tuerca y palanca, cada una con su
 * sombra dentro del SVG) en vez de insertar toggle-switch.svg en línea, con
 * sus dos filtros por interruptor que Firefox evaluaba en cada fotograma bajo
 * la perspectiva del pupitre (ESTRATEGIA-PLATAFORMAS.md, «La vista de mueble
 * en Firefox»). Aquí se fija: que no queda ningún <svg> ni <filter> en el
 * interruptor, que la palanca sigue al estado en los dos sentidos (clic,
 * setState, deserialize) y que la API de los módulos no cambia.
 *
 * @module tests/ui/toggleSwitchGraphic.test
 */

import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';
import '../mocks/localStorage.mock.js';

const dom = new JSDOM('<!DOCTYPE html><html><body></body></html>');
global.window = dom.window;
global.document = dom.window.document;
global.CustomEvent = dom.window.CustomEvent;
global.HTMLElement = dom.window.HTMLElement;
global.requestAnimationFrame = (cb) => setTimeout(cb, 0);
global.cancelAnimationFrame = (id) => clearTimeout(id);
window.matchMedia ??= () => ({ matches: false, addEventListener() {}, removeEventListener() {} });

const {
  createToggleSwitchGraphic,
  TOGGLE_SWITCH_BASE_SRC,
  TOGGLE_SWITCH_LEVER_SRC,
  LEVER_DOWN_CLASS
} = await import('../../src/assets/js/ui/toggleSwitchGraphic.js');
const { SGME_Oscillator } = await import('../../src/assets/js/ui/sgmeOscillator.js');
const { OutputChannel } = await import('../../src/assets/js/modules/outputChannel.js');

/** El dibujo del interruptor dentro de un botón: sin SVG en línea ni filtros. */
function assertNoLiveFilters(root) {
  assert.equal(root.querySelectorAll('svg').length, 0, 'no debe quedar ningún <svg> en línea');
  assert.equal(root.querySelectorAll('filter, [filter]').length, 0, 'no debe quedar ningún filtro');
}

function leverOf(root) {
  const lever = root.querySelector('.toggle-svg-container > img.toggle-switch__lever');
  assert.ok(lever, 'falta la palanca');
  return lever;
}

function isLeverUp(root) {
  return !leverOf(root).classList.contains(LEVER_DOWN_CLASS);
}

describe('createToggleSwitchGraphic', () => {
  beforeEach(() => { document.body.innerHTML = ''; });

  it('pone la tuerca y la palanca como dos imágenes, en ese orden', () => {
    const container = document.createElement('div');
    container.innerHTML = '<svg><filter id="x"></filter></svg>';
    const { base, lever } = createToggleSwitchGraphic(container);
    assert.deepEqual([...container.children], [base, lever]);
    assert.equal(base.tagName, 'IMG');
    assert.equal(lever.tagName, 'IMG');
    assert.equal(base.getAttribute('src'), TOGGLE_SWITCH_BASE_SRC);
    assert.equal(lever.getAttribute('src'), TOGGLE_SWITCH_LEVER_SRC);
    assert.equal(base.getAttribute('aria-hidden'), 'true');
    assert.equal(base.draggable, false);
    assertNoLiveFilters(container);
  });

  it('la palanca empieza donde se pide y sigue a setLeverUp', () => {
    const container = document.createElement('div');
    const down = createToggleSwitchGraphic(container, { up: false });
    assert.ok(down.lever.classList.contains(LEVER_DOWN_CLASS));
    down.setLeverUp(true);
    assert.ok(!down.lever.classList.contains(LEVER_DOWN_CLASS));
    down.setLeverUp(false);
    assert.ok(down.lever.classList.contains(LEVER_DOWN_CLASS));

    const up = createToggleSwitchGraphic(document.createElement('div'));
    assert.ok(!up.lever.classList.contains(LEVER_DOWN_CLASS), 'por defecto, arriba');
  });

  it('avisa como loadSvgInline, para que la vista previa de la PiP se rehaga', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    let detail = null;
    document.addEventListener('synth:svgInlineLoaded', (e) => { detail = e.detail; }, { once: true });
    const { base } = createToggleSwitchGraphic(container);
    assert.ok(detail);
    assert.equal(detail.container, container);
    assert.equal(detail.img, base);
    assert.equal(detail.svg, null);
  });
});

describe('Oscilador: interruptor de rango', () => {
  beforeEach(() => { document.body.innerHTML = ''; });

  it('se dibuja sin filtros y la palanca sigue al rango (clic y deserialize)', () => {
    const osc = new SGME_Oscillator({ id: 'osc-t' });
    const el = osc.createElement();
    document.body.appendChild(el);
    const range = el.querySelector('.output-channel__switch--svg');
    assertNoLiveFilters(range);
    assert.equal(osc.rangeState, 'hi');
    assert.ok(isLeverUp(range), 'HI: palanca arriba');

    range.click();
    assert.equal(osc.rangeState, 'lo');
    assert.equal(range.getAttribute('data-state'), 'lo');
    assert.ok(!isLeverUp(range), 'LO: palanca abajo');

    range.click();
    assert.ok(isLeverUp(range));

    osc.deserialize({ rangeState: 'lo', knobs: [] });
    assert.ok(!isLeverUp(range), 'deserialize(lo) baja la palanca');
    osc.deserialize({ rangeState: 'hi', knobs: [] });
    assert.ok(isLeverUp(range), 'deserialize(hi) la sube');
    assertNoLiveFilters(el);
  });
});

describe('Canal de salida: interruptor de power', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
    localStorage.clear();
  });

  function createChannel() {
    const calls = [];
    const engine = {
      outputPans: [],
      getOutputLevel: () => undefined,
      getOutputFilter: () => undefined,
      setOutputLevel() {},
      setOutputFilter() {},
      setOutputPan() {},
      setOutputMute(i, muted) { calls.push({ i, muted }); }
    };
    const ch = new OutputChannel(engine, 2);
    return { ch, calls };
  }

  it('se dibuja sin filtros y la palanca sigue a power (clic y deserialize)', () => {
    const { ch, calls } = createChannel();
    const wrap = ch._createSwitch();
    document.body.appendChild(wrap);
    const btn = ch.powerSwitch;
    assertNoLiveFilters(wrap);
    assert.equal(isLeverUp(btn), ch.values.power, 'empieza como el estado inicial');

    const before = ch.values.power;
    btn.click();
    assert.equal(ch.values.power, !before);
    assert.equal(isLeverUp(btn), !before);
    assert.equal(btn.getAttribute('aria-pressed'), String(!before));
    assert.deepEqual(calls.at(-1), { i: 2, muted: before });

    ch.deserialize({ power: true });
    assert.ok(isLeverUp(btn), 'power=true: palanca arriba');
    ch.deserialize({ power: false });
    assert.ok(!isLeverUp(btn), 'power=false: palanca abajo');
  });
});

describe('Secuenciador (panel 7): interruptores', () => {
  it('panelAssembler los dibuja con createToggleSwitchGraphic, sin SVG en línea', () => {
    const src = readFileSync(new URL('../../src/assets/js/panelAssembler.js', import.meta.url), 'utf8');
    assert.match(src, /createToggleSwitchGraphic\(svgContainer, \{ up: switchState \}\)/);
    assert.match(src, /setState: \(newState\) => \{[\s\S]*?updateLever\(\);/);
  });
});
