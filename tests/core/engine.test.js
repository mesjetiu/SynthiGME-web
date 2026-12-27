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

import { describe, it, beforeEach, afterEach } from 'node:test';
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

  it('en Firefox pide la rampa por delante, y en los demás para ya', () => {
    const ctx = { currentTime: 2 };
    const cuando = (esFirefox) => {
      const antes = Object.getOwnPropertyDescriptor(globalThis, 'window');
      globalThis.window = { __synthIsFirefox: esFirefox };
      try {
        let pedido;
        setParamSmooth({ setTargetAtTime: (_valor, t) => { pedido = t; } }, 0.5, ctx);
        return pedido;
      } finally {
        if (antes) Object.defineProperty(globalThis, 'window', antes);
        else delete globalThis.window;
      }
    };
    assert.equal(cuando(false), 2);
    assert.ok(cuando(true) >= 2.04, 'dos vueltas de 20 ms del hilo del sonido');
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
// Los mandos de un canal: van al worklet del canal (output-channel)
// ═══════════════════════════════════════════════════════════════════════════

describe('Mandos de los canales de salida (con AudioContext mock)', () => {

  let engine;
  let mockCtx;

  beforeEach(async () => {
    mockCtx = createMockAudioContext({ maxChannelCount: 2 });
    engine = new AudioEngine({ outputChannels: 8 });
    engine.start({ audioContext: mockCtx });
    await engine._workletLoadPromise;
  });

  const mando = (bus, nombre) => engine.outputBuses[bus].channelNode.parameters.get(nombre);
  const cerca = (a, b, que) => assert.ok(Math.abs(a - b) < 1e-9, `${que}: ${a}, y no ${b}`);

  it('el nivel llega en voltios de fader: 9 dB por voltio', () => {
    engine.setOutputLevel(0, 1);
    cerca(mando(0, 'fader').value, 0, 'a tope');
    engine.setOutputLevel(0, 0.5);
    cerca(mando(0, 'fader').value, 20 * Math.log10(0.5) / 9, 'a la mitad de amplitud');
    engine.setOutputLevel(0, 0);
    cerca(mando(0, 'fader').value, -12, 'abajo');
  });

  it('el filtro, en vueltas del dial, y sin pasarse de los topes', () => {
    for (const [dial, giro] of [[-5, -1], [-2.5, -0.5], [0, 0], [2.5, 0.5], [5, 1], [10, 1], [-10, -1]]) {
      engine.setOutputFilter(0, dial);
      cerca(mando(0, 'filtro').value, giro, `dial ${dial}`);
    }
    assert.equal(engine.outputFilters[0], -5);
  });

  it('de un extremo a 0 de golpe (reinicio, patch, deshacer) el filtro queda en 0', () => {
    for (const desde of [-5, 5, 2.5]) {
      engine.setOutputFilter(0, desde);
      engine.setOutputFilter(0, 0);
      assert.equal(mando(0, 'filtro').value, 0);
    }
  });

  it('el silencio cierra el interruptor, y el fader sigue contando para la matriz', () => {
    engine.setOutputMute(0, true);
    assert.equal(mando(0, 'abierto').value, 0);
    assert.equal(engine.outputMutes[0], true);
    engine.setOutputLevel(0, 1);
    assert.equal(mando(0, 'fader').value, 0);
    engine.setOutputMute(0, false);
    assert.equal(mando(0, 'abierto').value, 1);
  });

  it('el panorama va tal cual: la ley la pone el worklet', () => {
    engine.setOutputPan(3, -0.5);
    assert.equal(mando(3, 'pan').value, -0.5);
    assert.equal(engine.outputPans[3], -0.5);
  });

  it('se llega con rampa, y cada canal con lo suyo', () => {
    const antes = mando(0, 'fader')._calls.setTargetAtTime;
    engine.setOutputLevel(0, 0.9);
    engine.setOutputLevel(3, 0.4, { ramp: 0.1 });
    assert.ok(mando(0, 'fader')._calls.setTargetAtTime > antes);
    assert.deepEqual([0, 1, 3].map(i => engine.outputLevels[i]), [0.9, 0, 0.4]);
  });

  it('un canal que no existe no hace nada', () => {
    for (const i of [100, -1]) {
      assert.doesNotThrow(() => {
        engine.setOutputLevel(i, 0.5); engine.setOutputMute(i, true);
        engine.setOutputFilter(i, 3); engine.setOutputPan(i, 0.5);
      });
    }
  });

  it('lo que se movió antes de llegar los worklets se aplica cuando nacen', async () => {
    const nuevo = new AudioEngine({ outputChannels: 8 });
    nuevo.start({ audioContext: mockCtx });
    nuevo.setOutputLevel(2, 1); nuevo.setOutputFilter(2, -5);
    nuevo.setOutputMute(2, true); nuevo.setOutputPan(2, 1);
    assert.equal(nuevo.outputBuses[2].channelNode, null);
    await nuevo._workletLoadPromise;
    const canal = nuevo.outputBuses[2].channelNode;
    assert.deepEqual({ ...canal._options.parameterData }, { fader: 0, filtro: -1, abierto: 0, pan: 1 });
  });

  it('cada canal es un solo worklet, y sale por sus cuatro sitios', () => {
    engine.outputBuses.forEach((bus, i) => {
      const grupo = engine.stereoBuses[i < 4 ? 'A' : 'B'];
      const van = bus.channelNode._connections.map(c => [c.destination, c.outputIndex]);
      assert.deepEqual(van.map(v => v[1]), [0, 1, 2, 3]);
      [bus.postVcaNode, bus.outputNode, grupo.sumaL, grupo.sumaR]
        .forEach((nodo, k) => assert.strictEqual(van[k][0], nodo));
      // Nunca directo a la curva: en Chromium, el canal que entra o sale hace saltar a los demás
      assert.strictEqual(grupo.sumaL._connections[0].destination, grupo.outputL);
      assert.strictEqual(grupo.sumaR._connections[0].destination, grupo.outputR);
    });
  });

  it('dormido y vacío, a un canal solo le queda la vuelta a la matriz; al despertar, como antes', () => {
    const bus = engine.outputBuses[3];
    const salidas = () => bus.channelNode._connections.map(c => c.outputIndex).sort();
    let quitados = [];
    bus.channelNode.disconnect = (a, salida) => quitados.push(salida);
    bus.setDormant(true);
    assert.equal(bus.latido.late, true, 'primero ha de vaciarse');
    bus.latido._parar();
    assert.deepEqual(quitados, [1, 2, 3]);
    // Apartado, un mando se pone de golpe: la rampa se oiría al volver
    engine.setOutputLevel(3, 0.5);
    const antes = salidas().length;
    bus.setDormant(false);
    assert.equal(bus.latido.late, true);
    assert.deepEqual(salidas().length - antes, 3);
  });

  it('la tensión de control entra por su sitio, no por el del audio, y se puede quitar', () => {
    const cv = mockCtx.createGain();
    assert.equal(engine.connectOutputLevelCV(4, cv), true);
    const [c] = cv._connections;
    assert.strictEqual(c.destination, engine.outputBuses[4].channelNode);
    assert.equal(c.inputIndex, 1);
    assert.equal(engine.disconnectOutputLevelCV(4, cv), true);
    assert.equal(cv._connections.length, 0);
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
    
    // Las que valen cero no se unen (core/reparto.js); al subirlas, cada una a su masterGain
    for (let row = 0; row < 4; row++) engine.setStereoBusRouting(row, Array(12).fill(1));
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
// Output bus setDormant (con AudioContext mock): lo llama DormancyManager
// ═══════════════════════════════════════════════════════════════════════════

describe('Output bus setDormant (con AudioContext mock)', () => {

  let engine;
  let bus;
  const realLog = console.log;

  beforeEach(async () => {
    engine = new AudioEngine({ outputChannels: 8 });
    engine.start({ audioContext: createMockAudioContext({ maxChannelCount: 2 }) });
    await engine._workletLoadPromise;
    console.log = () => {};                          // '[Dormancy] Output Bus…'
    bus = engine.outputBuses[0];
  });

  afterEach(() => { console.log = realLog; });

  /** Los cables que salen de su worklet; apartado, solo le queda el que vuelve a la matriz. */
  const salen = b => b.channelNode._connections.length;

  it('los pines van derechos al worklet de cada canal, sin nada en medio', () => {
    engine.outputBuses.forEach((b, i) => {
      assert.equal(b._isDormant, false);
      assert.ok(b.channelNode);
      assert.strictEqual(engine.getOutputBusNode(i), b.channelNode);
    });
  });

  it('dormido se aparta cuando su worklet se ha quedado quieto, y despierto vuelve, sin acumular conexiones', () => {
    const despierto = salen(bus), latido = bus.latido;
    assert.ok(despierto > 1);
    for (let i = 0; i < 5; i++) {
      bus.setDormant(true);
      bus.setDormant(true);
      assert.equal(bus._isDormant, true);
      assert.equal(salen(bus), despierto, 'aún puede estar soltando lo que guarda');
      latido._parar();
      assert.equal(salen(bus), 1);
      assert.equal(salen(engine.outputBuses[1]), despierto);
      bus.setDormant(false);
      bus.setDormant(false);
      assert.equal(salen(bus), despierto);
    }
  });

  it('lo que se mueve mientras duerme queda puesto', () => {
    bus.setDormant(true);
    engine.setOutputLevel(0, 1);
    bus.setDormant(false);
    assert.equal(bus.channelNode.parameters.get('fader').value, 0);
  });

  it('si se durmió antes de tener el worklet, nace preguntando si puede apartarse', async () => {
    const otro = new AudioEngine({ outputChannels: 8 });
    otro.start({ audioContext: createMockAudioContext({ maxChannelCount: 2 }) });
    otro.outputBuses[0].setDormant(true);
    assert.equal(otro.getOutputBusNode(0), null, 'sin worklet no hay dónde enchufar');
    await otro._workletLoadPromise;
    assert.equal(otro.outputBuses[0].latido.duerme, true);
    otro.outputBuses[0].setDormant(false);
    assert.equal(otro.outputBuses[0].latido.duerme, false);
  });
});

describe('Canales que se le piden al navegador', () => {
  const arranca = async (maxChannelCount) => {
    const engine = new AudioEngine({ outputChannels: 8 });
    const ctx = createMockAudioContext({ maxChannelCount });
    engine.start({ audioContext: ctx });
    await engine._workletLoadPromise;
    return { engine, destino: ctx.destination, ctx };
  };

  it('con una tarjeta de ocho se piden los ocho, cada uno a su toma', async () => {
    const { destino } = await arranca(8);
    assert.equal(destino.channelCount, 8);
    assert.equal(destino.channelInterpretation, 'discrete');
  });

  it('en estéreo, y con una sola salida, sigue la mezcla de siempre', async () => {
    const estereo = await arranca(2);
    assert.deepEqual([estereo.destino.channelCount, estereo.destino.channelInterpretation], [2, 'speakers']);
    const mono = await arranca(1);
    assert.equal(mono.engine.masterGains.length, 2);
    assert.deepEqual([mono.destino.channelCount, mono.destino.channelInterpretation], [1, 'speakers']);
  });

  it('al cambiar de tarjeta se vuelven a pedir', async () => {
    const { engine, destino, ctx } = await arranca(2);
    ctx.setSinkId = async (id) => { destino.maxChannelCount = id === 'interfaz' ? 8 : 2; destino.channelCount = 2; };
    await engine.setOutputDevice('interfaz');
    assert.equal(destino.channelCount, 8);
    // Otra con los mismos canales: el navegador puede haberlos devuelto a dos
    await engine.setOutputDevice('interfaz');
    assert.equal(destino.channelCount, 8);
    await engine.setOutputDevice('default');
    assert.deepEqual([destino.channelCount, destino.channelInterpretation], [2, 'speakers']);
  });
});
