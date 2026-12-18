import '../mocks/localStorage.mock.js';

import { beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { STORAGE_KEYS } from '../../src/assets/js/utils/constants.js';
import {
  slewRateForDial,
  envelopeFollowerFactorForDial,
  getSlewRateTooltipInfo,
  getEnvelopeFollowerRangeTooltipInfo
} from '../../src/assets/js/utils/tooltipUtils.js';

// Los worklets, cargados en un entorno mínimo, para comparar sus cuentas
globalThis.sampleRate = 48000;
globalThis.AudioWorkletProcessor ??= class { constructor() { this.port = { postMessage() {} }; } };
globalThis.registerProcessor = () => {};
await import('../../src/assets/js/worklets/slewLimiter.worklet.js');
await import('../../src/assets/js/worklets/envelopeFollower.worklet.js');
const S = globalThis.__slewLimiterMath;
const E = globalThis.__envelopeFollowerMath;

beforeEach(() => {
  localStorage.removeItem(STORAGE_KEYS.TOOLTIP_SHOW_AUDIO_VALUES);
  localStorage.removeItem(STORAGE_KEYS.TOOLTIP_SHOW_VOLTAGE);
});

describe('Tooltips del Slew Limiter', () => {
  it('la pendiente del tooltip es la misma que calcula el worklet', () => {
    for (let dial = 0; dial <= 10; dial += 0.25) {
      const w = S.riseRate(dial, 0, S.DEFAULTS);
      assert.ok(Math.abs(slewRateForDial(dial) - w) < 1e-9, `dial ${dial}`);
    }
  });

  it('a 0: ~92 V/s, 1 V en 11 ms, cursor a 0 V', () => {
    assert.equal(getSlewRateTooltipInfo()(0, 0), '92 V/s · 1 V: 11 ms · +0.0 V');
  });

  it('pasado ~9,5: hold (la salida se congela)', () => {
    assert.equal(getSlewRateTooltipInfo()(10, 10), 'hold · +12.0 V');
  });
});

describe('Tooltips del Envelope Follower', () => {
  it('el factor del Range es el mismo que usa el worklet', () => {
    for (let dial = 0; dial <= 10; dial += 0.5) {
      assert.ok(Math.abs(envelopeFollowerFactorForDial(dial) - E.levelFactor(dial)) < 1e-12, `dial ${dial}`);
    }
  });

  it('×−1 a 0, ×0 en el centro, ×+1 a 10', () => {
    const tip = getEnvelopeFollowerRangeTooltipInfo();
    assert.equal(tip(0, 0), '×−1.00');
    assert.equal(tip(5, 5), '×0');
    assert.equal(tip(10, 10), '×+1.00');
  });
});
