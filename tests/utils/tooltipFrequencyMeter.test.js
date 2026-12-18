/**
 * Tooltips de los dos selectores del frecuencímetro: en qué unidad se lee y
 * cuánto vale la última cifra, que tiene que casar con el punto del display.
 */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  getFrequencyMeterFunctionTooltipInfo, getFrequencyMeterRangeTooltipInfo
} from '../../src/assets/js/utils/tooltipUtils.js';
import config from '../../src/assets/js/configs/modules/frequencyMeter.config.js';

describe('tooltips del frecuencímetro', () => {
  it('FUNCTION: la unidad, y el aviso donde hace falta la entrada B', () => {
    const tip = getFrequencyMeterFunctionTooltipInfo(() => 'SIN B');
    assert.equal(tip(0), 'kHz');
    assert.equal(tip(1), 'µs');
    assert.match(tip(2), /SIN B/);
    assert.match(tip(3), /µs.*SIN B/);
    assert.equal(tip(4), null);
    assert.match(tip(5), /10 MHz/);
  });

  it('RANGE: la resolución es la de la última cifra del display', () => {
    let fn = 0;
    const tip = getFrequencyMeterRangeTooltipInfo(() => fn);
    config.ranges.forEach((r, i) => {
      fn = 0;
      const hz = Number(tip(i).match(/([\d.]+) Hz/)[1]);
      assert.ok(Math.abs(hz - 1 / r.gateSeconds) < 1e-9);
      assert.ok(Math.abs(hz - 1000 / 10 ** (config.functions[0].decimalPoint[i] - 1)) < 1e-9, 'kHz en el display');
      fn = 1;
      const ns = Number(tip(i).match(/([\d.]+) ns/)[1]);
      assert.ok(Math.abs(ns - 1e9 / config.audio.clockHz / r.cycles) < 1e-9);
      assert.match(tip(i), new RegExp(`^${r.cycles} T`));
    });
    fn = 4;
    assert.equal(tip(2), null, 'UNIT COUNTER no usa RANGE');
  });
});
