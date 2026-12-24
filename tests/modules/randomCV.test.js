import '../mocks/localStorage.mock.js';
import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

import { createMockAudioContext, createMockAudioWorkletNode } from '../mocks/audioContext.mock.js';

globalThis.AudioWorkletNode = class MockAudioWorkletNode {
  constructor(ctx, name, options) {
    return createMockAudioWorkletNode(name, options);
  }
};

const { RandomCVModule } = await import('../../src/assets/js/modules/randomCV.js');
const { randomVoltageConfig } = await import('../../src/assets/js/configs/index.js');

describe('RandomCVModule', () => {
  let module;
  const mando = (nombre) => module.workletNode.parameters.get(nombre).value;

  beforeEach(() => {
    module = new RandomCVModule({ audioCtx: createMockAudioContext() }, 'panel3-random-cv');
  });

  it('un worklet con el circuito entero y tres salidas, cada una con su nodo', () => {
    const nodos = ['voltage1', 'voltage2', 'key'].map((id) => module.getOutputNode(id));
    assert.equal(new Set(nodos).size, 3);
    assert.ok(nodos.every(Boolean));
    assert.equal(module.getOutputNode('nada'), null);
    const { _name, _options } = module.workletNode;
    assert.equal(_name, 'random-cv');
    assert.equal(_options.numberOfOutputs, 3);
    assert.deepEqual(_options.processorOptions.circuito, randomVoltageConfig.circuito);
    assert.deepEqual(module.outputs.map((o) => o.id), ['voltage1', 'voltage2', 'key']);
  });

  it('cada mando llega como lo da su potenciómetro, sin salirse', () => {
    module.start();
    module.setMean(5);
    assert.equal(mando('mean'), 12);
    module.setMean(-9);
    assert.equal(mando('mean'), -12);
    module.setVariance(-5);
    assert.equal(mando('variance'), 0);
    module.setVariance(5);
    assert.equal(mando('variance'), 1);
    module.setKeyLevel(-5);
    assert.equal(mando('key'), -1);
    module.setVoltage1Level(10);
    module.setVoltage2Level(5);
    assert.equal(mando('voltage1'), 1);
    assert.ok(mando('voltage2') > 0.05 && mando('voltage2') < 0.1);
  });

  it('lo que se mueva dormido llega al despertar', () => {
    module.start();
    module.setDormant(true);
    module.setMean(5);
    module.setKeyLevel(5);
    assert.equal(mando('mean'), 0);
    module.setDormant(false);
    assert.equal(mando('mean'), 12);
    assert.equal(mando('key'), 1);
  });
});
