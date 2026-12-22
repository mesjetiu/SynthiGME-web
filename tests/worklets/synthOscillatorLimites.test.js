/**
 * El oscilador fuera de su sitio: FM que pide más de lo que cabe en la
 * frecuencia de muestreo, y despertar después de dormir.
 */

import { describe, it, before } from 'node:test';
import assert from 'node:assert/strict';

const SR = 48000;
const BLOQUE = 128;
let Oscilador;

before(async () => {
  globalThis.sampleRate = SR;
  globalThis.AudioWorkletProcessor ??= class {
    constructor() { this.port = { onmessage: null, postMessage() {} }; }
  };
  const anterior = globalThis.registerProcessor;
  globalThis.registerProcessor = (nombre, clase) => { if (nombre === 'synth-oscillator') Oscilador = clase; };
  await import('../../src/assets/js/worklets/synthOscillator.worklet.js?limites');
  globalThis.registerProcessor = anterior;
});

const p = (v) => new Float32Array([v]);

function crear(modo, waveform) {
  return new Oscilador({ processorOptions: { mode: modo, waveform, frequency: 440 } });
}

/** Procesa bloques y devuelve el pico y las muestras de cada salida. */
function sonar(osc, { frequency, detune = 0, bloques = 20 }) {
  const parametros = {
    frequency: p(frequency), detune: p(detune), pulseWidth: p(0.5), symmetry: p(0.5), gain: p(1),
    sineLevel: p(1), sawLevel: p(0), triLevel: p(1), pulseLevel: p(0)
  };
  const muestras = [[], []];
  for (let b = 0; b < bloques; b++) {
    const salidas = [[new Float32Array(BLOQUE)], [new Float32Array(BLOQUE)]];
    osc.process([[]], salidas, parametros);
    salidas.forEach((s, i) => muestras[i].push(...s[0]));
  }
  const pico = Math.max(...muestras.map((m) => m.reduce((a, x) => Math.max(a, Math.abs(x)), 0)));
  return { pico, muestras };
}

/** Frecuencia media contando cruces ascendentes por cero. */
function frecuencia(muestras) {
  let cruces = 0;
  for (let i = 1; i < muestras.length; i++) if (muestras[i - 1] < 0 && muestras[i] >= 0) cruces++;
  return cruces * SR / muestras.length;
}

describe('Oscilador con más FM de la que cabe', () => {
  const casos = [['multi', 'sine'], ['single', 'sine'], ['single', 'triangle'], ['single', 'sawtooth'], ['single', 'pulse']];

  for (const [modo, onda] of casos) {
    it(`${modo}/${onda}: 10 kHz con +10 octavas no se sale de rango`, () => {
      const osc = crear(modo, onda);
      const { pico } = sonar(osc, { frequency: 10000, detune: 12000, bloques: 100 });
      assert.ok(pico <= 2.01, `pico ${pico}`);
      assert.ok(osc.phase >= 0 && osc.phase < 1, `fase ${osc.phase}`);
    });
  }

  it('al quitar la modulación vuelve a su nota en el acto', () => {
    const osc = crear('multi');
    sonar(osc, { frequency: 440, detune: 12000, bloques: 400 });
    const { pico, muestras } = sonar(osc, { frequency: 440, bloques: 100 });
    assert.ok(pico <= 1.01, `pico ${pico}`);
    assert.ok(Math.abs(frecuencia(muestras[1]) - 440) < 5, `${frecuencia(muestras[1])} Hz`);
  });
});

describe('Oscilador que despierta', () => {
  it('arranca en la frecuencia que tiene ahora, sin barrido desde la de antes', () => {
    const osc = crear('multi');
    sonar(osc, { frequency: 100, bloques: 50 });
    osc.port.onmessage({ data: { type: 'setDormant', dormant: true } });
    sonar(osc, { frequency: 2000, bloques: 50 });
    osc.port.onmessage({ data: { type: 'setDormant', dormant: false } });
    const { muestras } = sonar(osc, { frequency: 2000, bloques: 10 });
    assert.ok(Math.abs(frecuencia(muestras[1]) - 2000) < 60, `${frecuencia(muestras[1])} Hz`);
  });

  it('un «despierta» repetido no corta el suavizado en marcha', () => {
    const osc = crear('multi');
    sonar(osc, { frequency: 100, bloques: 50 });
    osc.port.onmessage({ data: { type: 'setDormant', dormant: false } });
    sonar(osc, { frequency: 2000, bloques: 1 });
    assert.ok(osc._smoothedFreq < 400, 'sigue subiendo poco a poco');
  });
});
