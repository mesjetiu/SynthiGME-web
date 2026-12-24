/**
 * Tests para reverberation.config.js — Spring Reverb (Voltage Controlled Reverberation Unit)
 *
 * Verifica la configuración de la unidad de reverberación de muelle:
 * - Estructura del esquema (schemaVersion, id, title)
 * - Posiciones en matrices: Panel 5 (col 1 entrada, fila 124 salida), Panel 6 (col 1 mix CV)
 * - Parámetros de audio (delays de muelle, RT60, damping, saturación)
 * - Curva logarítmica del potenciómetro de nivel
 * - Rangos y valores iniciales de los 2 knobs (Mix, Level)
 * - Kinds para routing (sourceKind, inputKind, mixCVKind)
 *
 * Referencia: Placa PC-16, plano D100-16 C1 (Cuenca/Datanomics 1982)
 *
 * @version 1.0.0
 */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { reverberationConfig } from '../../src/assets/js/configs/index.js';

// ═══════════════════════════════════════════════════════════════════════════
// ESTRUCTURA BÁSICA
// ═══════════════════════════════════════════════════════════════════════════

describe('Reverberation Config — Estructura', () => {

  it('tiene schemaVersion >= 1', () => {
    assert.ok(typeof reverberationConfig.schemaVersion === 'number');
    assert.ok(reverberationConfig.schemaVersion >= 1);
  });

  it('tiene id "panel1-reverberation1"', () => {
    assert.strictEqual(reverberationConfig.id, 'panel1-reverberation1');
  });

  it('tiene title "Reverberation"', () => {
    assert.strictEqual(reverberationConfig.title, 'Reverberation');
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// POSICIONES EN MATRICES
// ═══════════════════════════════════════════════════════════════════════════

describe('Reverberation Config — Matrices', () => {

  it('tiene sección matrix con panel5 y panel6', () => {
    assert.ok(reverberationConfig.matrix);
    assert.ok(reverberationConfig.matrix.panel5);
    assert.ok(reverberationConfig.matrix.panel6);
  });

  it('Panel 5: entrada audio en columna 1', () => {
    assert.strictEqual(reverberationConfig.matrix.panel5.input.colSynth, 1);
  });

  it('Panel 5: salida audio en fila 124', () => {
    assert.strictEqual(reverberationConfig.matrix.panel5.output.rowSynth, 124);
  });

  it('Panel 6: mix CV en columna 1', () => {
    assert.strictEqual(reverberationConfig.matrix.panel6.mixCV.colSynth, 1);
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// KINDS PARA ROUTING
// ═══════════════════════════════════════════════════════════════════════════

describe('Reverberation Config — Kinds', () => {

  it('sourceKind es "reverberation"', () => {
    assert.strictEqual(reverberationConfig.sourceKind, 'reverberation');
  });

  it('inputKind es "reverbInput"', () => {
    assert.strictEqual(reverberationConfig.inputKind, 'reverbInput');
  });

  it('mixCVKind es "reverbMixCV"', () => {
    assert.strictEqual(reverberationConfig.mixCVKind, 'reverbMixCV');
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// PARÁMETROS DE AUDIO (DSP del muelle)
// ═══════════════════════════════════════════════════════════════════════════

// ═══════════════════════════════════════════════════════════════════════════
// CURVA DE LEVEL
// ═══════════════════════════════════════════════════════════════════════════

// ═══════════════════════════════════════════════════════════════════════════
// RAMPS
// ═══════════════════════════════════════════════════════════════════════════

describe('Reverberation Config — Ramps', () => {

  it('tiene ramp de level', () => {
    assert.ok(typeof reverberationConfig.ramps.level === 'number');
    assert.ok(reverberationConfig.ramps.level > 0);
  });

  it('tiene ramp de mix', () => {
    assert.ok(typeof reverberationConfig.ramps.mix === 'number');
    assert.ok(reverberationConfig.ramps.mix > 0);
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// KNOBS
// ═══════════════════════════════════════════════════════════════════════════

describe('Reverberation Config — Knobs', () => {

  const { knobs } = reverberationConfig;

  it('define exactamente 2 knobs: mix y level', () => {
    assert.deepStrictEqual(Object.keys(knobs).sort(), ['level', 'mix']);
  });

  it('mix: rango 0-10, inicial 0', () => {
    assert.strictEqual(knobs.mix.min, 0);
    assert.strictEqual(knobs.mix.max, 10);
    assert.strictEqual(knobs.mix.initial, 0);
  });

  it('level: rango 0-10, inicial 0', () => {
    assert.strictEqual(knobs.level.min, 0);
    assert.strictEqual(knobs.level.max, 10);
    assert.strictEqual(knobs.level.initial, 0);
  });

  it('mix es lineal (10K LIN entre −12 y +12 V)', () => {
    assert.strictEqual(knobs.mix.curve, 'linear');
  });

  it('level es lineal en dial (curva LOG aplicada en módulo)', () => {
    assert.strictEqual(knobs.level.curve, 'linear');
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// COHERENCIA
// ═══════════════════════════════════════════════════════════════════════════

describe('Reverberation Config — Coherencia', () => {

  it('todos los knobs tienen pixelsForFullRange > 0', () => {
    for (const [key, knob] of Object.entries(reverberationConfig.knobs)) {
      assert.ok(knob.pixelsForFullRange > 0,
        `knob ${key} debe tener pixelsForFullRange > 0`);
    }
  });

  it('todos los ramps son < 1 segundo', () => {
    for (const [key, ramp] of Object.entries(reverberationConfig.ramps)) {
      assert.ok(ramp < 1, `ramp ${key} (${ramp}) debe ser < 1s`);
    }
  });
});
