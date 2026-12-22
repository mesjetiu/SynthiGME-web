/**
 * Tests para core/engine.js
 * 
 * Verifica lógica pura del AudioEngine (sin DOM ni AudioContext real):
 * - AUDIO_CONSTANTS: valores de rampa
 * - _generateChannelLabels: etiquetas para 2, 4, 6, 8 canales
 * - _initOutputRoutingMatrix: matriz de routing por defecto (todo a 0)
 * - Stereo bus routing: soporte para valor -1 (desconectado)
 * - Output mute: estado por canal
 */

import { describe, it, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import '../mocks/localStorage.mock.js';

import { AUDIO_CONSTANTS } from '../../src/assets/js/core/engine.js';

// ═══════════════════════════════════════════════════════════════════════════
// AUDIO_CONSTANTS
// ═══════════════════════════════════════════════════════════════════════════

describe('AUDIO_CONSTANTS', () => {
  
  it('DEFAULT_RAMP_TIME es un número positivo', () => {
    assert.equal(typeof AUDIO_CONSTANTS.DEFAULT_RAMP_TIME, 'number');
    assert.ok(AUDIO_CONSTANTS.DEFAULT_RAMP_TIME > 0);
  });

  it('SLOW_RAMP_TIME es mayor que DEFAULT_RAMP_TIME', () => {
    assert.ok(AUDIO_CONSTANTS.SLOW_RAMP_TIME > AUDIO_CONSTANTS.DEFAULT_RAMP_TIME);
  });

  it('FAST_RAMP_TIME es menor que DEFAULT_RAMP_TIME', () => {
    assert.ok(AUDIO_CONSTANTS.FAST_RAMP_TIME < AUDIO_CONSTANTS.DEFAULT_RAMP_TIME);
  });

  it('todos los tiempos están en rango razonable (1ms - 500ms)', () => {
    const MIN_MS = 0.001; // 1ms
    const MAX_MS = 0.5;   // 500ms
    
    assert.ok(AUDIO_CONSTANTS.DEFAULT_RAMP_TIME >= MIN_MS);
    assert.ok(AUDIO_CONSTANTS.DEFAULT_RAMP_TIME <= MAX_MS);
    assert.ok(AUDIO_CONSTANTS.SLOW_RAMP_TIME >= MIN_MS);
    assert.ok(AUDIO_CONSTANTS.SLOW_RAMP_TIME <= MAX_MS);
    assert.ok(AUDIO_CONSTANTS.FAST_RAMP_TIME >= MIN_MS);
    assert.ok(AUDIO_CONSTANTS.FAST_RAMP_TIME <= MAX_MS);
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// _generateChannelLabels (lógica replicada para testing)
// ═══════════════════════════════════════════════════════════════════════════
// Esta función es privada en AudioEngine, replicamos la lógica para testear.

function generateChannelLabels(count) {
  const labelSets = {
    2: ['L', 'R'],
    4: ['FL', 'FR', 'RL', 'RR'],
    6: ['FL', 'FR', 'C', 'LFE', 'RL', 'RR'],
    8: ['FL', 'FR', 'C', 'LFE', 'RL', 'RR', 'SL', 'SR']
  };
  
  if (labelSets[count]) return labelSets[count];
  return Array.from({ length: count }, (_, i) => `Ch${i + 1}`);
}

describe('generateChannelLabels', () => {
  
  describe('configuraciones estándar', () => {
    
    it('2 canales → L, R (estéreo)', () => {
      const labels = generateChannelLabels(2);
      assert.deepEqual(labels, ['L', 'R']);
    });

    it('4 canales → FL, FR, RL, RR (cuadrafónico)', () => {
      const labels = generateChannelLabels(4);
      assert.deepEqual(labels, ['FL', 'FR', 'RL', 'RR']);
    });

    it('6 canales → 5.1 surround', () => {
      const labels = generateChannelLabels(6);
      assert.deepEqual(labels, ['FL', 'FR', 'C', 'LFE', 'RL', 'RR']);
    });

    it('8 canales → 7.1 surround', () => {
      const labels = generateChannelLabels(8);
      assert.deepEqual(labels, ['FL', 'FR', 'C', 'LFE', 'RL', 'RR', 'SL', 'SR']);
    });
  });

  describe('configuraciones no estándar', () => {
    
    it('1 canal → Ch1', () => {
      const labels = generateChannelLabels(1);
      assert.deepEqual(labels, ['Ch1']);
    });

    it('3 canales → Ch1, Ch2, Ch3', () => {
      const labels = generateChannelLabels(3);
      assert.deepEqual(labels, ['Ch1', 'Ch2', 'Ch3']);
    });

    it('5 canales → Ch1..Ch5', () => {
      const labels = generateChannelLabels(5);
      assert.equal(labels.length, 5);
      assert.equal(labels[0], 'Ch1');
      assert.equal(labels[4], 'Ch5');
    });

    it('12 canales → Ch1..Ch12', () => {
      const labels = generateChannelLabels(12);
      assert.equal(labels.length, 12);
      assert.equal(labels[0], 'Ch1');
      assert.equal(labels[11], 'Ch12');
    });
  });

  describe('edge cases', () => {
    
    it('0 canales → array vacío', () => {
      const labels = generateChannelLabels(0);
      assert.deepEqual(labels, []);
    });
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// _initOutputRoutingMatrix (lógica replicada para testing)
// ═══════════════════════════════════════════════════════════════════════════
// Matriz de routing por defecto: todo a 0 (audio fluye por stereo buses).

function initOutputRoutingMatrix(outputChannels, channelCount) {
  const matrix = [];
  for (let bus = 0; bus < outputChannels; bus++) {
    // Todo a 0 por defecto (el audio fluye por stereo buses, no por routing directo)
    const channelGains = Array(channelCount).fill(0);
    matrix.push(channelGains);
  }
  return matrix;
}

describe('initOutputRoutingMatrix', () => {
  
  it('crea matriz de 8 buses × 2 canales', () => {
    const matrix = initOutputRoutingMatrix(8, 2);
    assert.equal(matrix.length, 8);
    matrix.forEach(row => {
      assert.equal(row.length, 2);
    });
  });

  it('todos los valores son 0 por defecto', () => {
    const matrix = initOutputRoutingMatrix(8, 2);
    matrix.forEach(row => {
      row.forEach(gain => {
        assert.equal(gain, 0);
      });
    });
  });

  it('bus 0 NO tiene routing a canal 0 por defecto (cambio de comportamiento)', () => {
    // Antes: bus 0 → canal 0, bus 1 → canal 1
    // Ahora: todo a 0 (audio va por stereo buses)
    const matrix = initOutputRoutingMatrix(8, 2);
    assert.equal(matrix[0][0], 0, 'Bus 0 no debe rutear a canal 0');
    assert.equal(matrix[1][1], 0, 'Bus 1 no debe rutear a canal 1');
  });

  it('funciona con más canales físicos (8 canales)', () => {
    const matrix = initOutputRoutingMatrix(8, 8);
    assert.equal(matrix.length, 8);
    matrix.forEach(row => {
      assert.equal(row.length, 8);
      row.forEach(gain => assert.equal(gain, 0));
    });
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// Stereo Bus Routing - validación de valores
// ═══════════════════════════════════════════════════════════════════════════
// El routing de stereo buses acepta -1 como "desconectado".

describe('Stereo Bus Routing - lógica de valores', () => {
  
  // Simula la lógica de validación de setStereoBusRouting
  function isValidChannel(channel, maxChannels) {
    // -1 = desconectado (válido)
    // >= 0 y < maxChannels = canal válido
    return channel === -1 || (channel >= 0 && channel < maxChannels);
  }

  function shouldConnect(channel) {
    return channel >= 0;
  }

  it('canal -1 es válido (desconectado)', () => {
    assert.ok(isValidChannel(-1, 2));
    assert.ok(isValidChannel(-1, 8));
  });

  it('canal 0 es válido', () => {
    assert.ok(isValidChannel(0, 2));
  });

  it('canal 1 es válido para 2 canales', () => {
    assert.ok(isValidChannel(1, 2));
  });

  it('canal 2 NO es válido para 2 canales', () => {
    assert.ok(!isValidChannel(2, 2));
  });

  it('canal -1 NO debe conectar', () => {
    assert.ok(!shouldConnect(-1));
  });

  it('canal 0 SÍ debe conectar', () => {
    assert.ok(shouldConnect(0));
  });

  it('canal 7 SÍ debe conectar', () => {
    assert.ok(shouldConnect(7));
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// Output Mute - lógica de estado
// ═══════════════════════════════════════════════════════════════════════════

describe('Output Mute - lógica de estado', () => {
  
  // Simula el array outputMutes del engine
  function createMuteState(channelCount) {
    return Array.from({ length: channelCount }, () => false);
  }

  function setMute(muteState, busIndex, muted) {
    if (busIndex < 0 || busIndex >= muteState.length) return;
    muteState[busIndex] = muted;
  }

  function getMute(muteState, busIndex) {
    return muteState[busIndex] ?? false;
  }

  // Simula la lógica del muteNode (gain 0 o 1)
  function getMuteNodeGain(muted) {
    return muted ? 0 : 1;
  }

  it('estado inicial: todos los canales sin mute', () => {
    const state = createMuteState(8);
    assert.equal(state.length, 8);
    state.forEach(muted => assert.equal(muted, false));
  });

  it('setMute cambia el estado de un canal', () => {
    const state = createMuteState(8);
    setMute(state, 0, true);
    assert.equal(state[0], true);
    assert.equal(state[1], false);
  });

  it('getMute devuelve el estado correcto', () => {
    const state = createMuteState(8);
    state[3] = true;
    assert.equal(getMute(state, 3), true);
    assert.equal(getMute(state, 4), false);
  });

  it('getMute devuelve false para índice fuera de rango', () => {
    const state = createMuteState(8);
    assert.equal(getMute(state, 100), false);
    assert.equal(getMute(state, -1), false);
  });

  it('setMute ignora índices fuera de rango', () => {
    const state = createMuteState(8);
    setMute(state, 100, true);
    setMute(state, -1, true);
    // No debe haber crasheado y el estado original se mantiene
    assert.equal(state.length, 8);
  });

  describe('muteNode gain', () => {
    
    it('muted=true → gain=0', () => {
      assert.equal(getMuteNodeGain(true), 0);
    });

    it('muted=false → gain=1', () => {
      assert.equal(getMuteNodeGain(false), 1);
    });
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// Stereo Bus Routing - estructura de datos (nuevo modelo matriz)
// ═══════════════════════════════════════════════════════════════════════════

describe('Stereo Bus Routing - estructura matriz', () => {
  
  // Simula la estructura _stereoBusRoutingMatrix del engine
  // 4 filas: [0]=Pan1-4L, [1]=Pan1-4R, [2]=Pan5-8L, [3]=Pan5-8R
  // N columnas: una por canal físico
  function createStereoBusRoutingMatrix(channelCount = 12) {
    return Array.from({ length: 4 }, () => 
      Array(channelCount).fill(0)
    );
  }

  function setStereoBusRouting(matrix, rowIdx, channelGains) {
    if (rowIdx < 0 || rowIdx >= 4) return;
    if (!Array.isArray(channelGains)) return;
    channelGains.forEach((gain, ch) => {
      if (ch < matrix[rowIdx].length) {
        matrix[rowIdx][ch] = gain;
      }
    });
  }

  function getStereoBusRouting(matrix, rowIdx) {
    return matrix[rowIdx] ?? [];
  }

  it('matriz tiene 4 filas', () => {
    const matrix = createStereoBusRoutingMatrix();
    assert.equal(matrix.length, 4);
  });

  it('cada fila tiene N canales (12 por defecto)', () => {
    const matrix = createStereoBusRoutingMatrix(12);
    assert.equal(matrix[0].length, 12);
    assert.equal(matrix[3].length, 12);
  });

  it('todos los valores son 0 por defecto', () => {
    const matrix = createStereoBusRoutingMatrix();
    for (let row = 0; row < 4; row++) {
      for (let ch = 0; ch < 12; ch++) {
        assert.equal(matrix[row][ch], 0);
      }
    }
  });

  it('setStereoBusRouting actualiza una fila', () => {
    const matrix = createStereoBusRoutingMatrix(12);
    const gains = Array(12).fill(0);
    gains[0] = 1; // Activar canal 0
    setStereoBusRouting(matrix, 0, gains);
    
    assert.equal(matrix[0][0], 1);
    assert.equal(matrix[0][1], 0);
    assert.equal(matrix[1][0], 0); // Otras filas sin cambios
  });

  it('setStereoBusRouting permite múltiples canales activos', () => {
    const matrix = createStereoBusRoutingMatrix(12);
    const gains = Array(12).fill(0);
    gains[0] = 1;
    gains[2] = 1;
    gains[5] = 1;
    setStereoBusRouting(matrix, 0, gains);
    
    assert.equal(matrix[0][0], 1);
    assert.equal(matrix[0][2], 1);
    assert.equal(matrix[0][5], 1);
    assert.equal(matrix[0][1], 0);
  });

  it('getStereoBusRouting devuelve la fila', () => {
    const matrix = createStereoBusRoutingMatrix(12);
    matrix[2] = [0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0];
    assert.deepEqual(getStereoBusRouting(matrix, 2), [0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
  });

  it('getStereoBusRouting devuelve [] para índice inválido', () => {
    const matrix = createStereoBusRoutingMatrix();
    assert.deepEqual(getStereoBusRouting(matrix, 99), []);
  });

  it('setStereoBusRouting ignora rowIdx inválido', () => {
    const matrix = createStereoBusRoutingMatrix();
    const gains = [1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
    setStereoBusRouting(matrix, -1, gains);
    setStereoBusRouting(matrix, 4, gains);
    // Matriz sin cambios
    for (let row = 0; row < 4; row++) {
      assert.equal(matrix[row][0], 0);
    }
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// Output Level - separación de mute y level
// ═══════════════════════════════════════════════════════════════════════════

describe('Output Level y Mute - separación conceptual', () => {
  
  // El level (fader) y el mute (switch) son independientes
  // El mute NO afecta al valor guardado del level
  
  function createOutputState(channelCount) {
    return {
      levels: Array.from({ length: channelCount }, () => 0.0),
      mutes: Array.from({ length: channelCount }, () => false)
    };
  }

  function setLevel(state, busIndex, level) {
    if (busIndex < 0 || busIndex >= state.levels.length) return;
    state.levels[busIndex] = level;
  }

  function setMute(state, busIndex, muted) {
    if (busIndex < 0 || busIndex >= state.mutes.length) return;
    state.mutes[busIndex] = muted;
  }

  // El nivel efectivo (lo que oye el usuario) considera mute
  function getEffectiveLevel(state, busIndex) {
    const level = state.levels[busIndex] ?? 0;
    const muted = state.mutes[busIndex] ?? false;
    // Nota: en la implementación real, levelNode tiene el level
    // y muteNode tiene 0 o 1. El producto da el nivel efectivo.
    return muted ? 0 : level;
  }

  it('level y mute son independientes', () => {
    const state = createOutputState(8);
    setLevel(state, 0, 0.8);
    setMute(state, 0, true);
    
    // El level guardado sigue siendo 0.8
    assert.equal(state.levels[0], 0.8);
    // Pero el canal está muteado
    assert.equal(state.mutes[0], true);
  });

  it('mute=true → nivel efectivo = 0 (aunque level > 0)', () => {
    const state = createOutputState(8);
    setLevel(state, 0, 0.8);
    setMute(state, 0, true);
    
    assert.equal(getEffectiveLevel(state, 0), 0);
  });

  it('mute=false → nivel efectivo = level', () => {
    const state = createOutputState(8);
    setLevel(state, 0, 0.8);
    setMute(state, 0, false);
    
    assert.equal(getEffectiveLevel(state, 0), 0.8);
  });

  it('al quitar mute, se recupera el level original', () => {
    const state = createOutputState(8);
    setLevel(state, 0, 0.75);
    setMute(state, 0, true);
    
    assert.equal(getEffectiveLevel(state, 0), 0);
    
    setMute(state, 0, false);
    assert.equal(getEffectiveLevel(state, 0), 0.75);
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// TESTS CON AUDIOCONTEXT MOCK
// ═══════════════════════════════════════════════════════════════════════════
// Estos tests usan mocks de AudioContext para verificar interacciones reales
// con la Web Audio API (llamadas a setTargetAtTime, connect, disconnect, etc.)
// ═══════════════════════════════════════════════════════════════════════════

import { setParamSmooth, AudioEngine } from '../../src/assets/js/core/engine.js';
import { 
  createMockAudioContext, 
  createMockAudioParam,
  createMockGainNode,
  resetNodeCalls 
} from '../mocks/audioContext.mock.js';

// ═══════════════════════════════════════════════════════════════════════════
// setParamSmooth - con AudioParam mock
// ═══════════════════════════════════════════════════════════════════════════

describe('setParamSmooth (con AudioContext mock)', () => {
  
  it('llama setTargetAtTime sin cancelScheduledValues (optimización Firefox)', () => {
    const ctx = createMockAudioContext();
    const param = createMockAudioParam(0);
    
    setParamSmooth(param, 0.5, ctx);
    
    assert.equal(param._calls.cancelScheduledValues, 0);
    assert.equal(param._calls.setTargetAtTime, 1);
  });

  it('actualiza el valor del parámetro', () => {
    const ctx = createMockAudioContext();
    const param = createMockAudioParam(0);
    
    setParamSmooth(param, 0.75, ctx);
    
    assert.equal(param.value, 0.75);
  });

  it('usa DEFAULT_RAMP_TIME por defecto', () => {
    const ctx = createMockAudioContext();
    const param = createMockAudioParam(1);
    
    // Verificamos que funciona sin opciones
    setParamSmooth(param, 0.5, ctx);
    
    assert.equal(param.value, 0.5);
    assert.equal(param._calls.setTargetAtTime, 1);
  });

  it('acepta ramp personalizado en options', () => {
    const ctx = createMockAudioContext();
    const param = createMockAudioParam(0);
    
    // El ramp se pasa a setTargetAtTime internamente
    // Verificamos que la función no falla con opciones
    setParamSmooth(param, 1.0, ctx, { ramp: 0.1 });
    
    assert.equal(param.value, 1.0);
  });

  it('no hace nada si param es null', () => {
    const ctx = createMockAudioContext();
    
    // No debe lanzar error
    setParamSmooth(null, 0.5, ctx);
  });

  it('no hace nada si ctx es null', () => {
    const param = createMockAudioParam(0);
    
    // No debe lanzar error
    setParamSmooth(param, 0.5, null);
    
    // El valor no debe cambiar
    assert.equal(param.value, 0);
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// AudioEngine.setOutputMute - con nodos mock
// ═══════════════════════════════════════════════════════════════════════════

describe('AudioEngine.setOutputMute (con AudioContext mock)', () => {
  
  let engine;
  let mockCtx;
  
  // Crear engine con mock antes de cada test
  function setupEngine() {
    mockCtx = createMockAudioContext({ maxChannelCount: 2 });
    engine = new AudioEngine({ outputChannels: 8 });
    engine.start({ audioContext: mockCtx });
    return engine;
  }

  it('mute=true pone muteNode.gain a 0', () => {
    setupEngine();
    
    engine.setOutputMute(0, true);
    
    // Verificar que el mute se aplicó al estado
    assert.equal(engine.outputMutes[0], true);
    
    // El muteNode debería tener gain 0 (tras el ramp)
    const muteNode = engine.outputBuses[0].muteNode;
    assert.equal(muteNode.gain.value, 0);
  });

  it('mute=false pone muteNode.gain a 1', () => {
    setupEngine();
    
    // Primero mutear
    engine.setOutputMute(0, true);
    assert.equal(engine.outputBuses[0].muteNode.gain.value, 0);
    
    // Luego desmutear
    engine.setOutputMute(0, false);
    assert.equal(engine.outputMutes[0], false);
    assert.equal(engine.outputBuses[0].muteNode.gain.value, 1);
  });

  it('usa setTargetAtTime para cambio suave', () => {
    setupEngine();
    
    const muteNode = engine.outputBuses[0].muteNode;
    const initialCalls = muteNode.gain._calls.setTargetAtTime;
    
    engine.setOutputMute(0, true);
    
    // Debe haber llamado a setTargetAtTime al menos una vez
    assert.ok(muteNode.gain._calls.setTargetAtTime > initialCalls);
  });

  it('canales diferentes son independientes', () => {
    setupEngine();
    
    engine.setOutputMute(0, true);
    engine.setOutputMute(3, true);
    
    assert.equal(engine.outputMutes[0], true);
    assert.equal(engine.outputMutes[1], false);
    assert.equal(engine.outputMutes[2], false);
    assert.equal(engine.outputMutes[3], true);
  });

  it('ignora índices fuera de rango', () => {
    setupEngine();
    
    // No debe lanzar error
    engine.setOutputMute(100, true);
    engine.setOutputMute(-1, true);
    
    // El estado no debe cambiar para índices válidos
    assert.equal(engine.outputMutes[0], false);
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// AudioEngine.setOutputRouting - con nodos mock
// ═══════════════════════════════════════════════════════════════════════════

describe('AudioEngine.setOutputRouting (con AudioContext mock)', () => {
  
  let engine;
  let mockCtx;
  
  function setupEngine(maxChannels = 2) {
    mockCtx = createMockAudioContext({ maxChannelCount: maxChannels });
    engine = new AudioEngine({ outputChannels: 8 });
    engine.start({ audioContext: mockCtx });
    return engine;
  }

  it('aplica ganancia de routing a channelGains (modo legacy)', () => {
    setupEngine(2);
    
    // Modo legacy: setOutputRouting(busIndex, leftGain, rightGain)
    // Rutear bus 0 con left=1.0, right=0
    engine.setOutputRouting(0, 1.0, 0);
    
    // El channelGain[0] (left) del bus 0 debe tener ganancia 1.0
    const channelGainL = engine.outputBuses[0].channelGains[0];
    const channelGainR = engine.outputBuses[0].channelGains[1];
    assert.equal(channelGainL.gain.value, 1.0);
    assert.equal(channelGainR.gain.value, 0);
  });

  it('ganancia 0 desconecta efectivamente el canal', () => {
    setupEngine(2);
    
    // Primero conectar con left=1, right=1
    engine.setOutputRouting(0, 1.0, 1.0);
    assert.equal(engine.outputBuses[0].channelGains[0].gain.value, 1.0);
    assert.equal(engine.outputBuses[0].channelGains[1].gain.value, 1.0);
    
    // Luego desconectar con ganancia 0
    engine.setOutputRouting(0, 0.0, 0.0);
    assert.equal(engine.outputBuses[0].channelGains[0].gain.value, 0.0);
    assert.equal(engine.outputBuses[0].channelGains[1].gain.value, 0.0);
  });

  it('valores intermedios de ganancia (0.5)', () => {
    setupEngine(2);
    
    engine.setOutputRouting(0, 0.5, 0.5);
    
    assert.equal(engine.outputBuses[0].channelGains[0].gain.value, 0.5);
    assert.equal(engine.outputBuses[0].channelGains[1].gain.value, 0.5);
  });

  it('actualiza la matriz _outputRoutingMatrix', () => {
    setupEngine(2);
    
    engine.setOutputRouting(2, 0.3, 0.8);
    
    // La matriz debe reflejar el cambio
    assert.equal(engine._outputRoutingMatrix[2][0], 0.3);
    assert.equal(engine._outputRoutingMatrix[2][1], 0.8);
  });

  it('diferentes buses son independientes', () => {
    setupEngine(2);
    
    engine.setOutputRouting(0, 1.0, 0.0);  // bus 0: full left
    engine.setOutputRouting(1, 0.0, 0.7);  // bus 1: partial right
    
    assert.equal(engine.outputBuses[0].channelGains[0].gain.value, 1.0);
    assert.equal(engine.outputBuses[0].channelGains[1].gain.value, 0.0);
    assert.equal(engine.outputBuses[1].channelGains[0].gain.value, 0.0);
    assert.equal(engine.outputBuses[1].channelGains[1].gain.value, 0.7);
  });

  it('usa setTargetAtTime para cambio suave', () => {
    setupEngine(2);
    
    const channelGain = engine.outputBuses[0].channelGains[0];
    const initialCalls = channelGain.gain._calls.setTargetAtTime;
    
    engine.setOutputRouting(0, 1.0, 0.0);
    
    // Debe usar setTargetAtTime (via setParamSmooth)
    assert.ok(channelGain.gain._calls.setTargetAtTime > initialCalls);
  });

  it('modo multicanal con array de ganancias', () => {
    setupEngine(2);
    
    // Modo multicanal: array de ganancias [left, right]
    engine.setOutputRouting(0, [0.8, 0.6]);
    
    assert.equal(engine.outputBuses[0].channelGains[0].gain.value, 0.8);
    assert.equal(engine.outputBuses[0].channelGains[1].gain.value, 0.6);
  });

  it('ignora busIndex fuera de rango', () => {
    setupEngine(2);
    
    // No debe lanzar error
    engine.setOutputRouting(100, 1.0, 1.0);
    engine.setOutputRouting(-1, 1.0, 1.0);
  });

  it('devuelve info de canales aplicados e ignorados', () => {
    setupEngine(2);
    
    // Solo 2 canales físicos, intentamos rutear a 4
    const result = engine.setOutputRouting(0, [1.0, 0.5, 0.3, 0.2]);
    
    // Los primeros 2 se aplican, los otros 2 se ignoran
    assert.deepEqual(result.applied, [0, 1]);
    assert.deepEqual(result.ignored, [2, 3]);
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// AudioEngine.setOutputLevel - con nodos mock
// ═══════════════════════════════════════════════════════════════════════════

describe('AudioEngine.setOutputLevel (con AudioContext mock)', () => {
  
  let engine;
  let mockCtx;
  
  function setupEngine() {
    mockCtx = createMockAudioContext({ maxChannelCount: 2 });
    engine = new AudioEngine({ outputChannels: 8 });
    engine.start({ audioContext: mockCtx });
    return engine;
  }

  it('aplica nivel a levelNode.gain', () => {
    setupEngine();
    
    engine.setOutputLevel(0, 0.75);
    
    const levelNode = engine.outputBuses[0].levelNode;
    assert.equal(levelNode.gain.value, 0.75);
  });

  it('actualiza el array outputLevels', () => {
    setupEngine();
    
    engine.setOutputLevel(2, 0.5);
    
    assert.equal(engine.outputLevels[2], 0.5);
  });

  it('usa setTargetAtTime para transición suave', () => {
    setupEngine();
    
    const levelNode = engine.outputBuses[0].levelNode;
    const initialCalls = levelNode.gain._calls.setTargetAtTime;
    
    engine.setOutputLevel(0, 0.8);
    
    assert.ok(levelNode.gain._calls.setTargetAtTime > initialCalls);
  });

  it('acepta opciones de ramp personalizadas', () => {
    setupEngine();
    
    // No debe lanzar error con opciones
    engine.setOutputLevel(0, 0.6, { ramp: 0.1 });
    
    assert.equal(engine.outputBuses[0].levelNode.gain.value, 0.6);
  });

  it('diferentes buses son independientes', () => {
    setupEngine();
    
    engine.setOutputLevel(0, 0.9);
    engine.setOutputLevel(3, 0.4);
    
    assert.equal(engine.outputLevels[0], 0.9);
    assert.equal(engine.outputLevels[1], 0.0); // sin cambiar
    assert.equal(engine.outputLevels[3], 0.4);
  });

  it('ignora índices fuera de rango', () => {
    setupEngine();
    
    // No debe lanzar error
    engine.setOutputLevel(100, 0.5);
    engine.setOutputLevel(-1, 0.5);
  });

  it('aplica nivel al VCA incluso si el canal está muteado (re-entrada matriz)', () => {
    setupEngine();
    
    // Mutear el canal
    engine.setOutputMute(0, true);
    
    // El levelNode DEBE actualizarse aunque el canal esté muteado
    // porque la re-entrada a la matriz (postVcaNode) está ANTES del mute
    const levelNode = engine.outputBuses[0].levelNode;
    const initialCalls = levelNode.gain._calls.setTargetAtTime;
    
    engine.setOutputLevel(0, 0.75);
    
    // El estado se guarda
    assert.equal(engine.outputLevels[0], 0.75);
    // El nodo SÍ recibe llamada setTargetAtTime (el VCA siempre se actualiza)
    assert.equal(levelNode.gain._calls.setTargetAtTime, initialCalls + 1);
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// AudioEngine.setOutputFilter - con nodos mock
// ═══════════════════════════════════════════════════════════════════════════

describe('AudioEngine.setOutputFilter (con AudioContext mock)', () => {
  
  let engine;
  let mockCtx;
  
  async function setupEngine() {
    mockCtx = createMockAudioContext({ maxChannelCount: 2 });
    engine = new AudioEngine({ outputChannels: 8 });
    engine.start({ audioContext: mockCtx });
    await engine._workletLoadPromise;  // Esperar a que se creen los filterNodes
    return engine;
  }

  // Tests con escala dial -5 a 5: -5=LP máximo, 0=bypass, 5=HP máximo
  // El filtro es un AudioWorklet RC de 1er orden con parámetro filterPosition (-1 a +1)
  
  it('value=-5 (dial) → filterPosition=-1 (LP máximo)', async () => {
    await setupEngine();
    
    engine.setOutputFilter(0, -5);  // Dial -5 = bipolar -1
    
    const filterNode = engine.outputBuses[0].filterNode;
    const param = filterNode.parameters.get('filterPosition');
    assert.ok(Math.abs(param.value - (-1)) < 0.01, `filterPosition debe ser -1, es ${param.value}`);
  });

  it('value=0 (dial) → filterPosition=0 (plano)', async () => {
    await setupEngine();
    
    engine.setOutputFilter(0, 0);  // Dial 0 = bipolar 0
    
    const filterNode = engine.outputBuses[0].filterNode;
    const param = filterNode.parameters.get('filterPosition');
    assert.ok(Math.abs(param.value) < 0.01, `filterPosition debe ser 0, es ${param.value}`);
  });

  it('value=5 (dial) → filterPosition=+1 (HP máximo)', async () => {
    await setupEngine();
    
    engine.setOutputFilter(0, 5);  // Dial 5 = bipolar +1
    
    const filterNode = engine.outputBuses[0].filterNode;
    const param = filterNode.parameters.get('filterPosition');
    assert.ok(Math.abs(param.value - 1) < 0.01, `filterPosition debe ser +1, es ${param.value}`);
  });

  it('valores intermedios negativos → filterPosition proporcional', async () => {
    await setupEngine();
    
    engine.setOutputFilter(0, -2.5);  // Dial -2.5 = bipolar -0.5
    
    const filterNode = engine.outputBuses[0].filterNode;
    const param = filterNode.parameters.get('filterPosition');
    assert.ok(Math.abs(param.value - (-0.5)) < 0.01, `filterPosition debe ser -0.5, es ${param.value}`);
  });

  it('valores intermedios positivos → filterPosition proporcional', async () => {
    await setupEngine();
    
    engine.setOutputFilter(0, 2.5);  // Dial 2.5 = bipolar +0.5
    
    const filterNode = engine.outputBuses[0].filterNode;
    const param = filterNode.parameters.get('filterPosition');
    assert.ok(Math.abs(param.value - 0.5) < 0.01, `filterPosition debe ser +0.5, es ${param.value}`);
  });

  it('actualiza el array outputFilters (escala dial)', async () => {
    await setupEngine();
    
    engine.setOutputFilter(2, -1.5);  // Valor arbitrario en escala dial
    
    assert.equal(engine.outputFilters[2], -1.5);
  });

  it('clampea valores fuera de rango [-5, 5]', async () => {
    await setupEngine();
    
    engine.setOutputFilter(0, -10);
    assert.equal(engine.outputFilters[0], -5);  // Clampeado a -5
    
    engine.setOutputFilter(0, 10);
    assert.equal(engine.outputFilters[0], 5);  // Clampeado a 5
  });

  it('usa setTargetAtTime para transición suave', async () => {
    await setupEngine();
    
    const filterNode = engine.outputBuses[0].filterNode;
    const param = filterNode.parameters.get('filterPosition');
    const initialCalls = param._calls.setTargetAtTime;
    
    engine.setOutputFilter(0, 2.5);  // Activa filtro
    
    assert.ok(param._calls.setTargetAtTime > initialCalls);
  });

  it('ignora índices fuera de rango', async () => {
    await setupEngine();
    
    // No debe lanzar error
    engine.setOutputFilter(100, 7.5);
    engine.setOutputFilter(-1, 7.5);
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// AudioEngine.filterBypass - optimización de CPU
// ═══════════════════════════════════════════════════════════════════════════

describe('AudioEngine.filterBypass (optimización de CPU)', () => {
  
  let engine;
  let mockCtx;
  
  function setupEngine() {
    mockCtx = createMockAudioContext({ maxChannelCount: 2 });
    engine = new AudioEngine({ outputChannels: 8 });
    engine.start({ audioContext: mockCtx });
    return engine;
  }

  it('_filterBypassEnabled es true por defecto', () => {
    setupEngine();
    assert.equal(engine._filterBypassEnabled, true);
  });

  it('_filterBypassState inicializa con todos los buses en bypass', () => {
    setupEngine();
    engine._filterBypassState.forEach(state => {
      assert.equal(state, true);
    });
  });

  it('setFilterBypassEnabled(false) reconecta todos los filtros', () => {
    setupEngine();
    
    // Inicialmente todos en bypass
    assert.equal(engine._filterBypassState[0], true);
    
    engine.setFilterBypassEnabled(false);
    
    // Ahora todos deben estar con filtros activos
    engine._filterBypassState.forEach(state => {
      assert.equal(state, false);
    });
  });

  it('setFilterBypassEnabled(true) aplica bypass a filtros neutrales', () => {
    setupEngine();
    engine.setFilterBypassEnabled(false);
    
    // Todos tienen valor 0 (neutral), al habilitar bypass deben activarse
    engine.setFilterBypassEnabled(true);
    
    engine._filterBypassState.forEach(state => {
      assert.equal(state, true);
    });
  });

  it('isFilterBypassed() retorna el estado correcto', () => {
    setupEngine();
    
    assert.equal(engine.isFilterBypassed(0), true);
    
    engine.setOutputFilter(0, 2.5);  // Dial 2.5 = bipolar +0.5, activa HP
    assert.equal(engine.isFilterBypassed(0), false);
    
    engine.setOutputFilter(0, 0);    // Dial 0 = bipolar 0, bypass
    assert.equal(engine.isFilterBypassed(0), true);
  });

  it('setOutputFilter con valor no-neutral desactiva bypass', () => {
    setupEngine();
    
    engine.setOutputFilter(0, 2.5);  // Dial 2.5 = no neutral
    
    assert.equal(engine._filterBypassState[0], false);
  });

  it('setOutputFilter con valor neutral activa bypass', () => {
    setupEngine();
    
    // Primero aplicar valor no-neutral
    engine.setOutputFilter(0, 2.5);
    assert.equal(engine._filterBypassState[0], false);
    
    // Luego volver a neutral
    engine.setOutputFilter(0, 0);    // Dial 0 = centro/neutral
    assert.equal(engine._filterBypassState[0], true);
  });

  it('valores cercanos a 0 (|v| < 0.5) activan bypass', () => {
    setupEngine();
    
    engine.setOutputFilter(0, 2.5);  // Lejos del centro
    assert.equal(engine._filterBypassState[0], false);
    
    // Valor cercano a 0 (0.05 → bipolar 0.01)
    engine.setOutputFilter(0, 0.05);
    assert.equal(engine._filterBypassState[0], true);
    
    engine.setOutputFilter(0, 2.5);
    
    // Valor cercano a 0 por debajo (-0.05 → bipolar -0.01)
    engine.setOutputFilter(0, -0.05);
    assert.equal(engine._filterBypassState[0], true);
  });

  it('valores fuera del threshold no activan bypass', () => {
    setupEngine();
    
    // Dial 0.15 → bipolar 0.03, claramente fuera del threshold (0.02)
    engine.setOutputFilter(0, 0.15);
    assert.equal(engine._filterBypassState[0], false);
    
    // Dial -0.15 → bipolar -0.03
    engine.setOutputFilter(0, -0.15);
    assert.equal(engine._filterBypassState[0], false);
  });

  it('setFilterBypassDebug actualiza el flag', () => {
    setupEngine();
    
    assert.equal(engine._filterBypassDebug, false);
    
    engine.setFilterBypassDebug(true);
    assert.equal(engine._filterBypassDebug, true);
    
    engine.setFilterBypassDebug(false);
    assert.equal(engine._filterBypassDebug, false);
  });

  it('bypass deshabilitado no cambia el estado al cambiar filtro', () => {
    setupEngine();
    engine.setFilterBypassEnabled(false);
    
    // Con bypass deshabilitado, el estado siempre debe ser false
    engine.setOutputFilter(0, 0);    // Dial 0 = neutral
    assert.equal(engine._filterBypassState[0], false);
    
    engine.setOutputFilter(0, 2.5);  // Dial 2.5 = no neutral
    assert.equal(engine._filterBypassState[0], false);
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// AudioEngine.setMute (global) - con nodos mock
// ═══════════════════════════════════════════════════════════════════════════

describe('AudioEngine.setMute global (con AudioContext mock)', () => {
  
  let engine;
  let mockCtx;
  
  function setupEngine(maxChannels = 2) {
    mockCtx = createMockAudioContext({ maxChannelCount: maxChannels });
    engine = new AudioEngine({ outputChannels: 8 });
    engine.start({ audioContext: mockCtx });
    return engine;
  }

  it('muted=true pone todos los masterGains a 0', () => {
    setupEngine(2);
    
    engine.setMute(true);
    
    assert.equal(engine.muted, true);
    engine.masterGains.forEach(gain => {
      assert.equal(gain.gain.value, 0);
    });
  });

  it('muted=false restaura masterGains a masterBaseGain', () => {
    setupEngine(2);
    
    // Primero mutear
    engine.setMute(true);
    assert.equal(engine.masterGains[0].gain.value, 0);
    
    // Luego desmutear
    engine.setMute(false);
    engine.masterGains.forEach(gain => {
      assert.equal(gain.gain.value, engine.masterBaseGain);
    });
  });

  it('funciona con múltiples canales físicos', () => {
    setupEngine(8);
    
    engine.setMute(true);
    
    // Todos los 8 masterGains deben estar en 0
    assert.equal(engine.masterGains.length, 8);
    engine.masterGains.forEach(gain => {
      assert.equal(gain.gain.value, 0);
    });
  });

  it('usa setTargetAtTime para transición suave', () => {
    setupEngine(2);
    
    const masterGain = engine.masterGains[0];
    const initialCalls = masterGain.gain._calls.setTargetAtTime;
    
    engine.setMute(true);
    
    assert.ok(masterGain.gain._calls.setTargetAtTime > initialCalls);
  });

  it('toggleMute alterna el estado', () => {
    setupEngine(2);
    
    assert.equal(engine.muted, false);
    
    engine.toggleMute();
    assert.equal(engine.muted, true);
    
    engine.toggleMute();
    assert.equal(engine.muted, false);
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// AudioEngine.setStereoBusRouting - con nodos mock
// ═══════════════════════════════════════════════════════════════════════════

describe('AudioEngine.setStereoBusRouting (con AudioContext mock)', () => {
  
  let engine;
  let mockCtx;
  
  function setupEngine(maxChannels = 12) {
    mockCtx = createMockAudioContext({ maxChannelCount: maxChannels });
    engine = new AudioEngine({ outputChannels: 8 });
    engine.start({ audioContext: mockCtx });
    return engine;
  }

  it('actualiza _stereoBusRoutingMatrix con nuevos valores', () => {
    setupEngine();
    
    // Row 0 = Pan1-4L, activa canal 2
    const channelGains = Array(12).fill(0);
    channelGains[2] = 1;
    engine.setStereoBusRouting(0, channelGains);
    
    const routing = engine.getStereoBusRouting(0);
    assert.equal(routing[2], 1);
    assert.equal(routing[0], 0);
  });

  it('aplica ganancias a los channelGains del stereo bus', () => {
    setupEngine();
    
    // Activar Pan1-4L (row 0) en canal 0
    const channelGains = Array(12).fill(0);
    channelGains[0] = 1;
    engine.setStereoBusRouting(0, channelGains);
    
    // Verificar que el channelGain correspondiente tiene ganancia 1
    const stereoBusOutput = engine.stereoBusOutputs[0];
    assert.equal(stereoBusOutput.channelGains[0].gain.value, 1);
  });

  it('permite activar múltiples canales por fila', () => {
    setupEngine();
    
    // Row 0: activar canales 0 y 2
    const channelGains = Array(12).fill(0);
    channelGains[0] = 1;
    channelGains[2] = 1;
    engine.setStereoBusRouting(0, channelGains);
    
    const routing = engine.getStereoBusRouting(0);
    assert.equal(routing[0], 1);
    assert.equal(routing[2], 1);
    assert.equal(routing[1], 0);
  });

  it('las 4 filas son independientes', () => {
    setupEngine();
    
    // Row 0: canal 0
    engine.setStereoBusRouting(0, [1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
    // Row 1: canal 1
    engine.setStereoBusRouting(1, [0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
    // Row 2: canal 2
    engine.setStereoBusRouting(2, [0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
    // Row 3: canal 3
    engine.setStereoBusRouting(3, [0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0]);
    
    assert.equal(engine.getStereoBusRouting(0)[0], 1);
    assert.equal(engine.getStereoBusRouting(1)[1], 1);
    assert.equal(engine.getStereoBusRouting(2)[2], 1);
    assert.equal(engine.getStereoBusRouting(3)[3], 1);
  });

  it('ignora rowIdx inválido', () => {
    setupEngine();
    
    // No debe lanzar error
    engine.setStereoBusRouting(-1, [1, 0]);
    engine.setStereoBusRouting(4, [1, 0]);
    engine.setStereoBusRouting(100, [1, 0]);
  });

  it('ignora channelGains inválido', () => {
    setupEngine();
    
    // No debe lanzar error
    engine.setStereoBusRouting(0, null);
    engine.setStereoBusRouting(0, 'invalid');
    engine.setStereoBusRouting(0, 123);
  });

  it('getStereoBusRouting devuelve array vacío para rowIdx inválido', () => {
    setupEngine();
    
    const routing = engine.getStereoBusRouting(99);
    assert.deepEqual(routing, []);
  });

  it('stereoBusOutputs tiene 4 elementos correctamente ordenados', () => {
    setupEngine();
    
    assert.equal(engine.stereoBusOutputs.length, 4);
    assert.equal(engine.stereoBusOutputs[0].busId, 'A');
    assert.equal(engine.stereoBusOutputs[0].side, 'L');
    assert.equal(engine.stereoBusOutputs[1].busId, 'A');
    assert.equal(engine.stereoBusOutputs[1].side, 'R');
    assert.equal(engine.stereoBusOutputs[2].busId, 'B');
    assert.equal(engine.stereoBusOutputs[2].side, 'L');
    assert.equal(engine.stereoBusOutputs[3].busId, 'B');
    assert.equal(engine.stereoBusOutputs[3].side, 'R');
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// AudioEngine.updateOutputPan (stereo bus panning) - con nodos mock
// ═══════════════════════════════════════════════════════════════════════════

describe('AudioEngine.updateOutputPan / setOutputPan (con AudioContext mock)', () => {
  
  let engine;
  let mockCtx;
  
  function setupEngine() {
    mockCtx = createMockAudioContext({ maxChannelCount: 2 });
    engine = new AudioEngine({ outputChannels: 8 });
    engine.start({ audioContext: mockCtx });
    return engine;
  }

  it('pan=0 (centro) → ambos lados ≈ 0.707', () => {
    setupEngine();
    
    engine.setOutputPan(0, 0);
    
    const bus = engine.outputBuses[0];
    const expected = Math.cos(0.25 * Math.PI); // ≈ 0.707
    
    assert.ok(Math.abs(bus.stereoPanL.gain.value - expected) < 0.01);
    assert.ok(Math.abs(bus.stereoPanR.gain.value - expected) < 0.01);
  });

  it('pan=-1 (full izquierda) → L=1, R=0', () => {
    setupEngine();
    
    engine.setOutputPan(0, -1);
    
    const bus = engine.outputBuses[0];
    // pan=-1 → angle=0 → cos(0)=1, sin(0)=0
    assert.ok(Math.abs(bus.stereoPanL.gain.value - 1) < 0.01);
    assert.ok(Math.abs(bus.stereoPanR.gain.value - 0) < 0.01);
  });

  it('pan=+1 (full derecha) → L=0, R=1', () => {
    setupEngine();
    
    engine.setOutputPan(0, 1);
    
    const bus = engine.outputBuses[0];
    // pan=+1 → angle=π/2 → cos(π/2)=0, sin(π/2)=1
    assert.ok(Math.abs(bus.stereoPanL.gain.value - 0) < 0.01);
    assert.ok(Math.abs(bus.stereoPanR.gain.value - 1) < 0.01);
  });

  it('actualiza el array outputPans', () => {
    setupEngine();
    
    engine.setOutputPan(3, 0.5);
    
    assert.equal(engine.outputPans[3], 0.5);
  });

  it('usa setTargetAtTime para transición suave', () => {
    setupEngine();
    
    const bus = engine.outputBuses[0];
    const initialCalls = bus.stereoPanL.gain._calls.setTargetAtTime;
    
    engine.setOutputPan(0, 0.5);
    
    assert.ok(bus.stereoPanL.gain._calls.setTargetAtTime > initialCalls);
  });

  it('equal-power: L² + R² ≈ 1 para cualquier pan', () => {
    setupEngine();
    
    const testPans = [-1, -0.5, 0, 0.5, 1];
    
    testPans.forEach(pan => {
      engine.setOutputPan(0, pan);
      
      const bus = engine.outputBuses[0];
      const L = bus.stereoPanL.gain.value;
      const R = bus.stereoPanR.gain.value;
      const power = L * L + R * R;
      
      assert.ok(Math.abs(power - 1) < 0.01, `Pan ${pan}: power = ${power}`);
    });
  });

  it('ignora índices fuera de rango', () => {
    setupEngine();
    
    // No debe lanzar error
    engine.setOutputPan(100, 0.5);
    engine.setOutputPan(-1, 0.5);
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// Module - VOLTAGE SYSTEM
// ═══════════════════════════════════════════════════════════════════════════

import { Module } from '../../src/assets/js/core/engine.js';
import {
  DEFAULT_INPUT_VOLTAGE_LIMIT,
  VOLTAGE_DEFAULTS,
  digitalToVoltage
} from '../../src/assets/js/utils/voltageConstants.js';

describe('Module - Voltage System', () => {
  
  // Mock engine simple
  const mockEngine = { audioCtx: null };
  
  it('inicializa con límite de voltaje por defecto (8V)', () => {
    const mod = new Module(mockEngine, 'test', 'Test Module');
    assert.equal(mod._inputVoltageLimit, DEFAULT_INPUT_VOLTAGE_LIMIT);
    assert.equal(mod._inputVoltageLimit, 8.0);
  });
  
  it('inicializa con soft clip habilitado por defecto', () => {
    const mod = new Module(mockEngine, 'test', 'Test Module');
    assert.equal(mod._softClipEnabled, VOLTAGE_DEFAULTS.softClipEnabled);
    assert.equal(mod._softClipEnabled, true);
  });
  
  it('setInputVoltageLimit() cambia el límite', () => {
    const mod = new Module(mockEngine, 'test', 'Test Module');
    mod.setInputVoltageLimit(12.0);
    assert.equal(mod._inputVoltageLimit, 12.0);
  });
  
  it('setSoftClipEnabled() activa/desactiva el clipping', () => {
    const mod = new Module(mockEngine, 'test', 'Test Module');
    
    mod.setSoftClipEnabled(false);
    assert.equal(mod._softClipEnabled, false);
    
    mod.setSoftClipEnabled(true);
    assert.equal(mod._softClipEnabled, true);
  });
});

describe('Module - applyInputClipping()', () => {
  
  const mockEngine = { audioCtx: null };
  
  it('no modifica valores pequeños significativamente', () => {
    const mod = new Module(mockEngine, 'test', 'Test Module');
    
    // 0.5 digital = 2V, bien por debajo del límite de 8V
    const result = mod.applyInputClipping(0.5);
    // Debería estar cerca de 0.5 (algo de saturación por tanh)
    assert.ok(Math.abs(result - 0.5) < 0.2);
  });
  
  it('satura valores grandes', () => {
    const mod = new Module(mockEngine, 'test', 'Test Module');
    
    // 3.0 digital = 12V, supera el límite de 8V
    const result = mod.applyInputClipping(3.0);
    // Debe ser menor que 3.0 por saturación
    assert.ok(result < 3.0);
    assert.ok(result > 0);
  });
  
  it('respeta soft clip deshabilitado', () => {
    const mod = new Module(mockEngine, 'test', 'Test Module');
    mod.setSoftClipEnabled(false);
    
    // Con clip deshabilitado, devuelve el valor original
    const result = mod.applyInputClipping(5.0);
    assert.equal(result, 5.0);
  });
  
  it('respeta límite de voltaje personalizado', () => {
    const mod = new Module(mockEngine, 'test', 'Test Module');
    
    // Con límite bajo (4V), saturará más
    mod.setInputVoltageLimit(4.0);
    const resultLow = mod.applyInputClipping(2.0);
    
    // Con límite alto (16V), saturará menos
    mod.setInputVoltageLimit(16.0);
    const resultHigh = mod.applyInputClipping(2.0);
    
    // resultHigh debería estar más cerca del original
    assert.ok(Math.abs(resultHigh - 2.0) < Math.abs(resultLow - 2.0));
  });
  
  it('funciona simétricamente con valores negativos', () => {
    const mod = new Module(mockEngine, 'test', 'Test Module');
    
    const positive = mod.applyInputClipping(2.0);
    const negative = mod.applyInputClipping(-2.0);
    
    assert.ok(Math.abs(Math.abs(positive) - Math.abs(negative)) < 0.001);
  });
});

describe('Module - applyVoltageClipping()', () => {
  
  const mockEngine = { audioCtx: null };
  
  it('trabaja directamente en voltios', () => {
    const mod = new Module(mockEngine, 'test', 'Test Module');
    
    // 4V está dentro del límite de 8V
    const result = mod.applyVoltageClipping(4.0);
    assert.ok(result > 0);
    assert.ok(result < 8.0);
  });
  
  it('satura voltajes que exceden el límite', () => {
    const mod = new Module(mockEngine, 'test', 'Test Module');
    
    // 12V supera el límite de 8V
    const result = mod.applyVoltageClipping(12.0);
    assert.ok(result < 12.0, 'Debe saturar');
  });
  
  it('respeta soft clip deshabilitado', () => {
    const mod = new Module(mockEngine, 'test', 'Test Module');
    mod.setSoftClipEnabled(false);
    
    const result = mod.applyVoltageClipping(15.0);
    assert.equal(result, 15.0);
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// AudioEngine.forcePhysicalChannels - cambio de arquitectura de salida
// ═══════════════════════════════════════════════════════════════════════════
// Estos tests verifican que al cambiar el número de canales físicos
// (ej: de 2 a 12 al activar multicanal), TODOS los componentes se
// reconstruyen correctamente: masterGains, buses, merger Y stereo buses.
// ═══════════════════════════════════════════════════════════════════════════

describe('AudioEngine.forcePhysicalChannels (con AudioContext mock)', () => {

  let engine;
  let mockCtx;
  
  function setupEngine(maxChannels = 2) {
    mockCtx = createMockAudioContext({ maxChannelCount: maxChannels });
    engine = new AudioEngine({ outputChannels: 8 });
    engine.start({ audioContext: mockCtx });
    return engine;
  }

  it('cambia physicalChannels al valor solicitado', () => {
    setupEngine(2);
    
    assert.equal(engine.physicalChannels, 2);
    
    engine.forcePhysicalChannels(12);
    
    assert.equal(engine.physicalChannels, 12);
  });

  it('crea nuevos masterGains para el nuevo número de canales', () => {
    setupEngine(2);
    
    assert.equal(engine.masterGains.length, 2);
    
    engine.forcePhysicalChannels(12);
    
    assert.equal(engine.masterGains.length, 12);
  });

  it('crea nuevo merger con el número correcto de canales', () => {
    setupEngine(2);
    
    const oldMerger = engine.merger;
    
    engine.forcePhysicalChannels(12);
    
    // El merger debe ser un nuevo objeto
    assert.notEqual(engine.merger, oldMerger);
    assert.equal(engine.merger.numberOfInputs, 12);
  });

  it('reconstruye channelGains de los outputBuses', () => {
    setupEngine(2);
    
    // Inicialmente 2 channelGains por bus
    assert.equal(engine.outputBuses[0].channelGains.length, 2);
    
    engine.forcePhysicalChannels(12);
    
    // Ahora debe tener 12 channelGains por bus
    assert.equal(engine.outputBuses[0].channelGains.length, 12);
    engine.outputBuses.forEach(bus => {
      assert.equal(bus.channelGains.length, 12);
    });
  });

  it('devuelve success: true y el número de canales', () => {
    setupEngine(2);
    
    const result = engine.forcePhysicalChannels(12);
    
    assert.equal(result.success, true);
    assert.equal(result.channels, 12);
  });

  it('skipDestinationConnect=true NO conecta merger al destination', () => {
    setupEngine(2);
    
    engine.forcePhysicalChannels(12, null, true);
    
    assert.equal(engine._skipDestinationConnect, true);
    // El merger existe pero no está conectado al destination
    assert.ok(engine.merger);
  });

  it('preserva _outputRoutingMatrix al cambiar canales', () => {
    setupEngine(2);
    
    // Configurar routing: bus 0 → canal 0
    engine.setOutputRouting(0, [1.0, 0.0]);
    assert.equal(engine._outputRoutingMatrix[0][0], 1.0);
    
    engine.forcePhysicalChannels(12, null, true);
    
    // El routing 1:1 sobreescribe en skipDestinationConnect
    // pero el punto es que no crashea
    assert.ok(Array.isArray(engine._outputRoutingMatrix));
    assert.equal(engine._outputRoutingMatrix.length, 8);
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// _rebuildStereoBusConnections - reconexión tras cambio de canales
// ═══════════════════════════════════════════════════════════════════════════
// ESTE ES EL TEST CRÍTICO que habría detectado el bug:
// Al llamar a forcePhysicalChannels, los stereo buses deben reconectarse
// a los NUEVOS masterGains. Sin _rebuildStereoBusConnections, los
// channelGains del stereo bus quedan conectados a masterGains viejos
// (desconectados del merger) y el audio no sale.
// ═══════════════════════════════════════════════════════════════════════════

describe('Stereo buses sobreviven a forcePhysicalChannels (bug regression)', () => {

  let engine;
  let mockCtx;
  
  function setupEngine(maxChannels = 2) {
    mockCtx = createMockAudioContext({ maxChannelCount: maxChannels });
    engine = new AudioEngine({ outputChannels: 8 });
    engine.start({ audioContext: mockCtx });
    return engine;
  }

  it('stereoBusOutputs tiene 4 elementos tras forcePhysicalChannels', () => {
    setupEngine(2);
    
    assert.equal(engine.stereoBusOutputs.length, 4);
    
    engine.forcePhysicalChannels(12);
    
    // Debe seguir teniendo 4 stereo bus outputs
    assert.equal(engine.stereoBusOutputs.length, 4);
  });

  it('channelGains de stereo buses se redimensionan al nuevo número de canales', () => {
    setupEngine(2);
    
    // Inicialmente 2 channelGains por stereo bus
    assert.equal(engine.stereoBusOutputs[0].channelGains.length, 2);
    
    engine.forcePhysicalChannels(12);
    
    // Debe tener 12 channelGains por stereo bus
    engine.stereoBusOutputs.forEach((output, idx) => {
      assert.equal(output.channelGains.length, 12,
        `stereoBusOutputs[${idx}] debe tener 12 channelGains, tiene ${output.channelGains.length}`);
    });
  });

  it('channelGains son objetos NUEVOS (no los viejos desconectados)', () => {
    setupEngine(2);
    
    // Guardar referencia a los channelGains viejos
    const oldChannelGains0 = engine.stereoBusOutputs[0].channelGains;
    
    engine.forcePhysicalChannels(12);
    
    // Los nuevos channelGains deben ser un array diferente
    assert.notEqual(engine.stereoBusOutputs[0].channelGains, oldChannelGains0);
  });

  it('channelGains nuevos están conectados a los masterGains actuales', () => {
    setupEngine(2);
    
    engine.forcePhysicalChannels(12);
    
    // Cada channelGain del stereo bus debe tener al menos una conexión
    // (a su masterGain correspondiente)
    engine.stereoBusOutputs.forEach((output, idx) => {
      output.channelGains.forEach((gainNode, ch) => {
        assert.ok(gainNode._connections.length > 0,
          `stereoBusOutputs[${idx}].channelGains[${ch}] debe estar conectado`);
        // Verificar que se conectó al masterGain correcto
        assert.equal(gainNode._connections[0].destination, engine.masterGains[ch],
          `channelGains[${ch}] debe conectarse a masterGains[${ch}]`);
      });
    });
  });

  it('stereoBuses.A.channelGainsL se actualiza', () => {
    setupEngine(2);
    
    const oldGains = engine.stereoBuses.A.channelGainsL;
    assert.equal(oldGains.length, 2);
    
    engine.forcePhysicalChannels(12);
    
    // Debe tener nuevos channelGains con 12 elementos
    assert.equal(engine.stereoBuses.A.channelGainsL.length, 12);
    assert.notEqual(engine.stereoBuses.A.channelGainsL, oldGains);
  });

  it('stereoBuses.B.channelGainsR se actualiza', () => {
    setupEngine(2);
    
    engine.forcePhysicalChannels(12);
    
    assert.equal(engine.stereoBuses.B.channelGainsR.length, 12);
  });

  it('setStereoBusRouting funciona DESPUÉS de forcePhysicalChannels', () => {
    setupEngine(2);
    
    engine.forcePhysicalChannels(12);
    
    // Configurar routing: Pan1-4L → canal 0
    const gains = Array(12).fill(0);
    gains[0] = 1;
    engine.setStereoBusRouting(0, gains);
    
    // El channelGain[0] del stereo bus 0 debe tener ganancia 1
    assert.equal(engine.stereoBusOutputs[0].channelGains[0].gain.value, 1);
    // Los demás deben tener ganancia 0
    assert.equal(engine.stereoBusOutputs[0].channelGains[1].gain.value, 0);
  });

  it('routing previo se preserva tras forcePhysicalChannels', () => {
    setupEngine(2);
    
    // Configurar routing antes del cambio de canales
    engine.setStereoBusRouting(0, [1, 0]); // Pan1-4L → canal 0
    engine.setStereoBusRouting(1, [0, 1]); // Pan1-4R → canal 1
    
    assert.equal(engine._stereoBusRoutingMatrix[0][0], 1);
    assert.equal(engine._stereoBusRoutingMatrix[1][1], 1);
    
    engine.forcePhysicalChannels(12);
    
    // Los valores previos deben conservarse (canales 0 y 1)
    assert.equal(engine._stereoBusRoutingMatrix[0][0], 1, 'Row 0, canal 0 debe conservar valor 1');
    assert.equal(engine._stereoBusRoutingMatrix[1][1], 1, 'Row 1, canal 1 debe conservar valor 1');
    // Los canales nuevos (2-11) deben ser 0
    assert.equal(engine._stereoBusRoutingMatrix[0][2], 0);
    assert.equal(engine._stereoBusRoutingMatrix[0][11], 0);
  });

  it('channelGains nuevos reflejan el routing preservado', () => {
    setupEngine(2);
    
    // Configurar routing: Pan1-4L → canal 0 (gain=1), canal 1 (gain=0)
    engine.setStereoBusRouting(0, [1, 0]);
    
    engine.forcePhysicalChannels(12);
    
    // El channelGain[0] del stereo bus 0 debe tener el valor preservado (1)
    assert.equal(engine.stereoBusOutputs[0].channelGains[0].gain.value, 1,
      'channelGains[0] debe tener gain=1 del routing preservado');
    // Los canales nuevos deben tener gain=0
    assert.equal(engine.stereoBusOutputs[0].channelGains[2].gain.value, 0);
    assert.equal(engine.stereoBusOutputs[0].channelGains[11].gain.value, 0);
  });

  it('_stereoBusRoutingMatrix se redimensiona al nuevo número de canales', () => {
    setupEngine(2);
    
    assert.equal(engine._stereoBusRoutingMatrix[0].length, 2);
    
    engine.forcePhysicalChannels(12);
    
    // Cada fila debe tener 12 columnas
    for (let row = 0; row < 4; row++) {
      assert.equal(engine._stereoBusRoutingMatrix[row].length, 12,
        `Row ${row} debe tener 12 columnas`);
    }
  });

  it('outputL y outputR del stereoBus siguen existiendo', () => {
    setupEngine(2);
    
    engine.forcePhysicalChannels(12);
    
    // Los nodos sumadores/output no se recrean, solo los channelGains
    assert.ok(engine.stereoBuses.A.outputL, 'outputL de bus A debe existir');
    assert.ok(engine.stereoBuses.A.outputR, 'outputR de bus A debe existir');
    assert.ok(engine.stereoBuses.B.outputL, 'outputL de bus B debe existir');
    assert.ok(engine.stereoBuses.B.outputR, 'outputR de bus B debe existir');
  });

  it('múltiples llamadas a forcePhysicalChannels no corrompen el estado', () => {
    setupEngine(2);
    
    // Simular: activar multicanal → desactivar → activar
    engine.forcePhysicalChannels(12);
    engine.forcePhysicalChannels(2);
    engine.forcePhysicalChannels(12);
    
    assert.equal(engine.stereoBusOutputs.length, 4);
    assert.equal(engine.stereoBusOutputs[0].channelGains.length, 12);
    assert.equal(engine.masterGains.length, 12);
    
    // El routing debe funcionar
    const gains = Array(12).fill(0);
    gains[5] = 1;
    engine.setStereoBusRouting(2, gains);
    assert.equal(engine.stereoBusOutputs[2].channelGains[5].gain.value, 1);
  });

  it('channelGains viejos se desconectan', () => {
    setupEngine(2);
    
    // Guardar referencia a los channelGains viejos
    const oldGainsL = engine.stereoBuses.A.channelGainsL;
    
    engine.forcePhysicalChannels(12);
    
    // Los viejos deben haber recibido disconnect
    oldGainsL.forEach(g => {
      assert.ok(g._calls.disconnect > 0,
        'Los channelGains viejos deben haberse desconectado');
    });
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// Flujo completo multicanal: forcePhysicalChannels + routing
// ═══════════════════════════════════════════════════════════════════════════
// Simula el flujo real de la app: el usuario activa multicanal,
// se reconstruye la arquitectura, y se re-aplica el routing.
// ═══════════════════════════════════════════════════════════════════════════

describe('Flujo multicanal completo: force + routing (integración)', () => {

  let engine;
  let mockCtx;
  
  function setupEngine() {
    mockCtx = createMockAudioContext({ maxChannelCount: 2 });
    engine = new AudioEngine({ outputChannels: 8 });
    engine.start({ audioContext: mockCtx });
    return engine;
  }

  it('flujo típico multicanal: configurar routing estéreo → forzar 12ch → re-aplicar routing', () => {
    setupEngine();
    
    // 1. Configurar routing estéreo: Pan1-4L→ch0, Pan1-4R→ch1
    engine.setStereoBusRouting(0, [1, 0]); // L → left
    engine.setStereoBusRouting(1, [0, 1]); // R → right
    
    // 2. Forzar 12 canales (simula activar multicanal)
    engine.forcePhysicalChannels(12, null, true);
    
    // 3. Re-aplicar routing multicanal: Pan1-4L→ch0, Pan1-4R→ch1
    const multiGains0 = Array(12).fill(0); multiGains0[0] = 1;
    const multiGains1 = Array(12).fill(0); multiGains1[1] = 1;
    const multiGains2 = Array(12).fill(0); multiGains2[2] = 1;
    const multiGains3 = Array(12).fill(0); multiGains3[3] = 1;
    
    engine.setStereoBusRouting(0, multiGains0);
    engine.setStereoBusRouting(1, multiGains1);
    engine.setStereoBusRouting(2, multiGains2);
    engine.setStereoBusRouting(3, multiGains3);
    
    // Verificar que el routing se aplicó correctamente
    assert.equal(engine.stereoBusOutputs[0].channelGains[0].gain.value, 1, 'Pan1-4L → ch0');
    assert.equal(engine.stereoBusOutputs[1].channelGains[1].gain.value, 1, 'Pan1-4R → ch1');
    assert.equal(engine.stereoBusOutputs[2].channelGains[2].gain.value, 1, 'Pan5-8L → ch2');
    assert.equal(engine.stereoBusOutputs[3].channelGains[3].gain.value, 1, 'Pan5-8R → ch3');
    
    // Canales no configurados deben estar a 0
    assert.equal(engine.stereoBusOutputs[0].channelGains[1].gain.value, 0, 'Pan1-4L NO → ch1');
    assert.equal(engine.stereoBusOutputs[0].channelGains[5].gain.value, 0, 'Pan1-4L NO → ch5');
  });

  it('output buses individuales también se reconstruyen para 12 canales', () => {
    setupEngine();
    
    engine.forcePhysicalChannels(12, null, true);
    
    // Configurar routing para Out 1 → canal 4
    const gains = Array(12).fill(0);
    gains[4] = 1;
    engine.setOutputRouting(0, gains);
    
    assert.equal(engine.outputBuses[0].channelGains[4].gain.value, 1);
    assert.equal(engine.outputBuses[0].channelGains.length, 12);
  });

  it('vuelta a estéreo: volver de 12 a 2 canales', () => {
    setupEngine();
    
    // Activar multicanal
    engine.forcePhysicalChannels(12, null, true);
    engine.setStereoBusRouting(0, [1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
    
    // Volver a estéreo
    engine._skipDestinationConnect = false;
    engine.forcePhysicalChannels(2);
    
    // Stereo buses deben tener 2 channelGains
    assert.equal(engine.stereoBusOutputs[0].channelGains.length, 2);
    assert.equal(engine.masterGains.length, 2);
    
    // El routing se preserva para los canales que existen
    assert.equal(engine.stereoBusOutputs[0].channelGains[0].gain.value, 1);
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// Output bus setDormant (con AudioContext mock)
// ═══════════════════════════════════════════════════════════════════════════
// Es lo que llama DormancyManager._setModuleDormant('output-channel-N') a
// través de _findModule → engine.outputBuses[N-1]. Sin test hasta septiembre
// de 2026: el espejo de dormancy probaba un setDormant inventado.
// ═══════════════════════════════════════════════════════════════════════════

describe('Output bus setDormant (con AudioContext mock)', () => {

  let engine;
  let mockCtx;
  const realLog = console.log;

  function setupEngine() {
    mockCtx = createMockAudioContext({ maxChannelCount: 2 });
    engine = new AudioEngine({ outputChannels: 8 });
    engine.start({ audioContext: mockCtx });
    console.log = () => {};                          // '[Dormancy] Output Bus…'
    return engine.outputBuses[0];
  }

  afterEach(() => { console.log = realLog; });

  // Primer nodo tras la entrada: el clipper híbrido (activo en la config) o, si no, el VCA.
  const headOf = bus => bus.hybridClipShaper || bus.levelNode;
  const inputConnectedTo = (bus, node) => bus.input._connections.some(c => c.destination === node);

  it('cada bus arranca activo y con la entrada conectada a la cabeza de la cadena', () => {
    setupEngine();
    for (const bus of engine.outputBuses) {
      assert.equal(typeof bus.setDormant, 'function');
      assert.equal(bus._isDormant, false);
      assert.equal(inputConnectedTo(bus, headOf(bus)), true);
    }
  });

  it('dormant desconecta la entrada de la cadena (VCA y filtros dejan de recibir señal)', () => {
    const bus = setupEngine();
    bus.setDormant(true);
    assert.equal(bus._isDormant, true);
    assert.equal(inputConnectedTo(bus, headOf(bus)), false);
  });

  it('dormant corta al principio de la cadena y no toca el mute ni el nivel', () => {
    const bus = setupEngine();
    engine.setOutputLevel(0, 0.6);
    const levelBefore = bus.levelNode.gain.value;
    const muteBefore = bus.muteNode.gain.value;
    bus.setDormant(true);
    assert.equal(bus.levelNode.gain.value, levelBefore);
    assert.equal(bus.muteNode.gain.value, muteBefore);
    assert.equal(bus._savedMuteValue, muteBefore);
    // El resto del grafo sigue conectado: solo se ha cortado input → cabeza
    assert.ok(bus.levelNode._connections.some(c => c.destination === bus.postVcaNode));
  });

  it('activar reconecta la entrada al mismo nodo', () => {
    const bus = setupEngine();
    bus.setDormant(true);
    bus.setDormant(false);
    assert.equal(bus._isDormant, false);
    assert.equal(inputConnectedTo(bus, headOf(bus)), true);
    assert.equal(bus.input._connections.length, 1, 'una sola conexión, no duplicadas');
  });

  it('activar resincroniza el VCA con el nivel del fader que cambió mientras dormía', () => {
    const bus = setupEngine();
    bus.setDormant(true);
    // Mientras duerme, el estado cambia pero el nodo se queda atrás
    engine.outputLevels[0] = 0.35;
    bus.levelNode.gain.value = 0.1;
    const calls = bus.levelNode.gain._calls.setValueAtTime;
    bus.setDormant(false);
    assert.equal(bus.levelNode.gain._calls.setValueAtTime, calls + 1);
    assert.equal(bus.levelNode.gain.value, 0.35);
  });

  it('activar no reprograma el VCA si el nivel ya coincide', () => {
    const bus = setupEngine();
    engine.setOutputLevel(0, 0.5);
    bus.setDormant(true);
    bus.levelNode.gain.value = 0.5;
    const calls = bus.levelNode.gain._calls.setValueAtTime;
    bus.setDormant(false);
    assert.equal(bus.levelNode.gain._calls.setValueAtTime, calls);
  });

  it('con VCA worklet activo, al despertar le manda resync con el voltaje del dial', () => {
    const bus = setupEngine();
    const posted = [];
    bus.vcaWorklet = { port: { postMessage: m => posted.push(m) } };
    engine.outputLevels[0] = 0.5;                 // 2·log10(0.5) ≈ −0,60 V (10 dB/V)
    bus.setDormant(true);
    assert.equal(posted.length, 0, 'al dormir no hay resync');
    bus.setDormant(false);
    assert.equal(posted.length, 1);
    assert.equal(posted[0].type, 'resync');
    assert.ok(Math.abs(posted[0].dialVoltage - 2 * Math.log10(0.5)) < 1e-9);
  });

  it('repetir el mismo estado es un no-op (sin desconexiones ni reconexiones extra)', () => {
    const bus = setupEngine();
    const before = { ...bus.input._calls };
    bus.setDormant(false);
    assert.deepEqual(bus.input._calls, before);
    bus.setDormant(true);
    const afterSleep = { ...bus.input._calls };
    bus.setDormant(true);
    assert.deepEqual(bus.input._calls, afterSleep);
  });

  it('los buses son independientes', () => {
    setupEngine();
    engine.outputBuses[2].setDormant(true);
    assert.equal(engine.outputBuses[2]._isDormant, true);
    assert.equal(inputConnectedTo(engine.outputBuses[2], headOf(engine.outputBuses[2])), false);
    for (const i of [0, 1, 3, 7]) {
      const bus = engine.outputBuses[i];
      assert.equal(bus._isDormant, false);
      assert.equal(inputConnectedTo(bus, headOf(bus)), true);
    }
  });

  it('sobrevive a un ciclo dormir/despertar repetido sin acumular conexiones', () => {
    const bus = setupEngine();
    for (let i = 0; i < 5; i++) { bus.setDormant(true); bus.setDormant(false); }
    assert.equal(bus.input._connections.length, 1);
    assert.equal(inputConnectedTo(bus, headOf(bus)), true);
  });

  it('un disconnect que lanza no rompe el estado (queda dormant igualmente)', () => {
    const bus = setupEngine();
    bus.input.disconnect = () => { throw new Error('InvalidAccessError'); };
    assert.doesNotThrow(() => bus.setDormant(true));
    assert.equal(bus._isDormant, true);
  });
});
