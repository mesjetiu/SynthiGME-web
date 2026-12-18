/**
 * Tests para treatment.js — los envíos y retornos para equipo externo
 * (panel 2; planos D100-10 y D100-12)
 *
 * Verifica: la cadena de nodos, que el mando LEVEL sea 10K LOG con ganancia 1
 * al tope, que el nodo nazca con el valor del mando (sin rampa desde otro),
 * los kinds e índices que usa el enrutado, la dormancia, la serialización y
 * start/stop.
 */

import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

import { createMockAudioContext } from '../mocks/audioContext.mock.js';

Object.defineProperty(globalThis, 'localStorage', {
  configurable: true,
  writable: true,
  value: { getItem: () => null, setItem: () => {}, removeItem: () => {} }
});

const { TreatmentSendModule, TreatmentReturnModule } = await import('../../src/assets/js/modules/treatment.js');
const { treatmentConfig } = await import('../../src/assets/js/configs/index.js');
const { dialToLogGain } = await import('../../src/assets/js/utils/audioConversions.js');

const makeEngine = () => ({ audioCtx: createMockAudioContext() });

describe('treatment.config — lo que dice el plano', () => {
  it('cuatro envíos y cuatro retornos', () => {
    assert.equal(treatmentConfig.count, 4);
  });

  it('envíos en las columnas 44-47 y retornos en las filas 83-86 del panel 5', () => {
    assert.deepEqual(treatmentConfig.matrix.panel5.sendInput.colSynth, [44, 45, 46, 47]);
    assert.deepEqual(treatmentConfig.matrix.panel5.returnOutput.rowSynth, [83, 84, 85, 86]);
  });

  it('LEVEL 10K LOG en los dos, de 0 a 10, empezando cerrado', () => {
    for (const key of ['sendLevel', 'returnLevel']) {
      const k = treatmentConfig.knobs[key];
      assert.equal(k.min, 0);
      assert.equal(k.max, 10);
      assert.equal(k.initial, 0);
      assert.equal(k.curve, 'log');
    }
    assert.equal(treatmentConfig.audio.levelLogBase, 100);
  });

  it('las ganancias del plano: ×(1 + 12K/4K7) ≈ ×3,55 tras el mando', () => {
    assert.ok(Math.abs(treatmentConfig.audio.sendGainV - 3.553) < 0.001);
    assert.ok(Math.abs(treatmentConfig.audio.returnGainV - 3.553) < 0.001);
  });
});

for (const [name, ModuleClass, inKind, outKind] of [
  ['TreatmentSendModule', TreatmentSendModule, 'treatmentSendInput', 'treatmentSendOut'],
  ['TreatmentReturnModule', TreatmentReturnModule, 'treatmentReturnIn', 'treatmentReturn']
]) {
  describe(name, () => {
    let module;

    beforeEach(() => {
      module = new ModuleClass(makeEngine(), 'treatment-x-3', 2);
    });

    it('nombre con su número y mando cerrado', () => {
      assert.match(module.name, /3$/);
      assert.deepEqual(module.values, { level: 0 });
    });

    it('cadena: entrada → LEVEL → salida, la entrada a ganancia 1', () => {
      module.start();
      assert.equal(module.isStarted, true);
      assert.equal(module.inputGain.gain.value, 1);
      assert.strictEqual(module.inputGain._connections[0].destination, module.levelGain);
      assert.strictEqual(module.getOutputNode(), module.levelGain);
      assert.strictEqual(module.getInputNode(), module.inputGain);
    });

    it('declara entrada y salida con su kind y su índice', () => {
      module.start();
      assert.equal(module.inputs[0].kind, inKind);
      assert.equal(module.inputs[0].index, 2);
      assert.strictEqual(module.inputs[0].node, module.inputGain);
      assert.equal(module.outputs[0].kind, outKind);
      assert.equal(module.outputs[0].index, 2);
      assert.strictEqual(module.outputs[0].node, module.levelGain);
    });

    it('el nodo nace con el valor del mando, sin rampa', () => {
      const m = new ModuleClass(makeEngine(), 'treatment-x-1', 0, { initialLevel: 7 });
      m.start();
      assert.equal(m.levelGain.gain.value, dialToLogGain(7, 100));
      assert.equal(m.levelGain.gain._calls.setTargetAtTime, 0);
    });

    it('LEVEL al tope: ganancia 1; a 0: silencio; a 5: −21 dB (curva LOG)', () => {
      module.start();
      module.setLevel(10);
      assert.equal(module.levelGain.gain.value, 1);
      module.setLevel(0);
      assert.equal(module.levelGain.gain.value, 0);
      module.setLevel(5);
      const db = 20 * Math.log10(module.levelGain.gain.value);
      assert.ok(Math.abs(db - (-20.9)) < 0.1, `a 5 da ${db.toFixed(1)} dB`);
    });

    it('setLevel recorta a 0-10 e ignora lo que no es número', () => {
      module.setLevel(14);
      assert.equal(module.getLevel(), 10);
      module.setLevel(-3);
      assert.equal(module.getLevel(), 0);
      module.setLevel('abc');
      assert.equal(module.getLevel(), 0);
    });

    it('setLevel antes de arrancar se guarda y se aplica al crear los nodos', () => {
      module.setLevel(10);
      module.start();
      assert.equal(module.levelGain.gain.value, 1);
    });

    it('dormido: salida a 0; al despertar, la del mando', () => {
      module.start();
      module.setLevel(10);
      module.setDormant(true);
      assert.equal(module.levelGain.gain.value, 0);
      module.setLevel(8);                       // dormido: se guarda, no suena
      assert.equal(module.levelGain.gain.value, 0);
      module.setDormant(false);
      assert.equal(module.levelGain.gain.value, dialToLogGain(8, 100));
    });

    it('si nace dormido, nace en silencio', () => {
      module.setLevel(10);
      module.setDormant(true);
      module.start();
      assert.equal(module.levelGain.gain.value, 0);
    });

    it('serializa y restaura el LEVEL', () => {
      module.setLevel(6.5);
      assert.deepEqual(module.serialize(), { level: 6.5 });
      const other = new ModuleClass(makeEngine(), 'treatment-x-3', 2);
      other.deserialize({ level: 6.5 });
      assert.equal(other.getLevel(), 6.5);
    });

    it('stop desconecta y deja el módulo listo para volver a arrancar', () => {
      module.start();
      module.stop();
      assert.equal(module.isStarted, false);
      assert.equal(module.inputGain, null);
      assert.equal(module.inputs.length, 0);
      assert.equal(module.outputs.length, 0);
      module.start();
      assert.equal(module.isStarted, true);
      assert.equal(module.inputs.length, 1);
    });
  });
}
