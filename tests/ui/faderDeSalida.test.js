/**
 * El fader de los canales de salida, con su deslizador de verdad: se coge por
 * el asa y, si otro lo mueve (un patch, deshacer, la sala), el mando y el
 * dedo siguen de acuerdo.
 */
import { describe, it, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';

const dom = new JSDOM('<!DOCTYPE html><html><body></body></html>', { pretendToBeVisual: true });
global.window = dom.window;
global.document = dom.window.document;
global.CustomEvent = dom.window.CustomEvent;
global.HTMLElement = dom.window.HTMLElement;
global.MutationObserver = dom.window.MutationObserver;
global.getComputedStyle = dom.window.getComputedStyle;
global.requestAnimationFrame = (fn) => setTimeout(fn, 0);
global.cancelAnimationFrame = (id) => clearTimeout(id);
global.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
window.matchMedia ??= () => ({ matches: false, addEventListener() {} });

const { OutputChannel } = await import('../../src/assets/js/modules/outputChannel.js');

const espera = (ms = 5) => new Promise(r => setTimeout(r, ms));
afterEach(() => { document.body.innerHTML = ''; });

function canal() {
  const niveles = [], callado = [];
  const ch = new OutputChannel({
    getOutputLevel: () => 0, getOutputFilter: () => 0, outputPans: [],
    setOutputLevel: (_, g) => niveles.push(g), setOutputFilter() {}, setOutputPan() {},
    setOutputMute: (_, m) => callado.push(m)
  }, 0);
  ch.createPanel(document.body);
  return { ch, niveles, callado };
}

function puntero(el, tipo) {
  const ev = new window.MouseEvent(tipo, { bubbles: true, cancelable: true, clientY: 0 });
  Object.defineProperties(ev, { pointerId: { value: 1 }, pointerType: { value: 'mouse' } });
  el.dispatchEvent(ev);
}

async function arrastrar(ch, valor) {
  ch.slider.value = String(valor);
  ch.slider.dispatchEvent(new window.Event('input', { bubbles: true }));
  await espera();
}

describe('fader de los canales de salida', () => {
  it('está cogido mientras se tiene el asa, aunque se suelte fuera', () => {
    const { ch } = canal();
    assert.equal(ch.faderCogido, false);
    puntero(ch.slider, 'pointerdown');
    assert.equal(ch.faderCogido, true);
    puntero(document.body, 'pointerup');
    assert.equal(ch.faderCogido, false);
  });

  it('si lo ha movido otro, volver al punto de antes también cuenta', async () => {
    const { ch, niveles } = canal();
    puntero(ch.slider, 'pointerdown');
    await arrastrar(ch, 4);
    puntero(ch.slider, 'pointerup');
    ch.deserialize({ level: 8 });
    const antes = niveles.length;
    puntero(ch.slider, 'pointerdown');
    await arrastrar(ch, 4);
    assert.equal(ch.values.level, 4);
    assert.equal(niveles.length, antes + 1);
  });

  it('un toque fuera del asa lo devuelve a donde está, no a donde estuvo', async () => {
    const { ch } = canal();
    ch.deserialize({ level: 8 });
    await arrastrar(ch, 1);
    assert.equal(Number(ch.slider.value), 8);
    assert.equal(ch.values.level, 8);
  });

  it('la palanca calla y devuelve el canal, la mueva quien la mueva', () => {
    const { ch, callado } = canal();
    ch.powerSwitch.click();
    const tras = ch.values.power;
    ch.deserialize({ power: !tras });
    assert.deepEqual(callado, [!tras, tras]);
    assert.equal(ch.powerSwitch.getAttribute('aria-pressed'), String(!tras));
  });
});
