/** El botón de la sala en la barra rápida: cuántos hay y, con la estrella, que el máster es este. */
import { describe, it, before } from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';

const dom = new JSDOM('<!DOCTYPE html><html><body></body></html>', { url: 'http://localhost/' });
Object.assign(global, {
  window: dom.window, document: dom.window.document, CustomEvent: dom.window.CustomEvent,
  localStorage: dom.window.localStorage, MutationObserver: dom.window.MutationObserver, HTMLElement: dom.window.HTMLElement
});
dom.window.matchMedia = () => ({ matches: false, addEventListener() {}, addListener() {} });
const { setupMobileQuickActionsBar } = await import('../../src/assets/js/ui/quickbar.js');
const { initSala } = await import('../../src/assets/js/ui/salaControl.js');
const { setLocale } = await import('../../src/assets/js/i18n/index.js');

describe('Botón de la sala', () => {
  let sala;
  before(async () => {
    await setLocale('es');
    setupMobileQuickActionsBar();
    sala = initSala({});
    sala.nombre = 'coro';
    sala.aparatos = () => [{ id: 'b', nombre: 'Tablet' }];
  });
  const poner = (estado, maestro) => {
    sala.estado = estado;
    sala.maestro = () => maestro;
    sala._avisar();
    const boton = document.getElementById('btnSala');
    return [!boton.querySelector('.quickbar-sala-maestro').hidden, boton.getAttribute('aria-label')];
  };

  it('lleva la estrella solo mientras el máster es este aparato', () => {
    assert.deepEqual(poner('dentro', { soy: false, candado: false }), [false, 'Sala coro: 2 aparatos']);
    assert.deepEqual(poner('dentro', { soy: true, candado: false }), [true, 'Sala coro: 2 aparatos. El máster es este']);
    assert.deepEqual(poner('dentro', { soy: false, candado: true }), [false, 'Sala coro: 2 aparatos']);
    assert.equal(poner('fuera', null)[0], false);
  });
});
