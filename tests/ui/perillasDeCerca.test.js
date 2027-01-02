/**
 * Las copias de los mandos que mueve una sesión (ui/perillasDeCerca.js): se ponen al sonar, siguen a su mando, se quitan con su panel
 * y al parar no queda nada. La fluidez, que es para lo que están, solo se ve en un aparato de verdad.
 */
import { it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';

const dom = new JSDOM('<!DOCTYPE html><body></body>', { pretendToBeVisual: true });
for (const q of ['document', 'MutationObserver', 'getComputedStyle', 'CustomEvent', 'requestAnimationFrame']) global[q] = dom.window[q];
global.window = dom.window;
dom.window.Element.prototype.animate = () => ({ playState: 'running', cancel() {} });
dom.window.Element.prototype.getBoundingClientRect = () => ({ left: 5, top: 5, width: 40, height: 40 });
for (const q of ['offsetWidth', 'offsetHeight']) Object.defineProperty(dom.window.HTMLElement.prototype, q, { get: () => 40 });
const { iniciarPerillasDeCerca } = await import('../../src/assets/js/ui/perillasDeCerca.js');
iniciarPerillasDeCerca();

const MANDO = '<div class="knob"><div class="knob-inner" style="transform: rotate(10deg)"></div></div>';
const pausa = (ms) => new Promise(r => setTimeout(r, ms));
const estado = (e) => document.dispatchEvent(new CustomEvent('sesion:estado', { detail: { estado: e } }));
const copias = () => [...document.querySelectorAll('.pin1c-sitio')];
const restos = () => document.querySelectorAll('.pin1c, #pin1c-css, .pin1c-quieto, .pin1c-con').length;

beforeEach(async () => {
  estado('parado'); await pausa(150);
  document.body.innerHTML = `<div id="viewportInner"><div id="a" class="panel">${MANDO}${MANDO}</div></div><div id="fuera" class="panel">${MANDO}</div>`;
  const mandos = [...document.querySelectorAll('.knob')];
  window.__synthViewTransform = { scale: 1 };
  window._synthApp = { sesiones: { reproductor: {
    sesion: { eventos: mandos.map((_, i) => [i * 10, i, 0]), claves: mandos.map((_, i) => `m${i}`) },
    _mandos: new Map(mandos.map((el, i) => [`m${i}`, { el: () => el }]))
  } } };
});

it('al sonar hay una copia por mando del tablero, y gira con él', async () => {
  estado('sonando'); await window.__pin1c.listo;
  assert.equal(copias().length, 2, 'la del panel que está en su ventana, no');
  assert.ok(document.getElementById('a').classList.contains('pin1c-con'));
  document.querySelector('#a .knob-inner').style.transform = 'rotate(90deg)'; await pausa(5);
  assert.equal(copias()[0].querySelector('.knob-inner').style.transform, 'rotate(90deg)');
});

it('si el panel pasa a foto, sus copias se esconden y sus mandos vuelven', async () => {
  estado('sonando'); await window.__pin1c.listo;
  const a = document.getElementById('a');
  a.classList.add('en-lienzo'); await pausa(5);
  assert.ok(!a.classList.contains('pin1c-con') && document.querySelector('.pin1c-g').hidden);
  a.classList.remove('en-lienzo'); await pausa(60);
  assert.ok(a.classList.contains('pin1c-con') && !document.querySelector('.pin1c-g').hidden);
});

for (const fin of ['pausa', 'parado']) it(`en ${fin} no queda nada, y se pueden volver a poner`, async () => {
  estado('sonando'); await window.__pin1c.listo;
  estado(fin); await pausa(150);
  assert.equal(restos(), 0);
  estado('sonando'); await window.__pin1c.listo;
  assert.equal(copias().length, 2);
});

it('al sacar un panel a su ventana y traerlo, se rehacen sin repetirse', async () => {
  estado('sonando'); await window.__pin1c.listo;
  window.dispatchEvent(new window.Event('pip:opening')); await pausa(150);
  assert.equal(restos(), 0);
  window.dispatchEvent(new window.Event('pip:open')); await window.__pin1c.listo;
  assert.equal(copias().length, 2);
});
