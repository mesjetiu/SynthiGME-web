/**
 * El teclado, con notas que traen su hora (utils/aSuHora.js). Aparte de keyboard.worklet.test.js, que tests/motor/keyboard.test.js
 * pasa también al teclado en C++, y ese aún no sabe de horas.
 */
import { describe, test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

const SAMPLE_RATE = 48000;
const BLOCK = 128;
Object.assign(globalThis, { sampleRate: SAMPLE_RATE, currentTime: 0, currentFrame: 0 });
globalThis.AudioWorkletProcessor ??= class { constructor() { this.port = { onmessage: null, postMessage() {} }; } };
let KeyboardProcessor;
globalThis.registerProcessor = (_, clase) => { KeyboardProcessor = clase; };
await import('../../src/assets/js/worklets/keyboard.worklet.js');

describe('KeyboardWorklet: notas con hora (REG1)', () => {
  let p;
  const bloque = (n) => {
    globalThis.currentFrame = n * BLOCK;
    const s = [0, 1, 2].map(() => new Float32Array(BLOCK));
    p.process([], [s]);
    return s;
  };
  const manda = (m) => p.port.onmessage({ data: m });
  beforeEach(() => { p = new KeyboardProcessor({}); });

  test('sale en su muestra, con la altura a la vez', () => {
    manda({ type: 'noteOn', note: 48, velocity: 100, hora: (BLOCK + 40) / SAMPLE_RATE });
    assert.ok(bloque(0)[2].every(v => v === 0));
    const [altura, , gate] = bloque(1);
    assert.deepEqual([gate[39], gate[40], altura[39], altura[40]], [0, 1.25, 0, 0.25]);
  });

  test('dos notas del mismo bloque, cada una en la suya; la que llega tarde, ya', () => {
    manda({ type: 'noteOn', note: 48, velocity: 100, hora: 0 });
    manda({ type: 'noteOff', note: 48, hora: (5 * BLOCK + 10) / SAMPLE_RATE });
    manda({ type: 'noteOn', note: 60, velocity: 100, hora: (5 * BLOCK + 90) / SAMPLE_RATE });
    const [altura] = bloque(5);
    assert.deepEqual([altura[0], altura[89], altura[90]], [0.25, 0.25, 0.5]);
  });

  test('anular quita lo que no ha sonado, y una tecla sin hora quita lo entregado de esa tecla', () => {
    manda({ type: 'noteOn', note: 48, velocity: 100, hora: BLOCK / SAMPLE_RATE });
    manda({ type: 'anular' });
    assert.ok(bloque(2)[2].every(v => v === 0));
    manda({ type: 'noteOff', note: 50, hora: 4 * BLOCK / SAMPLE_RATE });
    manda({ type: 'noteOn', note: 50, velocity: 100 });
    bloque(3);
    assert.ok(bloque(20)[2].every(v => v === 1.25));
  });
});
