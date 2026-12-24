/**
 * El secuenciador, en la escala del resto del instrumento (digital 1 = 4 V) y
 * como lo cuenta el Handbook del Synthi 100 (págs. 76-78):
 *
 * - Graba de 0 a 7 V con 8 bits: pasos de 27 mV, un tercio de semitono.
 * - Las teclas y el reloj dan 5 V, y las entradas responden a más de 1 V.
 * - Test O/P se queda hasta el Master Reset y pasa por los mandos de salida.
 * - Tras «ofof» basta con cambiar el sentido para seguir.
 * - Las salidas cambian en su muestra, no al principio del bloque.
 */

import { describe, it, before, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

const V = 4;
const BLOCK = 128;
const A = 2, B = 3, KEY1 = 4, CLOCK = 12;
const IN_CLOCK = 0, IN_FORWARD = 2, IN_ACE = 5, IN_KEY = 7;

let Sequencer;
before(async () => {
  globalThis.sampleRate = 48000;
  globalThis.AudioWorkletProcessor = class {
    constructor() { this.port = { onmessage: null, sent: [], postMessage(m) { this.sent.push(m); } }; }
  };
  globalThis.registerProcessor = (_n, cls) => { Sequencer = cls; };
  await import('../../src/assets/js/worklets/sequencer.worklet.js?voltajes');
});

let seq;
const send = data => seq.port.onmessage({ data });
const press = value => send({ type: 'button', value });

/** Un bloque; `signals` = { entrada: voltios | (i) => voltios }. Devuelve voltios. */
function block(signals = {}) {
  const inputs = Array.from({ length: 8 }, (_, n) => {
    if (!(n in signals)) return [];
    const s = signals[n];
    return [Float32Array.from({ length: BLOCK }, (_x, i) => (typeof s === 'function' ? s(i) : s) / V)];
  });
  const outputs = [Array.from({ length: 13 }, () => new Float32Array(BLOCK))];
  seq.process(inputs, outputs, {});
  return outputs[0].map(ch => ch.map(x => x * V));
}

/** Un pulso de reloj de `volts` con las demás entradas puestas. */
function tick(signals = {}, volts = 5) {
  const out = block({ ...signals, [IN_CLOCK]: i => (i >= 40 ? volts : 0) });
  block({ ...signals, [IN_CLOCK]: 0 });
  return out;
}

const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg ?? ''} ${a} ≠ ${b}`);

beforeEach(() => {
  seq = new Sequencer();
});

describe('escala de voltajes', () => {
  it('una nota grabada vuelve con error de menos de 19,3 mV: medio paso de 8 bits y lo que tiembla el conversor', () => {
    send({ type: 'setSwitch', switch: 'abKey1', value: true });
    press('runForward');
    for (const volts of [0.5, 1.0833, 3.21, 5, 6.9]) {
      tick({ [IN_ACE]: volts });
      near(block()[A][0], volts, 0.0193, 'grabado');
    }
  });

  it('por encima de 7 V se queda en 7 V', () => {
    send({ type: 'setSwitch', switch: 'abKey1', value: true });
    press('runForward');
    tick({ [IN_ACE]: 11 });
    near(block()[A][0], 7, 1e-5);
  });

  it('la tecla da los voltios de su mando, y el reloj 5 V', () => {
    send({ type: 'setSwitch', switch: 'abKey1', value: true });
    send({ type: 'setKnob', knob: 'key1', value: 5 });
    press('runForward');
    tick({ [IN_KEY]: 5 });
    near(block()[KEY1][0], 5, 1e-5);
    send({ type: 'setRunClock', value: true });
    near(Math.max(...block()[CLOCK]), 5, 1e-5);
  });

  it('el reloj y las órdenes responden a más de 1 V, no a menos', () => {
    press('runForward');
    tick({}, 0.9);
    assert.equal(seq._counter, 0);
    tick({}, 1.1);
    assert.equal(seq._counter, 1);
    press('stop');
    block({ [IN_FORWARD]: 1.1 });
    tick();
    assert.equal(seq._counter, 2);
  });
});

describe('Test O/P y Master Reset', () => {
  it('Test O/P sale por los mandos y sigue ahí al moverlos', () => {
    press('testOP');
    near(block()[A][0], 7, 1e-5);
    send({ type: 'setKnob', knob: 'voltageA', value: 5 });
    send({ type: 'setKnob', knob: 'key1', value: -3 });
    const out = block();
    near(out[A][0], 7 * 5 / 9, 1e-5, 'el nivel devuelve lo grabado a 9');
    near(out[B][0], 7, 1e-5);
    near(out[KEY1][0], -3, 1e-5);
  });

  it('solo sale de Test O/P con Master Reset', () => {
    press('testOP');
    press('runForward');
    press('stepForward');
    block({ [IN_FORWARD]: 5 });
    tick();
    assert.equal(seq._counter, 0);
    near(block()[A][0], 7, 1e-5);
    press('masterReset');
    assert.equal(block()[A][0], 0);
    press('stepForward');
    assert.equal(seq._counter, 1);
  });

  it('tras Master Reset, mover un mando no despierta la salida', () => {
    send({ type: 'setMemoria', paso: 0, datos: new Uint8Array(1024 * 8).fill(255), tanda: 1 });
    press('masterReset');
    send({ type: 'setKnob', knob: 'voltageA', value: 9 });
    assert.equal(block()[A][0], 0);
  });
});

describe('desbordamiento', () => {
  it('tras «ofof», cambiar el sentido y volver sigue funcionando', () => {
    for (let i = 0; i < 1025; i++) press('stepForward');
    assert.equal(seq.port.sent.at(-1).type, 'overflow');
    press('stepReverse');
    assert.equal(seq._counter, 1022);
    press('stepForward');
    assert.equal(seq._counter, 1023);
  });
});

describe('las salidas cambian en su muestra', () => {
  beforeEach(() => {
    const datos = new Uint8Array(1024 * 8);
    for (let p = 0; p < 1024; p++) datos[p * 8] = p;
    send({ type: 'setMemoria', paso: 0, datos, tanda: 1 });
    press('runForward');
  });

  it('el voltaje cambia con el flanco del reloj, no antes', () => {
    const a = tick()[A];
    assert.equal(a[39], 0);
    near(a[40], 7 / 255, 1e-5);
  });

  it('con el reloj a tope no se pierde ningún paso', () => {
    // 500 Hz: un paso cada 96 muestras, menos que un bloque
    const seen = new Set();
    let t = 0;
    for (let b = 0; b < 30; b++) {
      const out = block({ [IN_CLOCK]: () => (t++ % 96 >= 48 ? 5 : 0) });
      for (const v of out[A]) seen.add(Math.round(v / 7 * 255));
    }
    const max = Math.max(...seen);
    assert.ok(max >= 39);
    for (let p = 0; p <= max; p++) assert.ok(seen.has(p), `falta el paso ${p}`);
  });
});

describe('la fila 110 del panel 6: la tensión del mando Clock Rate', () => {
  const FILA_110 = 0;

  it('va de 0 V a −12 V al girar a la derecha, como en el plano D100-23 C1', () => {
    for (const [dial, volts] of [[0, 0], [5, -6], [10, -12]]) {
      send({ type: 'setClockRate', value: dial });
      near(block()[FILA_110][0], volts, 1e-5, `mando a ${dial}`);
    }
  });

  it('no depende del reloj ni del Master Reset ni de Test O/P', () => {
    send({ type: 'setClockRate', value: 3 });
    press('testOP');
    near(block()[FILA_110][0], -3.6, 1e-5);
    press('masterReset');
    near(block()[FILA_110][0], -3.6, 1e-5);
  });
});
