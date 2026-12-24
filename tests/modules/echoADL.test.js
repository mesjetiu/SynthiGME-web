/**
 * Tests para echoADL.js — Módulo Echo A.D.L.
 *
 * Verifica: valores iniciales, cadena de nodos, mensajes al worklet de los
 * tres mandos, Level LOG, AudioParams de CV, dormancia y start/stop.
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

const { EchoADLModule } = await import('../../src/assets/js/modules/echoADL.js');
const { echoConfig } = await import('../../src/assets/js/configs/index.js');

describe('EchoADLModule', () => {
  let module;

  beforeEach(() => {
    const ctx = createMockAudioContext();
    module = new EchoADLModule({ audioCtx: ctx }, 'echo-adl', { sourceKind: 'echo' });
  });

  it('valores iniciales: delay 5, mix 0, feedback 0, level 0', () => {
    assert.deepEqual(module.values, { delay: 5, mix: 0, feedback: 0, level: 0 });
  });

  it('crea el worklet "echo-adl" con sus dos CV y los parámetros del config', () => {
    module.start();
    assert.equal(module.workletNode._name, 'echo-adl');
    assert.ok(module.getDelayCVParam());
    assert.ok(module.getMixCVParam());
    assert.notStrictEqual(module.getDelayCVParam(), module.getMixCVParam());
    const opts = module.workletNode._options.processorOptions;
    assert.equal(opts.bbdStages, 4096);
    assert.equal(opts.vcoMinHz, echoConfig.audio.vcoMinHz);
    assert.equal(opts.levelLogBase, undefined, 'la curva del mando se resuelve aquí');
    assert.equal(opts.outputGain, 11);
  });

  it('pasa los mandos de partida por processorOptions (sin esperar al puerto)', () => {
    module.values.delay = 7;
    module.values.mix = 2;
    module.values.feedback = 4;
    module.start();
    const opts = module.workletNode._options.processorOptions;
    assert.equal(opts.initialDelay, 7);
    assert.equal(opts.initialMix, 2);
    assert.equal(opts.initialFeedback, 4);
  });

  it('al arrancar manda al worklet los tres mandos', () => {
    module.start();
    const types = module.workletNode.port._messages.map(m => m.type);
    assert.deepEqual(types, ['setDelay', 'setMix', 'setFeedback']);
  });

  it('declara su salida con el kind "echo"', () => {
    module.start();
    assert.equal(module.outputs.length, 1);
    assert.equal(module.outputs[0].kind, 'echo');
    assert.strictEqual(module.outputs[0].node, module.getOutputNode());
  });

  for (const [method, type, key] of [
    ['setDelay', 'setDelay', 'delay'],
    ['setMix', 'setMix', 'mix'],
    ['setFeedback', 'setFeedback', 'feedback']
  ]) {
    it(`${method} recorta a 0-10 y lo manda al worklet`, () => {
      module.start();
      const messages = [];
      module.workletNode.port.postMessage = (msg) => messages.push(msg);
      module[method](12);
      assert.equal(module.values[key], 10);
      assert.deepEqual(messages.at(-1), { type, value: 10 });
    });
  }

  it('Level: curva LOG, 10 = ganancia unitaria, 0 = silencio', () => {
    assert.equal(module._levelDialToGain(10), 1);
    assert.equal(module._levelDialToGain(0), 0);
    assert.ok(module._levelDialToGain(5) < 0.15);
    module.start();
    module.setLevel(10);
    assert.equal(module.workletNode.parameters.get('level').value, 1);
    assert.equal(module.getOutputNode(), module.workletNode);
  });

  it('dormido no manda mensajes; al despertar reenvía los mandos', () => {
    module.start();
    module._isDormant = true;
    const messages = [];
    module.workletNode.port.postMessage = (msg) => messages.push(msg);
    module.setDelay(8);
    assert.equal(messages.length, 0);
    module._isDormant = false;
    module._onDormancyChange(false);
    assert.ok(messages.some(m => m.type === 'setDelay' && m.value === 8));
  });

  it('stop desmonta los nodos y permite volver a arrancar', () => {
    module.start();
    module.stop();
    assert.equal(module.workletNode, null);
    assert.equal(module.outputs.length, 0);
    module.start();
    assert.ok(module.workletNode);
  });
});
