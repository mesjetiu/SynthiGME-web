/**
 * La ventana de Patches no se sale de la pantalla: ni al crecer la lista, ni al
 * girar el aparato. Antes solo se centraba la primera vez que se abría.
 */
import { describe, it, before, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';

let PatchBrowser;
let ventana;
let medidas;

before(async () => {
  const dom = new JSDOM('<!DOCTYPE html><html><body></body></html>');
  global.window = dom.window;
  global.document = dom.window.document;
  global.CustomEvent = dom.window.CustomEvent;
  global.HTMLElement = dom.window.HTMLElement;
  global.requestAnimationFrame = () => 0;
  global.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
  ({ PatchBrowser } = await import('../../src/assets/js/ui/patchBrowser.js'));
});

function pantalla(ancho, alto) {
  window.innerWidth = ancho;
  window.innerHeight = alto;
}

describe('PatchBrowser: dónde se coloca', () => {
  beforeEach(async () => {
    pantalla(360, 764);
    medidas = { ancho: 324, alto: 400 };
    ventana = new PatchBrowser({});
    ventana.modal.getBoundingClientRect = () => {
      const left = parseFloat(ventana.modal.style.left) || 0;
      const top = parseFloat(ventana.modal.style.top) || 0;
      return {
        left, top, width: medidas.ancho, height: medidas.alto,
        right: left + medidas.ancho, bottom: top + medidas.alto
      };
    };
    ventana._loadPatches = async () => {};
    await ventana.open();
  });

  afterEach(() => ventana.destroy());

  const sitio = () => [parseFloat(ventana.modal.style.left), parseFloat(ventana.modal.style.top)];

  it('se abre centrada', () => {
    assert.deepEqual(sitio(), [18, 182]);
  });

  it('si al guardar patches crece por debajo de la pantalla, sube lo justo', () => {
    medidas.alto = 640;
    ventana.patches = [{ id: 1, name: 'Uno', savedAt: '2026-01-01T10:00:00Z' }];
    ventana._render();
    assert.deepEqual(sitio(), [18, 764 - 640]);
  });

  it('al girar el aparato se vuelve a centrar', () => {
    pantalla(764, 324);
    medidas = { ancho: 680, alto: 300 };
    window.dispatchEvent(new window.Event('resize'));
    assert.deepEqual(sitio(), [42, 12]);
  });

  it('arrastrada, se queda donde la dejaron, pero siempre a mano', () => {
    ventana._arrastrada = true;
    ventana.modal.style.left = '30px';
    ventana.modal.style.top = '700px';
    ventana._colocar();
    assert.deepEqual(sitio(), [30, 700]);
    pantalla(764, 324);
    ventana._colocar();
    assert.deepEqual(sitio(), [30, 284]);
  });
});
