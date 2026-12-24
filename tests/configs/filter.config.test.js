import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { filterConfig } from '../../src/assets/js/configs/index.js';

describe('Filter Config — knobs', () => {
  const { knobs } = filterConfig;

  it('define frequency, response y level', () => {
    assert.deepEqual(Object.keys(knobs).sort(), ['frequency', 'level', 'response']);
  });

  it('frequency usa escala 0-10 con valor inicial 5', () => {
    assert.equal(knobs.frequency.min, 0);
    assert.equal(knobs.frequency.max, 10);
    assert.equal(knobs.frequency.initial, 5);
  });

  it('response usa escala 0-10 con valor inicial 0', () => {
    assert.equal(knobs.response.min, 0);
    assert.equal(knobs.response.max, 10);
    assert.equal(knobs.response.initial, 0);
  });

  it('level usa escala 0-10 con valor inicial 0', () => {
    assert.equal(knobs.level.min, 0);
    assert.equal(knobs.level.max, 10);
    assert.equal(knobs.level.initial, 0);
  });
});

describe('Filter Config — matrices', () => {
  it('LP usa columnas 15-18, filas 110-113 y CV 22-25', () => {
    assert.deepEqual(filterConfig.lowPass.matrix.audioInputs, [15, 16, 17, 18]);
    assert.deepEqual(filterConfig.lowPass.matrix.audioOutputs, [110, 111, 112, 113]);
    assert.deepEqual(filterConfig.lowPass.matrix.controlInputs, [22, 23, 24, 25]);
  });

  it('HP usa columnas 19-22, filas 114-117 y CV 26-29', () => {
    assert.deepEqual(filterConfig.highPass.matrix.audioInputs, [19, 20, 21, 22]);
    assert.deepEqual(filterConfig.highPass.matrix.audioOutputs, [114, 115, 116, 117]);
    assert.deepEqual(filterConfig.highPass.matrix.controlInputs, [26, 27, 28, 29]);
  });

  it('define 4 filtros LP y 4 HP', () => {
    assert.equal(filterConfig.lowPass.count, 4);
    assert.equal(filterConfig.highPass.count, 4);
    assert.deepEqual(filterConfig.lowPass.ids, ['flp1', 'flp2', 'flp3', 'flp4']);
    assert.deepEqual(filterConfig.highPass.ids, ['fhp1', 'fhp2', 'fhp3', 'fhp4']);
  });
});
