/**
 * El colchón del sonido de fábrica. En un móvil de verdad, con 20 ms («playback» en Android) el secuenciador se oía a saltos;
 * con 100, ni un hueco. Medido con capacitor/pruebas/sonidos.mjs.
 */
import { afterEach, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { comoLatencyHint, latenciaElegida } from '../../src/assets/js/utils/audio.js';

describe('latenciaElegida', () => {
  const antes = Object.fromEntries(['navigator', 'window', 'localStorage'].map(k => [k, Object.getOwnPropertyDescriptor(globalThis, k)]));
  const poner = (k, value) => Object.defineProperty(globalThis, k, { value, configurable: true, writable: true });
  const guardado = {};
  beforeEach(() => { delete guardado['synthigme-latency-mode']; poner('localStorage', { getItem: k => guardado[k] ?? null }); poner('window', {}); });
  afterEach(() => { for (const [k, d] of Object.entries(antes)) d ? Object.defineProperty(globalThis, k, d) : delete globalThis[k]; });

  it('en un móvil, 100 ms al menos', () => {
    poner('navigator', { userAgent: 'Mozilla/5.0 (Linux; Android 15)', maxTouchPoints: 5 });
    assert.ok(parseFloat(latenciaElegida()) >= 0.1);
  });
  it('en un ordenador, la menor', () => {
    poner('navigator', { userAgent: 'Mozilla/5.0 (X11; Linux x86_64)', maxTouchPoints: 0 });
    assert.equal(latenciaElegida(), 'interactive');
  });
  it('lo elegido en Ajustes manda', () => {
    poner('navigator', { userAgent: 'Android', maxTouchPoints: 5 });
    guardado['synthigme-latency-mode'] = 'playback';
    assert.equal(latenciaElegida(), 'playback');
  });
  it('al contexto se le dan los segundos en número: un texto como «0.1» lo rechaza', () => {
    assert.deepEqual(['0.1', '0.02', 'interactive', 'balanced', 'playback', 'cualquier cosa', undefined].map(comoLatencyHint),
      [0.1, 0.02, 'interactive', 'balanced', 'playback', 'interactive', 'interactive']);
  });
  it('todo el que abre un contexto pasa por ahí', () => {
    for (const f of ['core/engine.js', 'multicanal.js', 'utils/pruebaLatencia.js']) {
      const codigo = readFileSync(new URL(`../../src/assets/js/${f}`, import.meta.url), 'utf8');
      const abren = codigo.split('\n').filter(l => /latencyHint\s*[:=]/.test(l) && !/^\s*(\*|log\.)/.test(l));
      assert.ok(abren.length, f);
      for (const l of abren) assert.match(l, /comoLatencyHint\(/, f);
    }
  });
  it('nadie la decide por su cuenta al arrancar el motor', () => {
    for (const f of ['panelRouting.js', 'audioSetup.js', 'uiInitializer.js']) {
      assert.doesNotMatch(readFileSync(new URL(`../../src/assets/js/${f}`, import.meta.url), 'utf8'), /\? 'playback'/, f);
    }
  });
});
