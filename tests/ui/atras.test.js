/** «Atrás» en la app instalada en Android: el primero se recoge, el segundo sale. */
import { describe, it, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { recogerAtras } from '../../src/assets/js/navigation/atras.js';

const claves = ['window', 'document', 'navigator', 'history'];
const antes = {};
let dom, modo, agente;

beforeEach(() => {
  modo = 'standalone'; agente = 'Mozilla/5.0 (Linux; Android 15)';
  dom = new JSDOM('<body></body>', { url: 'https://ejemplo.test/' });
  dom.window.matchMedia = consulta => ({ matches: consulta.includes(modo) });
  const valores = { window: dom.window, document: dom.window.document, history: dom.window.history, navigator: { get userAgent() { return agente; } } };
  for (const k of claves) {
    antes[k] = Object.getOwnPropertyDescriptor(globalThis, k);
    Object.defineProperty(globalThis, k, { value: valores[k], configurable: true, writable: true });
  }
});
afterEach(() => { for (const k of claves) antes[k] ? Object.defineProperty(globalThis, k, antes[k]) : delete globalThis[k]; });

const tocar = () => document.dispatchEvent(new dom.window.Event('pointerup'));
/** Hasta que llegue el «atrás»; si no hay a dónde volver, no llega, y basta el tope. */
const atras = () => new Promise(r => {
  dom.window.addEventListener('popstate', () => setTimeout(r), { once: true });
  setTimeout(r, 500);
  history.back();
});

describe('gesto atrás', () => {
  it('recoge uno por toque: el siguiente, sin tocar, ya no', async () => {
    let n = 0;
    recogerAtras(() => n++);
    assert.equal(history.length, 1, 'sin tocar no pone nada: Chrome se la saltaría');
    tocar(); tocar();
    assert.equal(history.length, 2, 'una sola entrada por muchos toques');
    await atras();
    assert.equal(n, 1);
    await atras();
    assert.equal(n, 1);
    tocar();
    await atras();
    assert.equal(n, 2, 'al volver a tocar se recoge otra vez');
  });

  it('tras recargar sobre la entrada puesta no pone otra', async () => {
    history.pushState({ synthAtras: true }, '');
    let n = 0;
    recogerAtras(() => n++);
    tocar();
    assert.equal(history.length, 2);
    await atras();
    assert.equal(n, 1);
  });

  for (const [caso, preparar] of [
    ['en una pestaña normal', () => { modo = 'browser'; }],
    ['en otro sistema', () => { agente = 'Mozilla/5.0 (iPhone)'; }],
    ['en una pestaña a pantalla completa', () => {
      modo = 'fullscreen';
      Object.defineProperty(document, 'fullscreenElement', { value: document.body });
    }]
  ]) it(`${caso} no toca el historial`, () => {
    preparar();
    recogerAtras(() => assert.fail());
    tocar();
    assert.equal(history.length, 1);
  });
});
