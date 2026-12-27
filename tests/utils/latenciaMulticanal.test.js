import { afterEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { comoLatencyHint } from '../../src/assets/js/utils/audio.js';

// Con los 16 canales, un colchón que no sea de bloques enteros del sistema separa las dos tarjetas (MULTICANAL-WEB.md)
describe('El colchón con los 16 canales', () => {
  const antes = globalThis.window;
  afterEach(() => { globalThis.window = antes; });
  const muestras = (valor) => Math.round(comoLatencyHint(valor) * 48000);

  it('va en bloques enteros, y nunca más corto que lo elegido', () => {
    globalThis.window = { multicanalAPI: { activo: true } };
    for (const valor of ['0.02', '0.03', '0.04', '0.06', '0.08', '0.1', '0.15', '0.2']) {
      assert.equal(muestras(valor) % 1024, 0, valor);
      assert.ok(muestras(valor) >= valor * 48000, valor);
    }
    assert.equal(muestras('0.1'), 6144);
    assert.equal(muestras('balanced'), 1024);
    assert.equal(muestras('playback'), 2048);
    assert.equal(comoLatencyHint('interactive'), 'interactive');
  });

  it('en estéreo y en la web, lo elegido tal cual', () => {
    for (const w of [{}, { multicanalAPI: { activo: false } }]) {
      globalThis.window = w;
      assert.equal(comoLatencyHint('0.1'), 0.1);
      for (const nombre of ['interactive', 'balanced', 'playback']) assert.equal(comoLatencyHint(nombre), nombre);
    }
  });
});
