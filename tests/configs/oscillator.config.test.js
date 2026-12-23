/**
 * Tests para oscilloscope.config.js y oscillator.config.js
 * 
 * Verifica la configuración del osciloscopio y osciladores.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { oscilloscopeConfig, oscillatorConfig } from '../../src/assets/js/configs/index.js';
import { dialToFrequency } from '../../src/assets/js/state/conversions.js';
import { cicloDelPulso } from '../../src/assets/js/utils/osciladorD100.js';

// ─────────────────────────────────────────────────────────────────────────────
// Oscilloscope Config
// ─────────────────────────────────────────────────────────────────────────────

describe('Oscilloscope Config', () => {
  it('tiene schemaVersion definido', () => {
    assert.ok(typeof oscilloscopeConfig.schemaVersion === 'number');
    assert.ok(oscilloscopeConfig.schemaVersion >= 1);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Osciladores
// ─────────────────────────────────────────────────────────────────────────────

describe('Oscillator Config', () => {
  const { knobs, switches, audio } = oscillatorConfig.defaults;

  it('todos los mandos arrancan dentro de su recorrido, y los niveles a cero', () => {
    for (const [name, { min, max, initial }] of Object.entries(knobs)) {
      assert.ok(initial >= min && initial <= max, name);
      if (name.endsWith('Level')) assert.equal(initial, 0, name);
    }
  });

  it('se abre en 250 Hz, con una cuadrada y un seno sin deformar', () => {
    assert.equal(switches.range.initial, 'hi');
    assert.equal(Math.round(dialToFrequency(knobs.frequency.initial)), 250);
    assert.equal(cicloDelPulso(knobs.pulseWidth.initial * 10).toFixed(6), '0.500000');
    assert.equal(knobs.sineSymmetry.initial, 0.5);
  });

  it('tiene los tiempos de suavizado que usa el motor', () => {
    assert.ok(audio.smoothingTime >= 0.005 && audio.smoothingTime <= 0.1);
    assert.ok(audio.frequencyRampTime > 0);
    assert.ok(audio.pulseHarmonics >= 16);
  });
});
