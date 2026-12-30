import '../mocks/localStorage.mock.js';
import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

import { createMockAudioContext, createMockAudioWorkletNode } from '../mocks/audioContext.mock.js';

globalThis.AudioWorkletNode = class MockAudioWorkletNode {
  constructor(ctx, name, options) {
    return createMockAudioWorkletNode(name, options);
  }
};

const { SpringReverbModule } = await import('../../src/assets/js/modules/springReverb.js');
const { reverberationConfig } = await import('../../src/assets/js/configs/index.js');

describe('SpringReverbModule', () => {
  let module;
  const valor = (p) => module.workletNode.parameters.get(p).value;

  beforeEach(() => {
    module = new SpringReverbModule({ audioCtx: createMockAudioContext() }, 'reverb-1');
  });

  it('un worklet que lleva el circuito entero, con los mandos en su sitio, y es la salida', () => {
    module.start();
    const { _name, _options } = module.workletNode;
    assert.equal(_name, 'spring-reverb');
    assert.deepEqual(_options.processorOptions.circuito, reverberationConfig.circuito);
    assert.deepEqual(_options.parameterData, { mixControl: -3, level: 0 });
    assert.equal(module.outputs.length, 1);
    assert.equal(module.outputs[0].kind, 'reverberation');
    assert.equal(module.outputs[0].node, module.getOutputNode());
    assert.equal(module.getOutputNode(), module.workletNode);
    assert.ok(module.getInputNode());
  });

  it('Mix suma de −12 a +12 V en el mismo sitio donde llega la matriz', () => {
    module.start();
    assert.equal(module.getMixCVParam(), module.workletNode.parameters.get('mixControl'));
    module.setMix(5);
    assert.equal(valor('mixControl') * 4, 0);
    module.setMix(12);
    assert.equal(module.values.mix, 10);
    assert.equal(valor('mixControl') * 4, 12);
  });

  it('Level es un 10K LOG que va al worklet', () => {
    module.start();
    module.setLevel(5);
    assert.ok(valor('level') > 0.05 && valor('level') < 0.1);
    module.setLevel(10);
    assert.equal(valor('level'), 1);
  });

  it('lo que se mueva dormida llega al despertar', () => {
    module.start();
    module.setDormant(true);
    module.setLevel(10);
    module.setMix(10);
    assert.equal(valor('level'), 1, 'ya dormido: en Firefox el aviso de despertar llega antes que los valores');
    module.setDormant(false);
    assert.equal(valor('level'), 1);
    assert.equal(valor('mixControl'), 3);
  });

  it('stop desmonta y se puede volver a arrancar', () => {
    module.start();
    module.stop();
    assert.equal(module.workletNode, null);
    assert.equal(module.outputs.length, 0);
    module.start();
    assert.ok(module.workletNode);
  });
});
