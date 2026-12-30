import '../mocks/localStorage.mock.js';
import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

import { createMockAudioContext, createMockAudioWorkletNode } from '../mocks/audioContext.mock.js';

globalThis.AudioWorkletNode = class MockAudioWorkletNode {
  constructor(ctx, name, options) {
    return createMockAudioWorkletNode(name, options);
  }
};

const { RingModulatorModule } = await import('../../src/assets/js/modules/ringModulator.js');
const { ringModulatorConfig } = await import('../../src/assets/js/configs/index.js');

describe('RingModulatorModule', () => {
  let module;
  const nivel = () => module.workletNode.parameters.get('level').value;

  beforeEach(() => {
    module = new RingModulatorModule({ audioCtx: createMockAudioContext() }, 'ring-mod-2', { index: 2 });
  });

  it('dos entradas y un worklet que lleva el circuito entero y es la salida', () => {
    module.start();
    const { _name, _options } = module.workletNode;
    assert.equal(_name, 'ring-modulator');
    assert.equal(_options.numberOfInputs, 2);
    assert.deepEqual(_options.processorOptions.circuito, ringModulatorConfig.circuito);
    assert.equal(module.outputs.length, 1);
    assert.equal(module.outputs[0].index, 1);
    assert.equal(module.outputs[0].kind, 'ringModulator');
    assert.equal(module.outputs[0].node, module.getOutputNode());
    assert.equal(module.getOutputNode(), module.workletNode);
  });

  it('las entradas se piden por su letra, aunque no haya arrancado', () => {
    assert.ok(module.getInputNode('A'));
    assert.ok(module.getInputNode('B'));
    assert.notStrictEqual(module.getInputNode('A'), module.getInputNode('B'));
    assert.equal(module.getInputNode('C'), null);
  });

  it('Level es un 10K LOG que va al worklet, y no se sale de 0 a 10', () => {
    module.start();
    assert.equal(nivel(), 0);
    module.setLevel(5);
    assert.ok(nivel() > 0.05 && nivel() < 0.1);
    module.setLevel(15);
    assert.equal(module.values.level, 10);
    assert.equal(nivel(), 1);
  });

  it('lo que se mueva dormido llega al despertar', () => {
    module.start();
    module.setDormant(true);
    module.setLevel(10);
    assert.equal(nivel(), 1, 'ya dormido: en Firefox el aviso de despertar llega antes que los valores');
    module.setDormant(false);
    assert.equal(nivel(), 1);
  });

  it('stop desmonta y se puede volver a arrancar', () => {
    module.stop();
    module.start();
    module.stop();
    assert.equal(module.workletNode, null);
    assert.equal(module.outputs.length, 0);
    module.start();
    assert.ok(module.workletNode);
  });
});
