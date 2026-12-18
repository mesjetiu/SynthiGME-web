/**
 * Tests para osc/oscTreatmentSync.js — envíos y retornos externos (panel 2)
 *
 * /send/{1-4}/level y /return/{1-4}/level, las mismas direcciones que usaba
 * el quark de SuperCollider. Lo que llega por OSC se le pone al mando del
 * panel 2, que es el que mueve el módulo de audio.
 */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { MODULE_PARAMETERS as ADDRESS_MAP } from '../../src/assets/js/osc/oscAddressMap.js';
import { TreatmentOSCSync, INSTANCE_COUNT } from '../../src/assets/js/osc/oscTreatmentSync.js';

function fakeKnob() {
  const knob = { value: null, setValue: (v) => { knob.value = v; } };
  return knob;
}

describe('TreatmentOSCSync', () => {
  it('cuatro envíos y cuatro retornos, LEVEL de 0 a 10, como en oscAddressMap', () => {
    assert.equal(INSTANCE_COUNT, 4);
    assert.equal(ADDRESS_MAP.send.count, 4);
    assert.equal(ADDRESS_MAP.return.count, 4);
    assert.deepEqual(ADDRESS_MAP.send.parameters.level, { type: 'float', min: 0, max: 10 });
    assert.deepEqual(ADDRESS_MAP.return.parameters.level, { type: 'float', min: 0, max: 10 });
  });

  it('un mensaje entrante mueve el mando de su envío (y no el de un retorno)', () => {
    const sync = new TreatmentOSCSync();
    const s4 = fakeKnob();
    const r4 = fakeKnob();
    sync._app = {
      _treatmentSendUIs: { 'extTreatmentSend4-module': { knobs: { level: s4 } } },
      _treatmentReturnUIs: { 'extTreatmentReturn4-module': { knobs: { level: r4 } } }
    };
    sync._handleIncoming('send', 4, 6.5);
    assert.equal(s4.value, 6.5);
    assert.equal(r4.value, null);
    assert.equal(sync.shouldIgnoreOSC(), true, 'ignora el eco de su propio cambio');
  });

  it('y el de un retorno', () => {
    const sync = new TreatmentOSCSync();
    const r2 = fakeKnob();
    sync._app = { _treatmentReturnUIs: { 'extTreatmentReturn2-module': { knobs: { level: r2 } } } };
    sync._handleIncoming('return', 2, 3);
    assert.equal(r2.value, 3);
  });

  it('sin mando construido, va directo al módulo de audio', () => {
    const sync = new TreatmentOSCSync();
    const calls = [];
    sync._app = { _treatmentReturnModules: [null, null, { setLevel: (v) => calls.push(v) }] };
    sync._handleIncoming('return', 3, 4);
    assert.deepEqual(calls, [4]);
  });

  it('descarta valores no numéricos', () => {
    const sync = new TreatmentOSCSync();
    const k = fakeKnob();
    sync._app = { _treatmentSendUIs: { 'extTreatmentSend1-module': { knobs: { level: k } } } };
    sync._handleIncoming('send', 1, 'x');
    assert.equal(k.value, null);
  });
});
