import '../mocks/localStorage.mock.js';
import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

import { createMockAudioContext, createMockAudioWorkletNode } from '../mocks/audioContext.mock.js';

globalThis.AudioWorkletNode = class MockAudioWorkletNode {
  constructor(ctx, name, options) {
    return createMockAudioWorkletNode(name, options);
  }
};

const { NoiseModule } = await import('../../src/assets/js/modules/noise.js');
const { noiseConfig } = await import('../../src/assets/js/configs/index.js');

describe('NoiseModule', () => {
  let module;
  const mando = (nombre) => module.workletNode.parameters.get(nombre).value;

  beforeEach(() => {
    module = new NoiseModule({ audioCtx: createMockAudioContext() }, 'panel3-noise-1');
  });

  it('un worklet que lleva el circuito entero y es la salida, aunque no haya arrancado', () => {
    const nodo = module.getOutputNode();
    assert.equal(nodo._name, 'noise-generator');
    assert.deepEqual(nodo._options.processorOptions.circuito, noiseConfig.circuito);
    module.start();
    assert.equal(module.workletNode, nodo);
    assert.equal(module.outputs.length, 1);
  });

  it('Colour va de −1 a +1 y Level es un 10K LOG; ninguno se sale', () => {
    module.start();
    module.setColour(0);
    assert.equal(mando('colour'), -1);
    module.setColour(12);
    assert.equal(mando('colour'), 1);
    module.setLevel(5);
    assert.ok(mando('level') > 0.05 && mando('level') < 0.1);
    module.setLevel(15);
    assert.equal(module.getLevel(), 10);
    assert.equal(mando('level'), 1);
  });

  it('lo que se mueva dormido llega al despertar', () => {
    module.start();
    module.setDormant(true);
    module.setLevel(10);
    module.setColour(10);
    assert.equal(mando('level'), 1, 'ya dormido: en Firefox el aviso de despertar llega antes que los valores');
    module.setDormant(false);
    assert.equal(mando('level'), 1);
    assert.equal(mando('colour'), 1);
  });

  it('se para y se vuelve a arrancar', () => {
    module.start();
    module.stop();
    assert.equal(module.workletNode, null);
    module.start();
    assert.ok(module.workletNode);
    assert.equal(module.outputs.length, 1);
  });
});
