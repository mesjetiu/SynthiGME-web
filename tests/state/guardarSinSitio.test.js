// Sin sitio en el navegador: un patch no se da por guardado, y del autoguardado se avisa una vez, no a cada rato.
import { it } from 'node:test';
import assert from 'node:assert/strict';

let lleno = false;
const avisos = [];
globalThis.window = globalThis;
globalThis.document = { dispatchEvent: (e) => avisos.push(e.type), addEventListener() {} };
globalThis.localStorage = {
  getItem: () => null, removeItem() {},
  setItem() { if (lleno) throw new DOMException('lleno', 'QuotaExceededError'); }
};
/** Como el navegador: la petición sale bien, y es al ir a escribirla cuando se anula. */
globalThis.indexedDB = {
  open() {
    const abrir = {};
    queueMicrotask(() => {
      abrir.result = {
        transaction() {
          const tx = { error: null, objectStore: () => ({ add: () => { const p = { result: 7, error: null }; queueMicrotask(() => {
            p.onsuccess?.();
            queueMicrotask(() => {
              if (lleno) { tx.error = new DOMException('lleno', 'QuotaExceededError'); tx.onabort?.(); } else tx.oncomplete?.();
            });
          }); return p; } }) };
          return tx;
        }
      };
      abrir.onsuccess();
    });
    return abrir;
  }
};
const { savePatch } = await import('../../src/assets/js/state/storage.js');
const { sessionManager } = await import('../../src/assets/js/state/sessionManager.js');

it('un patch que no cabe no se da por guardado', async () => {
  assert.equal(await savePatch({ name: 'a', modules: {} }), 7);
  lleno = true;
  await assert.rejects(savePatch({ name: 'b', modules: {} }), { name: 'QuotaExceededError' });
});

it('del autoguardado que no cabe se avisa una vez, y otra si vuelve a pasar', () => {
  sessionManager.setSerializeCallback(() => ({ modules: {} }));
  sessionManager.markDirty();
  const autoguardar = (sinSitio) => { lleno = sinSitio; sessionManager._performAutoSave(); return avisos.filter(a => a === 'synth:sinGuardar').length; };
  assert.deepEqual([false, true, true, true, false, true].map(autoguardar), [0, 1, 1, 1, 1, 2]);
});
