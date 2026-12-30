import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

import {
  createMockAudioContext,
  createMockAudioWorkletNode
} from '../mocks/audioContext.mock.js';

Object.defineProperty(globalThis, 'localStorage', {
  configurable: true,
  writable: true,
  value: {
  getItem: () => null,
  setItem: () => {},
  removeItem: () => {}
  }
});

globalThis.AudioWorkletNode = class MockAudioWorkletNode {
  constructor(ctx, name, options) {
    return createMockAudioWorkletNode(name, options);
  }
};

const { SynthiFilterModule } = await import('../../src/assets/js/modules/synthiFilter.js');

describe('SynthiFilterModule', () => {
  let ctx;
  let engine;
  let module;

  beforeEach(() => {
    ctx = createMockAudioContext();
    engine = { audioCtx: ctx };
    module = new SynthiFilterModule(engine, 'flp1', {
      mode: 'lowpass',
      index: 1,
      sourceKind: 'filterLP'
    });
  });

  it('inicializa valores por defecto del banco 1982', () => {
    assert.deepEqual(module.values, {
      frequency: 5,
      response: 0,
      level: 0
    });
  });

  it('el mando suma 24 V de punta a punta: a 5, nada; una división, 2,4 V', () => {
    assert.equal(module._frequencyDialToControl(5), 0);
    assert.ok(Math.abs(module._frequencyDialToControl(6) * 4 - 2.4) < 1e-9);
    assert.ok(Math.abs(module._frequencyDialToControl(0) * 4 + 12) < 1e-9);
  });

  it('dial de nivel 10 equivale a ganancia unitaria', () => {
    assert.equal(module._levelDialToGain(10), 1);
  });

  it('el nivel usa ley logarítmica de entrada', () => {
    assert.ok(module._levelDialToGain(5) < 0.1);
  });

  it('start() crea el worklet, que es la entrada y la salida: los pines van derechos a él', () => {
    module.start();
    assert.ok(module.workletNode);
    assert.strictEqual(module.getInputNode(), module.workletNode);
    assert.equal(module.outputs.length, 1);
    assert.equal(module.outputs[0].node, module.workletNode);
  });

  it('expone AudioParam de cutoff CV', () => {
    module.start();
    assert.ok(module.getCutoffCVParam());
  });

  it('setFrequency actualiza el parámetro cutoffControl', () => {
    module.start();
    module.setFrequency(6.4);
    const param = module.workletNode.parameters.get('cutoffControl');
    assert.ok(param.value > 0);
  });

  it('setResponse actualiza el parámetro response', () => {
    module.start();
    module.setResponse(7.5);
    const param = module.workletNode.parameters.get('response');
    assert.equal(param.value, 7.5);
  });

  it('setLevel va al worklet con la curva del mando: el operacional que topa está detrás', () => {
    module.start();
    const nivel = module.workletNode.parameters.get('level');
    module.setLevel(4);
    assert.ok(nivel.value > 0 && nivel.value < 0.1);
    module.setLevel(10);
    assert.equal(nivel.value, 1);
  });

  it('getInputNode y getOutputNode hacen lazy init', () => {
    assert.ok(module.getInputNode());
    assert.ok(module.getOutputNode());
  });

  it('lo que se mueva dormido llega al despertar', () => {
    module.start();
    module.setDormant(true);
    module.setLevel(10);
    module.setFrequency(6);
    module.setResponse(7);
    const valor = (p) => module.workletNode.parameters.get(p).value;
    assert.equal(valor('level'), 1, 'ya dormido: en Firefox el aviso de despertar llega antes que los valores');
    module.setDormant(false);
    assert.equal(valor('level'), 1);
    assert.equal(valor('response'), 7);
    assert.ok(Math.abs(valor('cutoffControl') - 0.6) < 1e-9);
  });
});
