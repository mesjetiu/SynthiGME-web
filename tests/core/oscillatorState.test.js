/**
 * Tests para core/oscillatorState.js
 * 
 * Verifica la gestión del estado de osciladores.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  getOrCreateOscState,
  createInitialOscState
} from '../../src/assets/js/core/oscillatorState.js';

describe('createInitialOscState', () => {
  it('por defecto: 250 Hz, callado y con la cuadrada y el seno en su sitio', () => {
    const { pulseWidth, freq, ...resto } = createInitialOscState();
    assert.ok(Math.abs(freq - 250) < 1e-6);
    assert.ok(Math.abs(pulseWidth - 0.5) < 1e-9);
    assert.deepEqual(resto, { rangeLow: false, oscLevel: 0, sawLevel: 0, triLevel: 0, pulseLevel: 0, sineSymmetry: 0.5 });
  });

  it('guarda lo que da cada mando, no su posición', () => {
    const state = createInitialOscState({
      sineLevel: { initial: 0.5 }, sawtoothLevel: { initial: 1 }, pulseWidth: { initial: 0.7 }, frequency: { initial: 7 }
    }, true);
    assert.ok(Math.abs(state.oscLevel - 1 / 11) < 1e-9, 'logarítmico: a la mitad, la onceava parte');
    assert.equal(state.sawLevel, 1);
    assert.ok(Math.abs(state.pulseWidth - 0.75) < 1e-9);
    assert.equal(state.rangeLow, true);
    assert.ok(Math.abs(state.freq - 2.05) < 0.01, `${state.freq}`);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// getOrCreateOscState
// ─────────────────────────────────────────────────────────────────────────────

describe('getOrCreateOscState', () => {
  it('crea state array si no existe', () => {
    const panelAudio = {};
    getOrCreateOscState(panelAudio, 0);
    
    assert.ok(Array.isArray(panelAudio.state));
  });

  it('crea estado con defaults para índice nuevo', () => {
    const panelAudio = {};
    const state = getOrCreateOscState(panelAudio, 0);
    
    assert.deepStrictEqual(state, createInitialOscState());
  });

  it('retorna el mismo estado si ya existe', () => {
    const panelAudio = { state: [] };
    const existingState = { freq: 440, oscLevel: 0.5 };
    panelAudio.state[0] = existingState;
    
    const result = getOrCreateOscState(panelAudio, 0);
    
    assert.strictEqual(result, existingState);
  });

  it('no sobrescribe estados existentes', () => {
    const panelAudio = { state: [] };
    panelAudio.state[0] = { freq: 100 };
    panelAudio.state[2] = { freq: 300 };
    
    // Crear estado en índice 1
    getOrCreateOscState(panelAudio, 1);
    
    // Verificar que 0 y 2 no cambiaron
    assert.strictEqual(panelAudio.state[0].freq, 100);
    assert.strictEqual(panelAudio.state[2].freq, 300);
  });

  it('maneja índices no contiguos (sparse array)', () => {
    const panelAudio = {};
    
    getOrCreateOscState(panelAudio, 5);
    
    assert.ok(panelAudio.state[5] !== undefined);
    assert.strictEqual(panelAudio.state[0], undefined);
  });

  it('crea copias independientes del estado default', () => {
    const panelAudio = {};
    
    const state0 = getOrCreateOscState(panelAudio, 0);
    const state1 = getOrCreateOscState(panelAudio, 1);
    
    // Modificar uno no afecta al otro
    state0.freq = 999;
    
    assert.notStrictEqual(state0.freq, state1.freq);
    assert.strictEqual(state1.freq, createInitialOscState().freq);
  });

  it('no comparte el estado inicial', () => {
    const originalFreq = createInitialOscState().freq;
    const panelAudio = {};
    
    const state = getOrCreateOscState(panelAudio, 0);
    state.freq = 12345;
    
    assert.strictEqual(createInitialOscState().freq, originalFreq);
  });

  it('preserva el array state existente', () => {
    const existingState = [{ freq: 100 }, { freq: 200 }];
    const panelAudio = { state: existingState };
    
    getOrCreateOscState(panelAudio, 3);
    
    assert.strictEqual(panelAudio.state, existingState);
    assert.strictEqual(panelAudio.state[0].freq, 100);
    assert.strictEqual(panelAudio.state[1].freq, 200);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Casos de uso típicos
// ─────────────────────────────────────────────────────────────────────────────

describe('Casos de uso típicos', () => {
  it('inicialización de 12 osciladores', () => {
    const panelAudio = {};
    
    for (let i = 0; i < 12; i++) {
      getOrCreateOscState(panelAudio, i);
    }
    
    assert.strictEqual(panelAudio.state.length, 12);
    
    // Todos deberían tener valores default
    for (let i = 0; i < 12; i++) {
      assert.strictEqual(panelAudio.state[i].freq, createInitialOscState().freq);
    }
  });

  it('acceso repetido al mismo oscilador mantiene cambios', () => {
    const panelAudio = {};
    
    // Primera vez: crear
    const state1 = getOrCreateOscState(panelAudio, 0);
    state1.freq = 440;
    state1.oscLevel = 0.8;
    
    // Segunda vez: recuperar
    const state2 = getOrCreateOscState(panelAudio, 0);
    
    assert.strictEqual(state2.freq, 440);
    assert.strictEqual(state2.oscLevel, 0.8);
  });
});
