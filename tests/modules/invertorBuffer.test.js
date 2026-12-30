/**
 * El Invertor/Buffer del panel 4 (planos D100-15 W1/2 y C1/2): las cuentas del
 * circuito, sus dos sitios en la matriz, el OSC y la cadena de nodos.
 */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { createMockAudioContext } from '../mocks/audioContext.mock.js';

Object.defineProperty(globalThis, 'localStorage', {
  configurable: true,
  writable: true,
  value: { getItem: () => null, setItem: () => {}, removeItem: () => {} }
});

const { InvertorBufferModule, invertorGain, invertorOffset } = await import('../../src/assets/js/modules/invertorBuffer.js');
const { InvertorBufferOSCSync, PARAM_TO_ADDRESS } = await import('../../src/assets/js/osc/oscInvertorBufferSync.js');
const { MODULE_PARAMETERS } = await import('../../src/assets/js/osc/oscAddressMap.js');
const { default: panel6 } = await import('../../src/assets/js/panelBlueprints/panel6.control.blueprint.js');

/**
 * El circuito, resuelto por nudos: IC3 suma e invierte; R9 100 Ω alimenta el mando de 10K y la entrada de
 * 4K7 de IC4, cuyas dos entradas están a la tensión del cursor.
 */
function plano(entra, gain, offset) {
  const x = (1 - gain / 5) / 2;
  const ic3 = -(entra + 12 * offset / 5);
  let v28 = ic3;
  for (let i = 0; i < 50; i++) v28 = ic3 - 100 * (v28 / 10000 + (v28 - x * v28) / 4700);
  return 2 * x * v28 - v28;
}

describe('Invertor/Buffer — el circuito', () => {
  it('a +5 sale lo que entra; a 0, nada; a −5, del revés', () => {
    assert.ok(invertorGain(5) > 0.96 && invertorGain(5) < 1);
    assert.equal(invertorGain(0), 0);
    assert.ok(invertorGain(-5) < -0.98 && invertorGain(-5) > -1);
  });

  it('las cuentas del módulo son las de los nudos', () => {
    for (const gain of [-5, -2, 0, 1.5, 5]) {
      for (const offset of [-2, 0, 1]) {
        const sale = (1 + invertorOffset(offset)) * invertorGain(gain);
        assert.ok(Math.abs(sale - plano(1, gain, offset)) < 1e-9, `gain ${gain}, offset ${offset}`);
      }
    }
  });

  it('Offset suma de −12 a +12 V, antes del Gain', () => {
    assert.equal(invertorOffset(5), 12);
    assert.equal(invertorOffset(-5), -12);
    assert.equal(invertorOffset(0), 0);
  });
});

describe('Invertor/Buffer — la cadena', () => {
  const nuevo = () => {
    const m = new InvertorBufferModule({ audioCtx: createMockAudioContext() });
    m.start();
    return m;
  };

  it('uno por uno hasta el tope, 10,5 V', () => {
    const m = nuevo();
    assert.ok(Math.abs(m.inputGain.gain.value * m.tope.curve.at(-1) - 1) < 1e-6);
    assert.equal(m.tope.curve.at(-1) * 4, 10.5);
  });

  it('guarda y repone sus mandos, y no traga lo que no es un número', () => {
    const m = nuevo();
    m.deserialize({ gain: -3, offset: 9 });
    m.setGain('');
    m.setOffset(NaN);
    assert.deepEqual(m.serialize(), { gain: -3, offset: 5 });
  });

  it('dormido calla, y al despertar vuelve donde esté el mando', () => {
    const m = nuevo();
    const puesto = [];
    m.levelGain.gain.setTargetAtTime = (v) => puesto.push(['rampa', v]);
    m.levelGain.gain.setValueAtTime = (v) => puesto.push(['de golpe', v]);
    m.setDormant(true);
    m.setGain(-5);
    m.setDormant(false);
    assert.deepEqual(puesto, [['de golpe', 0], ['de golpe', invertorGain(-5)]]);
  });
});

describe('Invertor/Buffer — la matriz y el OSC', () => {
  it('entra por la columna 65 y sale por la fila 122 del panel 6', () => {
    assert.equal(panel6.destinations.find(d => d.dest.kind === 'invertorBufferInput').colSynth, 65);
    assert.equal(panel6.sources.find(s => s.source.kind === 'invertorBuffer').rowSynth, 122);
  });

  it('/invertor/gain y /invertor/offset mueven su mando', () => {
    assert.deepEqual(Object.keys(MODULE_PARAMETERS.invertor.parameters), Object.keys(PARAM_TO_ADDRESS));
    const sync = new InvertorBufferOSCSync();
    const puesto = {};
    sync._app = { _invertorBufferUI: { knobs: { gain: { setValue: (v) => { puesto.gain = v; } } } } };
    sync._handleIncoming('gain', -2.5);
    assert.deepEqual(puesto, { gain: -2.5 });
    assert.equal(sync.shouldIgnoreOSC(), false);
  });
});
