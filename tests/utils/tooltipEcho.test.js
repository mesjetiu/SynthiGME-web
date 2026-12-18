import '../mocks/localStorage.mock.js';

import { beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { STORAGE_KEYS } from '../../src/assets/js/utils/constants.js';
import {
  echoDelayForDial,
  echoMixGainForDial,
  getEchoDelayTooltipInfo,
  getEchoMixTooltipInfo,
  getEchoFeedbackTooltipInfo,
  getEchoLevelTooltipInfo
} from '../../src/assets/js/utils/tooltipUtils.js';

// El worklet, cargado en un entorno mínimo, para comparar sus cuentas
globalThis.sampleRate = 48000;
globalThis.AudioWorkletProcessor ??= class { constructor() { this.port = { postMessage() {} }; } };
globalThis.registerProcessor = () => {};
await import('../../src/assets/js/worklets/echoADL.worklet.js');
const W = globalThis.__echoADLMath;

beforeEach(() => {
  localStorage.removeItem(STORAGE_KEYS.TOOLTIP_SHOW_AUDIO_VALUES);
  localStorage.removeItem(STORAGE_KEYS.TOOLTIP_SHOW_VOLTAGE);
});

describe('Tooltips del Echo A.D.L.', () => {
  it('el retardo del tooltip es el mismo que calcula el worklet', () => {
    for (let dial = 0; dial <= 10; dial += 0.25) {
      const { clockHz, delayS } = echoDelayForDial(dial);
      const f = W.clockFrequency(dial, 0, W.DEFAULTS);
      assert.ok(Math.abs(clockHz - f) < 1e-6, `dial ${dial}`);
      assert.ok(Math.abs(delayS - W.delayForClock(f, W.DEFAULTS)) < 1e-9, `dial ${dial}`);
    }
  });

  it('el nivel de eco del tooltip es el mismo que calcula el worklet', () => {
    for (let dial = 0; dial <= 10; dial += 0.25) {
      const w = W.otaSmallSignalGain(W.otaControlCurrent(dial, 0, W.DEFAULTS), W.DEFAULTS);
      assert.ok(Math.abs(echoMixGainForDial(dial) - w) < 1e-9, `dial ${dial}`);
    }
  });

  it('Delay: muestra el retardo en ms y el ancho de banda', () => {
    const text = getEchoDelayTooltipInfo()(10);
    assert.match(text, /^571 ms · BW 1\.8 kHz/);
  });

  it('Mix a 0: sin eco', () => {
    assert.match(getEchoMixTooltipInfo()(0), /echo -∞ dB/);
  });

  it('Feedback: ganancia del lazo, ×1,22 al tope', () => {
    assert.equal(getEchoFeedbackTooltipInfo()(10), 'loop ×1.22');
  });

  it('Level: ganancia unitaria al tope', () => {
    assert.match(getEchoLevelTooltipInfo(100)(10), /0\.0 dB/);
  });
});
