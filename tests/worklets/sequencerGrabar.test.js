/**
 * Qué graba el secuenciador y dónde, según el Synthi 100 de Cuenca.
 *
 * - Cada palanca, sus pistas: las del rótulo del panel (y del plano D100-23 C1).
 * - Sin memoria por delante («ofof») no se graba nada más, en ningún sentido
 *   (Handbook, PDF 82).
 */

import { describe, it, before, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

const V = 4, BLOCK = 128;
const IN = { reloj: 0, reset: 1, forward: 2, reverse: 3, stop: 4, ace: 5, bdf: 6, tecla: 7 };
const PALANCAS = ['abKey1', 'b', 'cdKey2', 'd', 'efKey3', 'f', 'key4'];

let Sequencer, seq;
before(async () => {
  globalThis.sampleRate = 48000;
  globalThis.AudioWorkletProcessor = class {
    constructor() { this.port = { onmessage: null, sent: [], postMessage(m) { this.sent.push(m); } }; }
  };
  globalThis.registerProcessor = (_n, cls) => { Sequencer = cls; };
  await import('../../src/assets/js/worklets/sequencer.worklet.js?grabar');
});

const send = data => seq.port.onmessage({ data });
const press = value => send({ type: 'button', value });
const palanca = (nombre, value = true) => send({ type: 'setSwitch', switch: nombre, value });

/** Un bloque con tensiones fijas en las entradas nombradas. */
function bloque(voltios = {}, { reloj } = {}) {
  const inputs = Array.from({ length: 8 }, () => []);
  for (const [k, v] of Object.entries(voltios)) inputs[IN[k]] = [new Float32Array(BLOCK).fill(v / V)];
  if (reloj) inputs[IN.reloj] = [Float32Array.from({ length: BLOCK }, (_, i) => (i >= 40 ? 5 / V : 0))];
  const salida = [Array.from({ length: 13 }, () => new Float32Array(BLOCK))];
  seq.process(inputs, salida, {});
  return salida[0];
}
function pulso(voltios) {
  bloque(voltios, { reloj: true });
  bloque({ ...voltios, reloj: 0 });
}
/** Lo grabado en un paso: ['A', 'F', 'K1'...] con valor distinto de cero. */
function grabado(paso) {
  const b = seq._eventMemory.subarray(paso * 8, paso * 8 + 8);
  return [...[...'ABCDEF'].filter((_, i) => b[i]), ...[1, 2, 3, 4].filter(k => b[6] & (1 << (k - 1))).map(k => `K${k}`)].join(' ');
}

beforeEach(() => {
  seq = new Sequencer();
  send({ type: 'setRunClock', value: false });
});

describe('cada palanca graba lo que dice su rótulo', () => {
  for (const [palancas, pistas] of [
    [['abKey1'], 'A B K1'],
    [['b'], 'B'],
    [['cdKey2'], 'C K2'],
    [['d'], 'D'],
    [['efKey3'], 'E K3'],
    [['f'], 'F'],
    [['key4'], 'K4'],
    [PALANCAS, 'A B C D E F K1 K2 K3 K4'],
    [[], '']
  ]) {
    it(`${palancas.join('+') || 'ninguna'}: ${pistas || 'nada'}`, () => {
      for (const p of palancas) palanca(p);
      press('runForward');
      pulso({ ace: 3, bdf: 4, tecla: 5 });
      assert.equal(grabado(1), pistas);
    });
  }

  it('grabar una capa no toca las otras', () => {
    palanca('abKey1');
    press('runForward');
    pulso({ ace: 3, bdf: 4, tecla: 5 });
    palanca('abKey1', false);
    palanca('cdKey2');
    press('resetSequence');
    pulso({ ace: 6 });
    assert.equal(grabado(1), 'A B C K1');
  });

  it('con la palanca puesta y nada enchufado, se borra', () => {
    palanca('abKey1');
    press('runForward');
    pulso({ ace: 3, bdf: 4, tecla: 5 });
    press('resetSequence');
    pulso();
    assert.equal(grabado(1), '');
  });

  it('al quitar todos los pines no se queda la última tensión', () => {
    palanca('abKey1');
    bloque({ ace: 3, bdf: 4, tecla: 5 });
    send({ type: 'setDormant', value: true });
    bloque();
    press('stepForward');
    assert.equal(grabado(1), '');
  });
});

describe('el final de la memoria', () => {
  const visor = () => seq.port.sent.filter(m => m.type !== 'grabado' && m.type !== 'tick').at(-1);

  it('hacia delante: 1023, «ofof», y los pulsos siguientes ya no graban', () => {
    palanca('abKey1');
    press('runForward');
    for (let i = 0; i < 1023; i++) pulso({ ace: 3 });
    assert.equal(visor().text, '03ff');
    pulso({ ace: 6 });
    pulso({ ace: 6 });
    assert.equal(visor().type, 'overflow');
    assert.equal(seq._eventMemory[1023 * 8], Math.round(3 / 7 * 255), 'el 1023 se queda como se grabó');
  });

  it('hacia atrás: 0000, «ofof», y tampoco graban', () => {
    palanca('abKey1');
    press('stepForward');
    press('stepForward');
    press('runReverse');
    pulso({ ace: 3 });
    pulso({ ace: 3 });
    assert.equal(visor().text, '0000');
    pulso({ ace: 6 });
    pulso({ ace: 6 });
    assert.equal(visor().type, 'overflow');
    assert.equal(seq._eventMemory[0], Math.round(3 / 7 * 255), 'el 0 se queda como se grabó');
  });

  it('se sale cambiando de sentido, por los dos extremos', () => {
    press('stepReverse');
    assert.equal(visor().type, 'overflow');
    press('stepForward');
    assert.equal(visor().text, '0001');
    for (let i = 0; i < 1023; i++) press('stepForward');
    assert.equal(visor().type, 'overflow');
    press('stepReverse');
    assert.equal(visor().text, '03fe');
  });

  it('y con Reset Sequence, sin pararse', () => {
    press('runForward');
    for (let i = 0; i < 1024; i++) pulso();
    assert.equal(visor().type, 'overflow');
    press('resetSequence');
    assert.equal(visor().text, '0000');
    pulso();
    assert.equal(visor().text, '0001');
  });
});
