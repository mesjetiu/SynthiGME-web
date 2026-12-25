/** Lo que un tutorial le pide al explorador de patches: guardar con la ventana cerrada y preguntar antes de cargar. */
import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import 'fake-indexeddb/auto';
import '../mocks/localStorage.mock.js';

const dom = new JSDOM('<!DOCTYPE html><html><body></body></html>');
globalThis.window = dom.window;
globalThis.document = dom.window.document;
globalThis.CustomEvent = dom.window.CustomEvent;
globalThis.HTMLElement = dom.window.HTMLElement;
globalThis.requestAnimationFrame = (cb) => setTimeout(cb, 0);

const { PatchBrowser } = await import('../../src/assets/js/ui/patchBrowser.js');
const { listPatches, loadPatch } = await import('../../src/assets/js/state/index.js');

describe('PatchBrowser: guardar y cargar desde fuera', () => {
  let browser, cargados, guardados;
  beforeEach(() => {
    cargados = [];
    guardados = 0;
    browser = new PatchBrowser({
      onSave: async () => ({ modules: { oscillators: { uno: 0.6 } } }),
      onLoad: async (patch) => { cargados.push(patch.name); },
      onSaved: () => { guardados++; }
    });
  });

  it('guarda lo que suena con la ventana cerrada, y luego se puede cargar', async () => {
    await browser.guardarComo('Mi sirena');
    const suyo = (await listPatches()).find(p => p.name === 'Mi sirena');
    assert.equal(guardados, 1);
    assert.deepEqual((await loadPatch(suyo.id)).modules.oscillators, { uno: 0.6 });
    await browser._loadPatchById(suyo.id, suyo.name);
    assert.deepEqual(cargados, ['Mi sirena']);
  });

  it('si quien pregunta dice que no, no se carga; si dice que sí, sí', async () => {
    await browser.guardarComo('Otro');
    const { id } = (await listPatches()).find(p => p.name === 'Otro');
    const preguntado = [];
    for (const si of [false, true]) {
      browser.antesDeCargar = async (nombre) => { preguntado.push(nombre); return si; };
      await browser._loadPatchById(id, 'Otro');
      assert.equal(cargados.length, si ? 1 : 0);
    }
    assert.deepEqual(preguntado, ['Otro', 'Otro']);
  });

  it('carga el último guardado, y avisa de cada cosa cuando ya está hecha', async () => {
    const avisos = [];
    for (const que of ['synth:patchGuardado', 'synth:patchCargado']) document.addEventListener(que, () => avisos.push([que, guardados, cargados.at(-1)]));
    await browser.guardarComo('Penúltimo');
    await new Promise(r => setTimeout(r, 5));
    await browser.guardarComo('Último');
    await browser.cargarElUltimo();
    assert.deepEqual(avisos, [['synth:patchGuardado', 1, undefined], ['synth:patchGuardado', 2, undefined], ['synth:patchCargado', 2, 'Último']]);
    browser.antesDeCargar = async () => false;
    await browser.cargarElUltimo();
    assert.equal(avisos.length, 3, 'si no se carga, no se avisa');
  });
});
