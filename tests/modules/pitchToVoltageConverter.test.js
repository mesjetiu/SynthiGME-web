import '../mocks/localStorage.mock.js';
import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

import { createMockAudioContext, createMockAudioWorkletNode } from '../mocks/audioContext.mock.js';

globalThis.AudioWorkletNode = class MockAudioWorkletNode {
  constructor(ctx, name, options) {
    return createMockAudioWorkletNode(name, options);
  }
};

const { PitchToVoltageConverterModule } = await import('../../src/assets/js/modules/pitchToVoltageConverter.js');
const { pitchToVoltageConverterConfig: config } = await import('../../src/assets/js/configs/index.js');
const { getPVCRangeTooltipInfo } = await import('../../src/assets/js/utils/tooltipUtils.js');

describe('PitchToVoltageConverterModule', () => {
  let module;
  const spread = () => module.workletNode.parameters.get('spread').value;

  beforeEach(() => {
    module = new PitchToVoltageConverterModule({ audioCtx: createMockAudioContext() }, 'panel4-pvc');
  });

  it('un worklet que lleva el circuito entero, y es la entrada y la salida', () => {
    const nodo = module.getInputNode('audio');
    assert.equal(nodo._name, 'pitch-to-voltage-converter');
    assert.deepEqual(nodo._options.processorOptions.circuito, config.circuito);
    module.start();
    assert.equal(module.getOutputNode('voltage'), nodo);
    assert.deepEqual([module.inputs.length, module.outputs.length], [1, 1]);
    assert.equal(module.getInputNode('otra'), null);
    assert.equal(module.getOutputNode('otra'), null);
  });

  it('su columna del panel 5 y su fila del 6', () => {
    assert.equal(config.matrixCol.input, 50);
    assert.equal(config.matrixRow.voltage, 121);
  });

  it('de serie, a 10: una octava por octava. A 5, media; a 0, nada: no invierte', () => {
    module.start();
    assert.equal(module.values.range, 10);
    assert.equal(module.workletNode._options.parameterData.spread, 1);
    module.setRange(5);
    assert.equal(spread(), 0.5);
    module.setRange(-2);
    assert.equal(spread(), 0);
    module.setRange(15);
    assert.deepEqual([module.values.range, spread()], [10, 1]);
    assert.equal(getPVCRangeTooltipInfo()(0.5, 5), '0.50 oct/oct · 0.50 V/oct');
  });

  it('lo que se mueva dormido llega al despertar', () => {
    module.start();
    module.setRange(10);
    module.setDormant(true);
    module.setRange(3);
    assert.equal(spread(), 1);
    module.setDormant(false);
    assert.equal(spread(), 0.3);
  });

  it('se guarda y se restaura', () => {
    module.setRange(4);
    assert.deepEqual(module.serialize(), { range: 4 });
    module.deserialize({ range: 8 });
    module.deserialize({});
    module.deserialize(null);
    assert.equal(module.values.range, 8);
  });

  it('se para y se vuelve a arrancar', () => {
    module.start();
    module.stop();
    assert.equal(module.workletNode, null);
    module.start();
    assert.deepEqual([module.inputs.length, module.outputs.length], [1, 1]);
  });
});
