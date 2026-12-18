/**
 * Tests para osc/oscEchoSync.js — OSC del Echo A.D.L.
 *
 * Las direcciones tienen que casar con la sección "echo" de oscAddressMap.js,
 * que ya estaba reservada antes de que existiera el módulo.
 */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { MODULE_PARAMETERS } from '../../src/assets/js/osc/oscAddressMap.js';
import { PARAM_TO_ADDRESS, EchoOSCSync } from '../../src/assets/js/osc/oscEchoSync.js';

describe('EchoOSCSync', () => {
  it('cuatro direcciones: echo/delay, echo/mix, echo/feedback, echo/level', () => {
    assert.deepEqual(PARAM_TO_ADDRESS, {
      delay: 'echo/delay',
      mix: 'echo/mix',
      feedback: 'echo/feedback',
      level: 'echo/level'
    });
  });

  it('cada parámetro existe en oscAddressMap con rango 0-10', () => {
    const params = MODULE_PARAMETERS.echo.parameters;
    for (const key of Object.keys(PARAM_TO_ADDRESS)) {
      assert.ok(params[key], key);
      assert.equal(params[key].min, 0);
      assert.equal(params[key].max, 10);
    }
  });

  it('un mensaje entrante mueve el módulo de audio y el mando', () => {
    const sync = new EchoOSCSync();
    const calls = [];
    const knobValues = {};
    sync._app = {
      _panel1EchoModule: { setFeedback: (v) => calls.push(['setFeedback', v]) },
      _panel1EchoUI: { knobs: { feedback: { setValue: (v) => { knobValues.feedback = v; } } } }
    };
    sync._handleIncoming('feedback', 7.5);
    assert.deepEqual(calls, [['setFeedback', 7.5]]);
    assert.equal(knobValues.feedback, 7.5);
    assert.equal(sync.shouldIgnoreOSC(), true, 'ignora el eco de su propio cambio');
  });
});
