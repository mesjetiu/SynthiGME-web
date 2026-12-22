/**
 * Exportar un patch e importarlo donde sea, también donde ya hay patches.
 */
import 'fake-indexeddb/auto';
import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

globalThis.window ??= {};
const { savePatch, loadPatch, listPatches, deletePatch, exportPatchToFile, importPatchFromFile, leerPatch } =
  await import('../../src/assets/js/state/storage.js');

const modulos = { noise: { 'panel3-noise-1': { colour: 3, level: 7 } } };

/** Exporta y devuelve el texto del archivo */
async function textoExportado(patch) {
  let blob;
  globalThis.URL.createObjectURL = (b) => { blob = b; return 'blob:x'; };
  globalThis.URL.revokeObjectURL = () => {};
  globalThis.document = {
    createElement: () => ({ style: {}, click() {} }),
    body: { appendChild() {}, removeChild() {} }
  };
  exportPatchToFile(patch);
  await new Promise((r) => setTimeout(r, 5));
  return blob.text();
}

describe('importar un patch', () => {
  beforeEach(async () => {
    for (const { id } of await listPatches()) await deletePatch(id);
  });

  it('el archivo exportado no lleva el id de la base de datos', async () => {
    const id = await savePatch({ name: 'Uno', modules: modulos });
    const leido = JSON.parse(await textoExportado(await loadPatch(id)));
    assert.equal('id' in leido, false);
    assert.deepEqual(leido.modules, modulos);
  });

  it('un archivo con un id que aquí ya está ocupado entra como patch nuevo', async () => {
    const id = await savePatch({ name: 'El de aquí', modules: {} });
    const nuevo = await savePatch(leerPatch(JSON.stringify({ id, name: 'El importado', modules: modulos })));
    assert.notEqual(nuevo, id);
    assert.equal((await loadPatch(id)).name, 'El de aquí');
    assert.deepEqual((await loadPatch(nuevo)).modules, modulos);
  });

  it('sobrescribir sigue usando el id que se le da', async () => {
    const id = await savePatch({ name: 'Uno', modules: {} });
    assert.equal(await savePatch({ name: 'Uno bis', modules: modulos }, id), id);
    assert.equal((await listPatches()).length, 1);
  });

  it('sin nombre toma el del archivo; lo que no es un patch se rechaza', () => {
    assert.equal(leerPatch('{"modules":{}}', 'Campanas.sgme.json').name, 'Campanas');
    assert.equal(leerPatch('\uFEFF{"name":"A","modules":{}}').name, 'A');
    for (const malo of ['', 'hola', 'null', '[]', '{}', '{"modules":[]}', '{"modules":"x"}']) {
      assert.throws(() => leerPatch(malo), undefined, malo);
    }
  });

  it('el selector está en el documento, deja elegir lo que llega como texto o binario, y cancelar acaba', async () => {
    let input, dentro = false;
    globalThis.document = {
      createElement: () => (input = { style: {}, click() {}, remove() { dentro = false; } }),
      body: { appendChild() { dentro = true; } }
    };
    const promesa = importPatchFromFile();
    assert.equal(dentro, true);
    assert.match(input.accept, /application\/octet-stream/);
    assert.match(input.accept, /text\/plain/);
    input.oncancel();
    assert.equal(await promesa, null);
    assert.equal(dentro, false);
  });
});
