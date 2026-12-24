/**
 * Tests para las funciones de tooltip del Random Control Voltage Generator
 * 
 * Verifica las 4 funciones tooltip:
 * - getRandomCVMeanTooltipInfo: frecuencia, período, voltaje CV
 * - getRandomCVVarianceTooltipInfo: porcentaje + texto descriptivo
 * - getRandomCVVoltageLevelTooltipInfo: ±V, ganancia LOG, dB
 * - getRandomCVKeyTooltipInfo: voltaje bipolar + ancho de pulso
 * 
 * Los tooltips dependen de localStorage para las preferencias de visualización.
 * Se usa el mock de localStorage para controlar qué datos se muestran.
 * 
 * @version 1.0.0
 */

// Mock de localStorage ANTES de importar tooltipUtils (lee localStorage en cada llamada)
import '../mocks/localStorage.mock.js';

import { describe, it, before, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

import { STORAGE_KEYS } from '../../src/assets/js/utils/constants.js';
import {
  getRandomCVMeanTooltipInfo,
  getRandomCVVarianceTooltipInfo,
  getRandomCVVoltageLevelTooltipInfo,
  getRandomCVKeyTooltipInfo
} from '../../src/assets/js/utils/tooltipUtils.js';
import { randomVoltageConfig } from '../../src/assets/js/configs/index.js';
import { loadLocale, setLocale } from '../../src/assets/js/i18n/index.js';

// Las burbujas salen en el idioma elegido; aquí se comprueban en español
before(async () => {
  globalThis.document ??= { documentElement: {}, querySelectorAll: () => [] };
  await loadLocale('es');
});

// ═══════════════════════════════════════════════════════════════════════════
// HELPERS
// ═══════════════════════════════════════════════════════════════════════════

function enableAllTooltips() {
  localStorage.removeItem(STORAGE_KEYS.TOOLTIP_SHOW_AUDIO_VALUES);
  localStorage.removeItem(STORAGE_KEYS.TOOLTIP_SHOW_VOLTAGE);
}

function disableAllTooltips() {
  localStorage.setItem(STORAGE_KEYS.TOOLTIP_SHOW_AUDIO_VALUES, 'false');
  localStorage.setItem(STORAGE_KEYS.TOOLTIP_SHOW_VOLTAGE, 'false');
}

function enableAudioOnly() {
  localStorage.removeItem(STORAGE_KEYS.TOOLTIP_SHOW_AUDIO_VALUES);
  localStorage.setItem(STORAGE_KEYS.TOOLTIP_SHOW_VOLTAGE, 'false');
}

function enableVoltageOnly() {
  localStorage.setItem(STORAGE_KEYS.TOOLTIP_SHOW_AUDIO_VALUES, 'false');
  localStorage.removeItem(STORAGE_KEYS.TOOLTIP_SHOW_VOLTAGE);
}

// ═══════════════════════════════════════════════════════════════════════════
// MEAN TOOLTIP
// ═══════════════════════════════════════════════════════════════════════════

describe('getRandomCVMeanTooltipInfo', () => {
  const mean = getRandomCVMeanTooltipInfo(randomVoltageConfig.circuito.reloj);

  it('disparos por segundo, lo que dura cada uno y la tensión del cursor', () => {
    enableAllTooltips();
    assert.equal(mean(-5), '0.2 Hz · 5.0 s · -12.0V');
    assert.equal(mean(0), '2.0 Hz · 499 ms · +0.0V');
    assert.match(mean(5), /^53\.\d Hz · 19 ms · \+12\.0V$/);
  });

  it('cada parte, según lo elegido en Ajustes', () => {
    enableAudioOnly();
    assert.equal(mean(0), '2.0 Hz · 499 ms');
    enableVoltageOnly();
    assert.equal(mean(0), '+0.0V');
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// VARIANCE TOOLTIP
// ═══════════════════════════════════════════════════════════════════════════

describe('getRandomCVVarianceTooltipInfo', () => {
  
  let tooltipFn;
  
  beforeEach(() => {
    enableAllTooltips();
    tooltipFn = getRandomCVVarianceTooltipInfo();
  });
  
  it('devuelve una función', () => {
    assert.strictEqual(typeof tooltipFn, 'function');
  });
  
  it('dial -5: muestra "Constante"', () => {
    const result = tooltipFn(-5);
    assert.strictEqual(result, 'Constante');
  });
  
  it('dial -3: muestra porcentaje bajo + "Estable"', () => {
    const result = tooltipFn(-3);
    assert.ok(result.includes('20%'), `Resultado: "${result}"`);
    assert.ok(result.includes('Estable'), `Resultado: "${result}"`);
  });
  
  it('dial 0: muestra 50% + "Moderada"', () => {
    const result = tooltipFn(0);
    assert.ok(result.includes('50%'), `Resultado: "${result}"`);
    assert.ok(result.includes('Moderada'), `Resultado: "${result}"`);
  });
  
  it('dial +5: muestra 100% + "Máxima"', () => {
    const result = tooltipFn(5);
    assert.ok(result.includes('100%'), `Resultado: "${result}"`);
    assert.ok(result.includes('Máxima'), `Resultado: "${result}"`);
  });
  
  it('dial +3: muestra 80% + "Máxima"', () => {
    const result = tooltipFn(3);
    assert.ok(result.includes('80%'), `Resultado: "${result}"`);
    assert.ok(result.includes('Máxima'), `Resultado: "${result}"`);
  });
  
  it('devuelve null si audio tooltips deshabilitados', () => {
    disableAllTooltips();
    tooltipFn = getRandomCVVarianceTooltipInfo();
    const result = tooltipFn(0);
    assert.strictEqual(result, null);
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// VOLTAGE LEVEL TOOLTIP
// ═══════════════════════════════════════════════════════════════════════════

describe('getRandomCVVoltageLevelTooltipInfo', () => {
  
  let tooltipFn;
  
  beforeEach(() => {
    enableAllTooltips();
    tooltipFn = getRandomCVVoltageLevelTooltipInfo(2.5, 100);
  });
  
  it('devuelve una función', () => {
    assert.strictEqual(typeof tooltipFn, 'function');
  });
  
  it('dial 0: muestra ±0.00V', () => {
    const result = tooltipFn(0);
    assert.ok(result.includes('±0.00V'), `Resultado: "${result}"`);
  });
  
  it('dial 10: muestra ±2.50V (máximo)', () => {
    const result = tooltipFn(10);
    assert.ok(result.includes('±2.50V'), `Resultado: "${result}"`);
  });
  
  it('dial 5: muestra voltaje LOG (≈±0.23V)', () => {
    // gain ≈ 0.091 → 0.091 * 2.5 ≈ 0.227
    const result = tooltipFn(5);
    assert.ok(result.includes('±0.23V') || result.includes('±0.22V'),
      `Resultado: "${result}"`);
  });
  
  it('incluye ganancia formateada', () => {
    const result = tooltipFn(8);
    // gain ≈ 0.392 → "× 0.392" o similar
    assert.ok(result.includes('×'), `Debe incluir formato ganancia: "${result}"`);
  });
  
  it('incluye dB', () => {
    const result = tooltipFn(8);
    assert.ok(result.includes('dB'), `Debe incluir dB: "${result}"`);
  });
  
  it('dial 0 con ganancia 0: muestra -∞ dB', () => {
    const result = tooltipFn(0);
    assert.ok(result.includes('-∞ dB'), `Resultado: "${result}"`);
  });
  
  describe('curva LOG correcta', () => {
    
    it('mitad del dial produce << mitad del voltaje', () => {
      // LOG base 100: dial 5 → gain ≈ 0.091 → ±0.23V
      // dial 10 → gain = 1.0 → ±2.50V
      // 0.23 / 2.50 ≈ 9% — mucho menos que 50%
      const resultMid = tooltipFn(5);
      const resultMax = tooltipFn(10);
      
      // Extraer voltaje de ambos
      const voltMid = parseFloat(resultMid.match(/±(\d+\.\d+)V/)?.[1] || '0');
      const voltMax = parseFloat(resultMax.match(/±(\d+\.\d+)V/)?.[1] || '0');
      
      assert.ok(voltMid < voltMax * 0.15,
        `Voltaje medio (${voltMid}) debe ser < 15% del máximo (${voltMax})`);
    });
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// KEY TOOLTIP
// ═══════════════════════════════════════════════════════════════════════════

describe('getRandomCVKeyTooltipInfo', () => {
  const key = getRandomCVKeyTooltipInfo(randomVoltageConfig.circuito.key);

  it('del reposo a la punta del pulso, y lo que dura', () => {
    enableAllTooltips();
    assert.equal(key(5), '-3.2V → +9.3V · 0.4 ms');
    assert.equal(key(-5), '+1.3V → -9.3V · 0.4 ms');
  });

  it('en el centro no hay pulso, y sin burbujas no dice nada', () => {
    enableAllTooltips();
    assert.equal(key(0.01), 'Sin pulso');
    disableAllTooltips();
    assert.equal(key(3), null);
  });
});

describe('Random CV: las palabras de la burbuja van en el idioma elegido', () => {
  it('en alemán no salen en español', async () => {
    enableAllTooltips();
    const enEspanol = getRandomCVVarianceTooltipInfo()(0);
    await setLocale('de');
    try {
      assert.notEqual(getRandomCVVarianceTooltipInfo()(0), enEspanol);
    } finally {
      await setLocale('es');
    }
  });
});
