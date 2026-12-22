/**
 * Cadena de salida del motor: el nivel cuando un canal tiene CV (VCA en
 * worklet) y el filtro de tono al volver a 0.
 *
 * Son los pasos de un estado a otro, que es donde se colaban los fallos:
 * poner el CV, dormirse y despertar, ir de −5 a 0 de golpe.
 */

import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import '../mocks/localStorage.mock.js';
import { createMockAudioContext } from '../mocks/audioContext.mock.js';

const { AudioEngine } = await import('../../src/assets/js/core/engine.js');

/** Ganancia del VCA en worklet: 10 dB por voltio (CEM 3330). */
const gananciaDelVca = (voltios) => Math.pow(10, (voltios * 10) / 20);

let ctx;
let engine;

beforeEach(async () => {
  ctx = createMockAudioContext({ maxChannelCount: 2 });
  engine = new AudioEngine({ outputChannels: 8 });
  engine.start({ audioContext: ctx });
  await engine._workletLoadPromise;
  engine.workletReady = true;
});

const dialVoltage = (bus) => engine.outputBuses[bus].vcaWorklet.parameters.get('dialVoltage').value;

describe('Nivel de salida con CV en el canal', () => {
  for (const nivel of [1, 0.5, 0.25, 0.1, 0.01, 0.0001]) {
    it(`conectar un CV no cambia el nivel que ya había (${nivel})`, () => {
      engine.setOutputLevel(0, nivel);
      assert.equal(engine.connectOutputLevelCV(0, ctx.createGain()), true);

      const ganancia = gananciaDelVca(dialVoltage(0));
      assert.ok(Math.abs(ganancia / nivel - 1) < 0.01, `se pidió ${nivel} y sale ${ganancia}`);
    });
  }

  it('mover el fader con el CV puesto da el mismo nivel que sin él', () => {
    engine.connectOutputLevelCV(0, ctx.createGain());
    engine.setOutputLevel(0, 0.3, { ramp: 0.01 });
    assert.ok(Math.abs(gananciaDelVca(dialVoltage(0)) - 0.3) < 0.003);
  });

  it('al despertar, el nivel se aplica una sola vez: levelNode sigue en 1', () => {
    const bus = engine.outputBuses[0];
    engine.setOutputLevel(0, 0.5);
    engine.connectOutputLevelCV(0, ctx.createGain());
    assert.equal(bus.levelNode.gain.value, 1);

    bus.setDormant(true);
    bus.setDormant(false);
    assert.equal(bus.levelNode.gain.value, 1, 'el nivel lo pone el VCA; aquí se aplicaría otra vez');
  });

  it('sin CV, al despertar levelNode recupera el nivel del fader', () => {
    const bus = engine.outputBuses[0];
    bus.setDormant(true);
    engine.outputLevels[0] = 0.4;
    bus.setDormant(false);
    assert.equal(bus.levelNode.gain.value, 0.4);
  });
});

describe('Filtro de salida al volver a 0', () => {
  const posicion = (bus) => engine.outputBuses[bus].filterNode.parameters.get('filterPosition').value;

  for (const desde of [-5, 5, 2.5]) {
    it(`de ${desde} a 0 de golpe (reinicio, patch, deshacer) queda plano`, () => {
      engine.setOutputFilter(0, desde);
      engine.setOutputFilter(0, 0);
      assert.equal(posicion(0), 0);
    });
  }

  it('también si el ahorro de filtros se activa con el filtro ya en 0', () => {
    engine.setFilterBypassEnabled(false);
    engine.setOutputFilter(0, -5);
    engine.setOutputFilter(0, 0);
    engine.setFilterBypassEnabled(true);
    assert.equal(posicion(0), 0);
  });
});
