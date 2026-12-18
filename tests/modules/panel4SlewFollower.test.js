/**
 * Tests para slewLimiter.js y envelopeFollower.js — módulos del panel 4
 *
 * Verifica: valores iniciales, cadena de nodos, kinds e índices de entradas y
 * salidas (los que usa el enrutado de las matrices), el AudioParam de SLEW
 * CONTROL, mensajes al worklet, dormancia, serialización y start/stop.
 */

import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

import {
  createMockAudioContext,
  createMockAudioWorkletNode
} from '../mocks/audioContext.mock.js';

Object.defineProperty(globalThis, 'localStorage', {
  configurable: true,
  writable: true,
  value: { getItem: () => null, setItem: () => {}, removeItem: () => {} }
});

globalThis.AudioWorkletNode = class MockAudioWorkletNode {
  constructor(ctx, name, options) {
    return createMockAudioWorkletNode(name, options);
  }
};

const { SlewLimiterModule } = await import('../../src/assets/js/modules/slewLimiter.js');
const { EnvelopeFollowerModule } = await import('../../src/assets/js/modules/envelopeFollower.js');
const { slewLimiterConfig, envelopeFollowerConfig } = await import('../../src/assets/js/configs/index.js');

describe('SlewLimiterModule', () => {
  let module;

  beforeEach(() => {
    module = new SlewLimiterModule({ audioCtx: createMockAudioContext() }, 'panel4-slew-2', 1);
  });

  it('valor inicial: Slew Rate a 0 (lo más rápido)', () => {
    assert.deepEqual(module.values, { rate: 0 });
    assert.equal(module.name, 'Slew Limiter 2');
  });

  it('crea el worklet "slew-limiter" con el CV y los parámetros del config', () => {
    module.start();
    assert.equal(module.workletNode._name, 'slew-limiter');
    assert.ok(module.getSlewCVParam());
    const opts = module.workletNode._options.processorOptions;
    assert.equal(opts.abcOhm, slewLimiterConfig.audio.abcOhm);
    assert.equal(opts.integratorF, 1e-7);
  });

  it('el worklet nace con el mando que tenga el módulo (processorOptions.initialRate)', () => {
    module.setRate(6);
    module.start();
    assert.equal(module.workletNode._options.processorOptions.initialRate, 6);
  });

  it('declara entrada y salida con su kind y su índice', () => {
    module.start();
    assert.equal(module.inputs[0].kind, 'slewLimiterInput');
    assert.equal(module.inputs[0].index, 1);
    assert.strictEqual(module.inputs[0].node, module.getInputNode());
    assert.equal(module.outputs[0].kind, 'slewLimiter');
    assert.equal(module.outputs[0].index, 1);
    assert.strictEqual(module.outputs[0].node, module.getOutputNode());
  });

  it('getInputNode crea los nodos si aún no existen', () => {
    assert.ok(module.getInputNode());
    assert.ok(module.workletNode);
  });

  it('al arrancar manda el mando al worklet', () => {
    module.start();
    assert.deepEqual(module.workletNode.port._messages.map(m => m.type), ['setRate']);
  });

  it('setRate recorta a 0-10 y lo manda al worklet', () => {
    module.start();
    const messages = [];
    module.workletNode.port.postMessage = (msg) => messages.push(msg);
    module.setRate(14);
    assert.equal(module.values.rate, 10);
    assert.deepEqual(messages.at(-1), { type: 'setRate', value: 10 });
  });

  it('dormido no manda mensajes; al despertar reenvía el mando', () => {
    module.start();
    module._isDormant = true;
    const messages = [];
    module.workletNode.port.postMessage = (msg) => messages.push(msg);
    module.setRate(6);
    assert.equal(messages.length, 0);
    module._isDormant = false;
    module._onDormancyChange(false);
    assert.ok(messages.some(m => m.type === 'setDormant' && m.dormant === false));
    assert.ok(messages.some(m => m.type === 'setRate' && m.value === 6));
  });

  it('serializa y restaura el mando', () => {
    module.setRate(3.5);
    assert.deepEqual(module.serialize(), { rate: 3.5 });
    const other = new SlewLimiterModule({ audioCtx: createMockAudioContext() }, 'x', 0);
    other.deserialize({ rate: 7 });
    assert.equal(other.values.rate, 7);
  });

  it('stop desmonta los nodos y permite volver a arrancar', () => {
    module.start();
    module.stop();
    assert.equal(module.workletNode, null);
    assert.equal(module.outputs.length, 0);
    assert.equal(module.inputs.length, 0);
    module.start();
    assert.ok(module.workletNode);
  });
});

describe('EnvelopeFollowerModule', () => {
  let module;

  beforeEach(() => {
    module = new EnvelopeFollowerModule({ audioCtx: createMockAudioContext() }, 'panel4-envelope-follower-1', 0);
  });

  it('valor inicial: Range a 5 (salida nula, como el config)', () => {
    assert.equal(envelopeFollowerConfig.knobs.level.initial, 5);
    assert.deepEqual(module.values, { level: 5 });
    assert.equal(module.name, 'Envelope Follower 1');
  });

  it('crea el worklet "envelope-follower" con los parámetros del config', () => {
    module.start();
    assert.equal(module.workletNode._name, 'envelope-follower');
    const opts = module.workletNode._options.processorOptions;
    assert.equal(opts.inputOhm, 110000);
    assert.equal(opts.diodeIs, envelopeFollowerConfig.audio.diodeIs);
    assert.equal(opts.initialLevel, 5);
  });

  it('declara entrada y salida con su kind y su índice', () => {
    module.start();
    assert.equal(module.inputs[0].kind, 'envelopeFollowerInput');
    assert.equal(module.inputs[0].index, 0);
    assert.equal(module.outputs[0].kind, 'envelopeFollower');
    assert.equal(module.outputs[0].index, 0);
  });

  it('setLevel recorta a 0-10 y lo manda al worklet', () => {
    module.start();
    const messages = [];
    module.workletNode.port.postMessage = (msg) => messages.push(msg);
    module.setLevel(-2);
    assert.equal(module.values.level, 0);
    assert.deepEqual(messages.at(-1), { type: 'setLevel', value: 0 });
  });

  it('dormido no manda mensajes; al despertar reenvía el mando', () => {
    module.start();
    module._isDormant = true;
    const messages = [];
    module.workletNode.port.postMessage = (msg) => messages.push(msg);
    module.setLevel(9);
    assert.equal(messages.length, 0);
    module._isDormant = false;
    module._onDormancyChange(false);
    assert.ok(messages.some(m => m.type === 'setLevel' && m.value === 9));
  });

  it('serializa y restaura el mando', () => {
    module.setLevel(8);
    assert.deepEqual(module.serialize(), { level: 8 });
    module.deserialize({ level: 2 });
    assert.equal(module.values.level, 2);
  });

  it('stop desmonta los nodos y permite volver a arrancar', () => {
    module.start();
    module.stop();
    assert.equal(module.workletNode, null);
    module.start();
    assert.ok(module.workletNode);
  });
});
