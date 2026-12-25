/**
 * MIC AMP (modules/microphoneAmp.js): dos amplificadores de micrófono, cada uno a un INPUT.
 */

import { beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import '../mocks/localStorage.mock.js';
import { createMockAudioContext } from '../mocks/audioContext.mock.js';

const { InputAmplifierModule } = await import('../../src/assets/js/modules/inputAmplifier.js');
const { MicrophoneAmps } = await import('../../src/assets/js/modules/microphoneAmp.js');
const { inputAmplifierConfig, microphoneAmpConfig } = await import('../../src/assets/js/configs/index.js');

const va = (nodo) => nodo._connections.map(c => c.destination);

describe('MIC AMP', () => {
  let entradas, micros;
  beforeEach(async () => {
    entradas = new InputAmplifierModule({ audioCtx: createMockAudioContext() }, 'input-amplifiers');
    micros = new MicrophoneAmps(() => entradas);
  });

  it('sin audio todavía, nada; después, cada uno a su INPUT, y una sola vez', async () => {
    assert.equal(micros.getInputNode(0), null);
    await entradas.start();
    const [uno, dos] = [micros.getInputNode(0), micros.getInputNode(1)];
    assert.equal(micros.getInputNode(0), uno);
    assert.equal(micros.getInputNode(2), null);
    assert.deepEqual(va(micros._amplis[0].tope), [entradas.getInputNode(0)]);
    assert.deepEqual(va(micros._amplis[1].tope), [entradas.getInputNode(1)]);
    assert.notEqual(uno, dos);
  });

  it('sube ×10 y topa donde un operacional a ±12 V', async () => {
    await entradas.start();
    const { gain } = micros.getInputNode(0);
    const { curve } = micros._amplis[0].tope;
    assert.ok(Math.abs(gain.value * curve[1] - microphoneAmpConfig.ganancia) < 1e-6);
    assert.ok(Math.abs(curve[1] * inputAmplifierConfig.placa.entra - 10.5) < 1e-6);
  });

  it('no deja pasar la continua, como los condensadores del plano', async () => {
    await entradas.start();
    const [condensadores] = va(micros.getInputNode(0));
    assert.equal(condensadores.type, 'highpass');
    assert.equal(condensadores.frequency.value, 4);
    assert.deepEqual(va(condensadores), [micros._amplis[0].tope]);
  });

  it('se lleva a otro INPUT, también antes de que haya audio', async () => {
    micros.setDestino(1, 5);
    await entradas.start();
    micros.getInputNode(1);
    assert.deepEqual(va(micros._amplis[1].tope), [entradas.getInputNode(5)]);
    micros.setDestino(1, 3);
    assert.equal(va(micros._amplis[1].tope).at(-1), entradas.getInputNode(3));
  });
});
