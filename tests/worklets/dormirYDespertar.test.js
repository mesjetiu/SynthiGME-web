/**
 * Lo que hacen los worklets al dormirse, al despertar y al quedarse sin entrada.
 *
 * - Reverb y eco: al dormirse vacían la cola. Antes la congelaban y la
 *   soltaban al volver a conectar un pin, aunque hubieran pasado minutos.
 * - Filtros: dormidos no calculan. Antes hacían la cuenta entera y ponían
 *   ceros al final: ocho filtros gastando procesador sin estar conectados.
 * - Mix de la reverb: gira sin escalones.
 * - Voltímetro (output-filter): sin entrada manda ceros. Antes callaba y la
 *   aguja se quedaba clavada en el último valor.
 */

import { describe, it, before } from 'node:test';
import assert from 'node:assert/strict';

const BLOCK = 128;
const processors = {};

before(async () => {
  globalThis.sampleRate = 48000;
  globalThis.AudioWorkletProcessor = class {
    constructor() {
      this.port = { onmessage: null, sent: [], postMessage(m) { this.sent.push(m); } };
    }
  };
  globalThis.registerProcessor = (name, cls) => { processors[name] = cls; };
  for (const f of ['springReverb', 'echoADL', 'synthiFilter', 'outputFilter']) {
    await import(`../../src/assets/js/worklets/${f}.worklet.js?dormir`);
  }
});

const PARAMS = {
  'spring-reverb': { mixControl: new Float32Array([0]) },
  'echo-adl': { delayCV: new Float32Array([0]), mixCV: new Float32Array([0]) },
  'synthi-filter': { cutoffControl: new Float32Array([0]), response: new Float32Array([8]) },
  'output-filter': { filterPosition: new Float32Array([0]) }
};

const send = (p, data) => p.port.onmessage({ data });

/** Pasa `blocks` bloques con entrada constante `value` (null = desconectado). */
function run(name, p, blocks, value = null) {
  const all = new Float32Array(blocks * BLOCK);
  for (let b = 0; b < blocks; b++) {
    const out = new Float32Array(BLOCK);
    const input = value === null ? [] : [new Float32Array(BLOCK).fill(value)];
    assert.equal(p.process([input], [[out]], PARAMS[name]), true);
    all.set(out, b * BLOCK);
  }
  return all;
}

const peak = a => a.reduce((m, x) => Math.max(m, Math.abs(x)), 0);

describe('dormir vacía la cola', () => {
  for (const [name, setup] of [
    ['spring-reverb', p => send(p, { type: 'setMix', value: 10 })],
    ['echo-adl', p => { send(p, { type: 'setMix', value: 10 }); send(p, { type: 'setFeedback', value: 8 }); }]
  ]) {
    it(`${name}: al despertar sin entrada no suena lo de antes`, () => {
      const p = new processors[name]();
      setup(p);
      run(name, p, 300, 0.8);
      const tail = peak(run(name, p, 4));
      assert.ok(tail > 0.05, `la prueba necesita una cola que se oiga (${tail})`);
      send(p, { type: 'setDormant', dormant: true });
      assert.equal(peak(run(name, p, 4)), 0);
      send(p, { type: 'setDormant', dormant: false });
      const after = peak(run(name, p, 400));
      assert.ok(after < 0.005, `al despertar sale la cola antigua: ${after}`);
    });
  }
});

describe('filtros dormidos', () => {
  it('no calculan nada y al despertar vuelven a autooscilar', () => {
    const p = new processors['synthi-filter']();
    run('synthi-filter', p, 100);
    send(p, { type: 'setDormant', dormant: true });
    const tanh = Math.tanh;
    let calls = 0;
    Math.tanh = x => { calls++; return tanh(x); };
    try {
      assert.equal(peak(run('synthi-filter', p, 4)), 0);
    } finally {
      Math.tanh = tanh;
    }
    assert.equal(calls, 0);
    send(p, { type: 'setDormant', dormant: false });
    run('synthi-filter', p, 200);
    assert.ok(peak(run('synthi-filter', p, 20)) > 0.1);
  });
});

describe('Mix de la reverb', () => {
  it('arranca en su sitio, sin rampa desde 0', () => {
    const p = new processors['spring-reverb']();
    send(p, { type: 'setMix', value: 10 });
    // Todo reverb: la directa no asoma antes de que vuelva el muelle
    const first = run('spring-reverb', p, 1, 0.5);
    const dry = Math.tanh(0.5 * 1.5);
    assert.ok(Math.abs(first[0]) < dry * 0.5, `asoma la directa: ${first[0]}`);
  });

  it('al girarlo no da escalones, y llega a su valor', () => {
    const p = new processors['spring-reverb']();
    send(p, { type: 'setMix', value: 0 });
    // Con entrada muda desde el principio y un solo escalón de señal, la directa
    // es constante: cualquier salto en la salida lo pone el mando.
    const before = run('spring-reverb', p, 1, 0.5);
    send(p, { type: 'setMix', value: 10 });
    const after = run('spring-reverb', p, 10, 0.5);
    const jump = Math.abs(after[0] - before[BLOCK - 1]);
    assert.ok(jump < 0.02, `escalón al girar el Mix: ${jump}`);
    assert.ok(run('spring-reverb', p, 60, 0.5) && Math.abs(p._mixSmooth - 10) < 0.01);
  });
});

describe('voltímetro sin entrada', () => {
  it('si el canal se queda sin entrada, la aguja recibe ceros', () => {
    const p = new processors['output-filter']();
    send(p, { type: 'enableMeter' });
    run('output-filter', p, 80, 0.7);
    assert.ok(p.port.sent.at(-1).meanAbs > 0.6);
    p.port.sent.length = 0;
    run('output-filter', p, 120);
    assert.ok(p.port.sent.length >= 2, 'sin entrada deja de mandar lecturas');
    assert.equal(p.port.sent.at(-1).meanAbs, 0);
    assert.equal(p.port.sent.at(-1).peak, 0);
  });
});
