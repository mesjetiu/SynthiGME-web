/**
 * Tests para osc/oscOscilloscopeSync.js — OSC del osciloscopio (panel 2)
 */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { MODULE_PARAMETERS } from '../../src/assets/js/osc/oscAddressMap.js';
import { oscBridge } from '../../src/assets/js/osc/oscBridge.js';
import { PARAM_TO_ADDRESS, OscilloscopeOSCSync } from '../../src/assets/js/osc/oscOscilloscopeSync.js';
import { oscilloscopeControls } from '../../src/assets/js/modules/oscilloscopeModel.js';

const makeSync = () => {
  const sync = new OscilloscopeOSCSync();
  const got = [];
  const control = (key) => ({ setValue: (v) => { got.push([key, v]); sync.sendChange(key, v); } });
  sync._app = { _oscilloscopeUI: { controls: { timebase: control('timebase'), focus: control('focus') } } };
  return { sync, got };
};
const capture = (run) => {
  const sent = [];
  const { send } = oscBridge;
  const own = Object.getOwnPropertyDescriptor(oscBridge, 'connected');
  Object.defineProperty(oscBridge, 'connected', { configurable: true, value: true });
  oscBridge.send = (...a) => sent.push(a);
  try {
    run();
  } finally {
    oscBridge.send = send;
    if (own) Object.defineProperty(oscBridge, 'connected', own); else delete oscBridge.connected;
  }
  return sent;
};

describe('OscilloscopeOSCSync', () => {
  it('una dirección por mando, con su recorrido', () => {
    assert.deepEqual(Object.keys(PARAM_TO_ADDRESS), Object.keys(oscilloscopeControls));
    for (const [key, { min, max, stepped }] of Object.entries(oscilloscopeControls)) {
      assert.equal(PARAM_TO_ADDRESS[key], `oscilloscope/${key}`);
      const p = MODULE_PARAMETERS.oscilloscope.parameters[key];
      assert.deepEqual([p.type, p.min, p.max], [stepped ? 'int' : 'float', min, max], key);
    }
  });

  it('lo que llega se le pone al mando, dentro de su recorrido y sin devolver eco', () => {
    const { sync, got } = makeSync();
    const sent = capture(() => {
      sync._handleIncoming('timebase', 2.2);
      sync._handleIncoming('focus', 99);
      sync._handleIncoming('focus', 'x');
    });
    assert.deepEqual(got, [['timebase', 2], ['focus', 10]]);
    assert.deepEqual(sent, []);
  });

  it('manda el cambio una vez', () => {
    const { sync } = makeSync();
    const sent = capture(() => {
      sync.sendChange('slope', 1);
      sync.sendChange('slope', 1);
      sync.sendChange('otro', 1);
    });
    assert.deepEqual(sent, [['oscilloscope/slope', 1]]);
  });
});
