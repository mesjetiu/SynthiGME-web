/**
 * El reloj del secuenciador y su palanca, como en los planos D100-23 (C1 y W1)
 * del Synthi 100 de Cuenca:
 *
 * - Lo que sale por la fila 88 es la salida de un 4046: cuadrada, mitad arriba
 *   y mitad abajo, de 0 a 5 V.
 * - Corre siempre. Stop Clock no lo para a él: deja alta la entrada de reloj, y
 *   entonces no cuenta ni el de dentro ni uno de fuera.
 */

import { describe, it, before, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

const V = 4, BLOCK = 128, SR = 48000, RELOJ = 12;

let Sequencer, seq, realimenta;
before(async () => {
  globalThis.sampleRate = SR;
  globalThis.AudioWorkletProcessor = class {
    constructor() { this.port = { onmessage: null, sent: [], postMessage(m) { this.sent.push(m); } }; }
  };
  globalThis.registerProcessor = (_n, cls) => { Sequencer = cls; };
  await import('../../src/assets/js/worklets/sequencer.worklet.js?reloj');
});

const send = data => seq.port.onmessage({ data });
const press = value => send({ type: 'button', value });

/** `seg` segundos; `fuente(t)` en voltios a la entrada de reloj, o 'dentro' con el pin 88 → 51. */
function correr(seg, fuente) {
  const salida = [];
  for (let b = 0; b < Math.round(seg * SR / BLOCK); b++) {
    const inputs = Array.from({ length: 8 }, () => []);
    if (fuente === 'dentro') inputs[0] = [realimenta];
    else if (fuente) inputs[0] = [Float32Array.from({ length: BLOCK }, (_, i) => fuente((b * BLOCK + i) / SR) / V)];
    const out = [Array.from({ length: 13 }, () => new Float32Array(BLOCK))];
    seq.process(inputs, out, {});
    realimenta = out[0][RELOJ];
    for (const x of realimenta) salida.push(x * V);
  }
  return salida;
}
const flancos = (x) => x.reduce((n, v, i) => n + (i > 0 && v > 2.5 && x[i - 1] < 2.5), 0);
const deFuera = (hz) => (t) => ((t * hz) % 1 < 0.5 ? 5 : 0);

beforeEach(() => {
  seq = new Sequencer();
  realimenta = new Float32Array(BLOCK);
});

describe('la salida de reloj', () => {
  it('es cuadrada: la mitad del tiempo a 5 V y la otra a 0, vaya lento o rápido', () => {
    for (const mando of [4, 7, 10]) {
      send({ type: 'setClockRate', value: mando });
      const x = correr(4);
      assert.deepEqual([...new Set(x)].sort(), [0, 5]);
      const arriba = x.filter(v => v > 2.5).length / x.length;
      assert.ok(Math.abs(arriba - 0.5) < 0.08, `mando a ${mando}: ${arriba}`);
    }
  });

  it('el mando va de 0,1 a 50 Hz', () => {
    send({ type: 'setClockRate', value: 10 });
    assert.ok(Math.abs(flancos(correr(4)) - 200) <= 1);
    send({ type: 'setClockRate', value: 0 });
    assert.equal(flancos(correr(20.1)), 2);
  });

  it('a 8, 14 pasos por segundo: «fairly rapidly», como en el montaje del Handbook', () => {
    send({ type: 'setClockRate', value: 8 });
    assert.ok(Math.abs(flancos(correr(10)) - 144) <= 2);
  });

  it('al subir el mando a mitad de un paso largo, no se queda alta', () => {
    send({ type: 'setClockRate', value: 0 });
    correr(1);
    send({ type: 'setClockRate', value: 10 });
    assert.ok(Math.abs(flancos(correr(1)) - 50) <= 1);
  });
});

describe('Run Clock / Stop Clock', () => {
  beforeEach(() => {
    send({ type: 'setClockRate', value: 10 });
    press('runForward');
  });
  const parar = () => { send({ type: 'setRunClock', value: false }); correr(0.02); };

  it('parado, el reloj de dentro no cuenta pero sigue saliendo por la matriz', () => {
    correr(0.5, 'dentro');
    assert.ok(Math.abs(seq._counter - 25) <= 1);
    parar();
    const paso = seq._counter;
    assert.ok(Math.abs(flancos(correr(1, 'dentro')) - 50) <= 1);
    assert.equal(seq._counter, paso);
  });

  it('parado, tampoco cuenta uno de fuera', () => {
    parar();
    const paso = seq._counter;
    correr(1, deFuera(10));
    assert.equal(seq._counter, paso);
  });

  it('al volver a marchar sigue por donde iba', () => {
    correr(0.5, deFuera(10));
    parar();
    const paso = seq._counter;
    correr(1, deFuera(10));
    send({ type: 'setRunClock', value: true });
    correr(1, deFuera(10));
    assert.ok(Math.abs(seq._counter - paso - 10) <= 1);
  });

  it('pararlo con la entrada baja es un flanco: da un último paso, y uno solo', () => {
    correr(0.01, () => 0);
    const paso = seq._counter;
    send({ type: 'setRunClock', value: false });
    correr(1, () => 0);
    assert.equal(seq._counter, paso + 1);
  });

  it('los botones de paso siguen yendo con el reloj parado', () => {
    parar();
    const paso = seq._counter;
    press('stepForward');
    assert.equal(seq._counter, paso + 1);
  });
});

describe('un pin que se quita con la entrada alta', () => {
  it('no deja la entrada sorda: al volver a ponerlo cuenta', () => {
    press('runForward');
    correr(0.01, () => 5);
    correr(0.01);
    correr(0.01, () => 5);
    assert.equal(seq._counter, 2);
  });
});
