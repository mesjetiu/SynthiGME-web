/**
 * Tests para osc/oscSlewLimiterSync.js y osc/oscEnvelopeFollowerSync.js
 *
 * /slew/{1-3}/rate ya estaba reservada en oscAddressMap.js; /follower/{1-2}/range
 * es nueva. Lo que llega por OSC se le pone al mando del panel 4, que es el
 * que mueve el módulo de audio.
 */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { MODULE_PARAMETERS as ADDRESS_MAP } from '../../src/assets/js/osc/oscAddressMap.js';
import {
  SlewLimiterOSCSync, MODULE_PARAMETERS as SLEW_PARAMS, INSTANCE_COUNT as SLEW_COUNT
} from '../../src/assets/js/osc/oscSlewLimiterSync.js';
import {
  EnvelopeFollowerOSCSync, MODULE_PARAMETERS as FOLLOWER_PARAMS, INSTANCE_COUNT as FOLLOWER_COUNT
} from '../../src/assets/js/osc/oscEnvelopeFollowerSync.js';

function fakeKnob() {
  const knob = { value: null, setValue: (v) => { knob.value = v; } };
  return knob;
}

describe('SlewLimiterOSCSync', () => {
  it('/slew/{1-3}/rate, como en oscAddressMap', () => {
    assert.deepEqual(SLEW_PARAMS, { rate: 'rate' });
    assert.equal(SLEW_COUNT, ADDRESS_MAP.slew.count);
    assert.deepEqual(ADDRESS_MAP.slew.parameters.rate, { type: 'float', min: 0, max: 10 });
  });

  it('un mensaje entrante mueve el mando de su slew (y no el de otro)', () => {
    const sync = new SlewLimiterOSCSync();
    const k1 = fakeKnob();
    const k3 = fakeKnob();
    sync._app = {
      _slewLimiterUIs: {
        'slewLimiter1-module': { knobs: { rate: k1 } },
        'slewLimiter3-module': { knobs: { rate: k3 } }
      }
    };
    sync._handleIncoming(3, 'rate', 6.5);
    assert.equal(k3.value, 6.5);
    assert.equal(k1.value, null);
    assert.equal(sync.shouldIgnoreOSC(), true, 'ignora el eco de su propio cambio');
  });

  it('sin mando construido, va directo al módulo de audio', () => {
    const sync = new SlewLimiterOSCSync();
    const calls = [];
    sync._app = { _slewLimiterModules: [null, { setRate: (v) => calls.push(v) }] };
    sync._handleIncoming(2, 'rate', 4);
    assert.deepEqual(calls, [4]);
  });

  it('descarta valores no numéricos', () => {
    const sync = new SlewLimiterOSCSync();
    const k1 = fakeKnob();
    sync._app = { _slewLimiterUIs: { 'slewLimiter1-module': { knobs: { rate: k1 } } } };
    sync._handleIncoming(1, 'rate', 'x');
    assert.equal(k1.value, null);
  });
});

describe('EnvelopeFollowerOSCSync', () => {
  it('/follower/{1-2}/range: el mando «Range» del panel (clave interna level)', () => {
    assert.deepEqual(FOLLOWER_PARAMS, { level: 'range' });
    assert.equal(FOLLOWER_COUNT, ADDRESS_MAP.follower.count);
    assert.equal(ADDRESS_MAP.follower.count, 2);
    assert.deepEqual(ADDRESS_MAP.follower.parameters.range, { type: 'float', min: 0, max: 10 });
  });

  it('un mensaje entrante mueve el mando de su follower', () => {
    const sync = new EnvelopeFollowerOSCSync();
    const k2 = fakeKnob();
    sync._app = { _envelopeFollowerUIs: { 'envelopeFollower2-module': { knobs: { level: k2 } } } };
    sync._handleIncoming(2, 'level', 8);
    assert.equal(k2.value, 8);
  });
});
