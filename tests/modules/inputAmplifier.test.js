/**
 * Tests para modules/inputAmplifier.js — los ocho Input Amplifiers
 * (planos D100-12 C1 y W1/1): el LEVEL es un 10K LOG con dial de 0 a 10.
 */

import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

import '../mocks/localStorage.mock.js';
import { createMockAudioContext } from '../mocks/audioContext.mock.js';

const { InputAmplifierModule } = await import('../../src/assets/js/modules/inputAmplifier.js');
const { inputAmplifierConfig, treatmentConfig } = await import('../../src/assets/js/configs/index.js');

const db = (g) => 20 * Math.log10(g);

describe('InputAmplifierModule — LEVEL 10K LOG', () => {
  let amps;

  beforeEach(() => {
    amps = new InputAmplifierModule({ audioCtx: createMockAudioContext() }, 'input-amplifiers');
  });

  it('la config: dial de 0 a 10, cerrado, con la curva de los retornos (es la misma placa)', () => {
    const k = inputAmplifierConfig.knobs.level;
    assert.deepEqual([k.min, k.max, k.initial, k.curve], [0, 10, 0, 'log']);
    assert.equal(inputAmplifierConfig.audio.levelLogBase, treatmentConfig.audio.levelLogBase);
  });

  it('a 10, ×3,55 sobre los 6,9 V de la tarjeta; a 5, 21 dB menos; a 0, silencio', async () => {
    await amps.start();
    amps.setLevel(0, 10);
    amps.setLevel(1, 5);
    amps.setLevel(2, 0);
    const { tope } = inputAmplifierConfig.placa;
    assert.ok(Math.abs(amps.gainNodes[0].gain.value * tope - 6.9 * 3.5532) < 0.001);
    assert.ok(Math.abs(db(amps.gainNodes[1].gain.value / amps.gainNodes[0].gain.value) - (-20.9)) < 0.1);
    assert.equal(amps.gainNodes[2].gain.value, 0);
  });

  it('a la matriz sale lo que da la placa, que no pasa de 10,5 V', async () => {
    await amps.start();
    const sale = amps.getOutputNode(4);
    assert.equal(amps.getInputNode(4)._connections[0].destination, sale);
    assert.deepEqual([...sale.curve], [-2.625, 2.625]);
    assert.equal(amps.outputs[4].node, sale);
  });

  it('getLevel devuelve la posición del mando, recortada a 0-10', () => {
    amps.setLevel(0, 7.5);
    amps.setLevel(1, 14);
    amps.setLevel(2, -1);
    assert.deepEqual([0, 1, 2].map(i => amps.getLevel(i)), [7.5, 10, 0]);
  });

  it('el mando movido antes de arrancar se aplica al crear los nodos', async () => {
    amps.setLevel(3, 5);
    await amps.start();
    assert.equal(amps.gainNodes[3].gain.value, amps.levelToGain(5));
  });

  it('al despertar recupera la ganancia del mando, no el número del dial', async () => {
    await amps.start();
    amps.setLevel(0, 5);
    amps.setDormant(true);
    assert.equal(amps.gainNodes[0].gain.value, 0);
    amps.setLevel(1, 7);                        // dormido: se guarda, no suena
    assert.equal(amps.gainNodes[1].gain.value, 0);
    amps.setDormant(false);
    assert.equal(amps.gainNodes[1].gain.value, amps.levelToGain(7));
    assert.equal(amps.gainNodes[0].gain.value, amps.levelToGain(5));
  });
});
