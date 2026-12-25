/**
 * El modo concierto (utils/modoConcierto.js): con el desplazamiento bloqueado, cada dedo tiene su clic
 * aunque haya otros puestos, una sola vez, y sin bloquear no se toca nada.
 */
import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';

const dom = new JSDOM('<!DOCTYPE html><html><body></body></html>', { pretendToBeVisual: true });
for (const k of ['window', 'document', 'CustomEvent', 'HTMLElement']) global[k] = k === 'window' ? dom.window : dom.window[k];
global.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };

const { enConcierto, esMando, calladoEnConcierto, SIN_DESPLAZAR } = await import('../../src/assets/js/utils/modoConcierto.js');

let clics;
const luego = () => new Promise(r => setTimeout(r, 5));
function dedo(tipo, el, id, { x = 0, t, primero = id === 1, puntero = 'touch' } = {}) {
  const ev = new window.MouseEvent(tipo, { bubbles: true, cancelable: true, clientX: x, clientY: 0 });
  Object.defineProperties(ev, { pointerType: { value: puntero }, pointerId: { value: id }, isPrimary: { value: primero }, ...(t !== undefined && { timeStamp: { value: t } }) });
  el.dispatchEvent(ev);
  return ev;
}

describe('modo concierto, en una ventana de panel', () => {
  let a, b, ventana;
  beforeEach(() => {
    document.body.innerHTML = `<div class="pip-container ${SIN_DESPLAZAR}"><button id="a"></button><button id="b"></button><i id="chapa"></i></div><button id="fuera"></button>`;
    ventana = document.querySelector('.pip-container');
    [a, b] = ['a', 'b'].map(id => document.getElementById(id));
    clics = [];
    for (const el of [a, b]) el.addEventListener('click', (ev) => clics.push(`${el.id}${ev.clientX}`));
  });

  it('lo es la ventana bloqueada; un menú o un diálogo, no', () => {
    assert.equal(enConcierto(a), true);
    assert.equal(enConcierto(document.getElementById('fuera')), false);
    ventana.classList.remove(SIN_DESPLAZAR);
    assert.equal(enConcierto(a), false);
  });

  it('con un dedo puesto, el segundo tiene su clic, donde cayó', async () => {
    dedo('pointerdown', a, 1, { t: 0 });
    dedo('pointerdown', b, 2, { x: 100, t: 50 });
    dedo('pointerup', b, 2, { x: 106, t: 120 });
    await luego();
    assert.deepEqual(clics, ['b100']);
    dedo('pointerup', a, 1, { t: 200 });
    await luego();
    assert.deepEqual(clics, ['b100', 'a0']);
  });

  it('si llega también el del navegador, se tira; el del toque siguiente, no', async () => {
    dedo('pointerdown', a, 1, { t: 0 });
    dedo('pointerup', a, 1, { t: 600 });
    await luego();
    dedo('click', a, 1, { t: 610 });
    assert.equal(clics.length, 1);
    dedo('pointerdown', a, 1, { t: 700 });
    dedo('pointerup', a, 1, { t: 750 });
    dedo('click', a, 1, { t: 755 });
    await luego();
    assert.equal(clics.length, 2);
  });

  it('un toque solo y corto lo da el navegador; uno que se arrastra o se cancela, nadie', async () => {
    dedo('pointerdown', a, 1, { t: 0 });
    dedo('pointerup', a, 1, { t: 90 });
    dedo('pointerdown', a, 1, { t: 1000 });
    dedo('pointerup', a, 1, { x: 40, t: 1600 });
    dedo('pointerdown', a, 1, { t: 2000 });
    dedo('pointercancel', a, 1, { t: 2600 });
    dedo('pointerup', a, 1, { t: 2601 });
    await luego();
    assert.deepEqual(clics, []);
  });

  it('sin bloquear no da ninguno, y los menús del dedo salen', async () => {
    ventana.classList.remove(SIN_DESPLAZAR);
    dedo('pointerdown', a, 1, { t: 0 });
    dedo('pointerdown', b, 2, { t: 50 });
    dedo('pointerup', b, 2, { t: 700 });
    dedo('pointerup', a, 1, { t: 700 });
    await luego();
    assert.deepEqual(clics, []);
    assert.equal(calladoEnConcierto(dedo('contextmenu', a, 1)), false);
  });

  it('el menú del dedo quieto se calla; el del botón derecho, no', () => {
    assert.equal(calladoEnConcierto(dedo('contextmenu', a, 1)), true);
    assert.equal(calladoEnConcierto(dedo('contextmenu', a, 1, { puntero: 'mouse' })), false);
  });

  it('lo que se toca es un mando, y la chapa no', () => {
    assert.equal(esMando(a), true);
    assert.equal(esMando(document.getElementById('chapa')), false);
  });
});
