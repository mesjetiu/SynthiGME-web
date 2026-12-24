import '../mocks/localStorage.mock.js';

import { beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { STORAGE_KEYS } from '../../src/assets/js/utils/constants.js';
import {
  getFilterFrequencyTooltipInfo,
  getFilterLevelTooltipInfo,
  getFilterResponseTooltipInfo,
  getOFBBandTooltipInfo
} from '../../src/assets/js/utils/tooltipUtils.js';
import { filterConfig, octaveFilterBankConfig } from '../../src/assets/js/configs/index.js';

function enableAllTooltips() {
  localStorage.removeItem(STORAGE_KEYS.TOOLTIP_SHOW_AUDIO_VALUES);
  localStorage.removeItem(STORAGE_KEYS.TOOLTIP_SHOW_VOLTAGE);
}

describe('tooltipUtils filtros Panel 1', () => {
  beforeEach(() => {
    enableAllTooltips();
  });

  it('frecuencia: la de los polos, con el suelo y el techo del chip, y los voltios del mando', () => {
    const bajo = getFilterFrequencyTooltipInfo(filterConfig.lowPass);
    assert.equal(bajo(5), 'fc ≈ 1000 Hz · 0.0 V');
    assert.equal(bajo(6), 'fc ≈ 5.28 kHz · 2.4 V');
    assert.equal(bajo(0), 'fc ≈ 4 Hz · -12.0 V');
    assert.equal(bajo(10), 'fc ≈ 19.5 kHz · 12.0 V');
    // Resuena 2,41 veces más arriba: por eso sus polos están más abajo
    assert.equal(getFilterFrequencyTooltipInfo(filterConfig.highPass)(5), 'fc ≈ 414 Hz · 0.0 V');
  });

  it('Response: lo que falta para oscilar, que en cada tipo está en un sitio', () => {
    const bajo = getFilterResponseTooltipInfo(filterConfig.lowPass);
    const alto = getFilterResponseTooltipInfo(filterConfig.highPass);
    assert.equal(bajo(0), 'Q 0 %');
    assert.equal(bajo(3.2), 'self-osc');
    assert.match(alto(3.2), /^Q 5\d %$/);
    assert.equal(alto(6.5), 'self-osc');
  });

  it('Level: hasta ×4,3', () => {
    const { circuito, levelLogBase } = filterConfig;
    const nivel = getFilterLevelTooltipInfo(circuito.salida.ganancia, levelLogBase);
    assert.equal(nivel(10), '×4.30 · 12.7 dB');
    assert.match(nivel(0), /-∞ dB/);
  });

  it('banco de octavas: el centro de verdad y su ganancia', () => {
    const { circuito, levelLogBase } = octaveFilterBankConfig;
    const banda = getOFBBandTooltipInfo(circuito.centros, levelLogBase, circuito.ganancia);
    assert.equal(banda(3, 10, 10), '433 Hz · 12.4 dB');
    assert.equal(banda(3, 0, 0), '433 Hz · -∞ dB');
  });
});
