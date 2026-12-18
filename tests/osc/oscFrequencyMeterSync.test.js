/**
 * Tests para osc/oscFrequencyMeterSync.js — OSC del frecuencímetro (panel 2)
 */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { MODULE_PARAMETERS } from '../../src/assets/js/osc/oscAddressMap.js';
import { oscBridge } from '../../src/assets/js/osc/oscBridge.js';
import { PARAM_TO_ADDRESS, FrequencyMeterOSCSync } from '../../src/assets/js/osc/oscFrequencyMeterSync.js';
import frequencyMeterConfig from '../../src/assets/js/configs/modules/frequencyMeter.config.js';

const makeSync = () => {
  const sync = new FrequencyMeterOSCSync();
  const got = {};
  const knob = (k) => ({ setValue: (v) => { got[k] = v; } });
  sync._app = { _frequencyMeterUI: { knobs: { function: knob('function'), range: knob('range') } } };
  return { sync, got };
};

describe('FrequencyMeterOSCSync', () => {
  it('dos direcciones, con las posiciones que tiene cada mando', () => {
    assert.deepEqual(PARAM_TO_ADDRESS, { function: 'freqMeter/function', range: 'freqMeter/range' });
    for (const key of Object.keys(PARAM_TO_ADDRESS)) {
      const { min, max } = frequencyMeterConfig.knobs[key];
      assert.deepEqual(MODULE_PARAMETERS.freqMeter.parameters[key], { type: 'int', min, max });
    }
  });

  it('lo que llega se le pone al mando, en pasos enteros', () => {
    const { sync, got } = makeSync();
    sync._handleIncoming('range', 2.2);
    assert.deepEqual(got, { range: 2 });
    assert.equal(sync.shouldIgnoreOSC(), true, 'ignora el eco de su propio cambio');
  });

  it('descarta lo que no es número', () => {
    const { sync, got } = makeSync();
    sync._handleIncoming('function', 'x');
    assert.deepEqual(got, {});
  });

  it('manda el cambio una vez', () => {
    const { sync } = makeSync();
    const sent = [];
    const { send } = oscBridge;
    const own = Object.getOwnPropertyDescriptor(oscBridge, 'connected');
    Object.defineProperty(oscBridge, 'connected', { configurable: true, value: true });
    oscBridge.send = (...a) => sent.push(a);
    try {
      sync.sendChange('function', 5);
      sync.sendChange('function', 5);
      sync.sendChange('otro', 1);
    } finally {
      oscBridge.send = send;
      if (own) Object.defineProperty(oscBridge, 'connected', own); else delete oscBridge.connected;
    }
    assert.deepEqual(sent, [['freqMeter/function', 5]]);
  });
});
