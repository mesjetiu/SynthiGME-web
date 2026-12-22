/**
 * Los filtros resonantes no deben inventar notas.
 *
 * La saturación crea armónicos; los que no caben a la frecuencia de muestreo se
 * plegaban y salían como notas ajenas, a solo −16…−30 dB de la buena con la
 * resonancia alta y tonos de 5 a 9 kHz. Aquí se mide todo lo que sale fuera de
 * los armónicos de la entrada, y que el arreglo casi no retrase la señal.
 */

import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';

const SR = 48000;
const N = 1 << 14;
let Filter;
const random = Math.random;

before(async () => {
  globalThis.sampleRate = SR;
  globalThis.AudioWorkletProcessor = class { constructor() { this.port = {}; } };
  globalThis.registerProcessor = (_, cls) => { Filter = cls; };
  await import('../../src/assets/js/worklets/synthiFilter.worklet.js?aliasing');
  Math.random = () => 0.5; // sin el ruido de fondo: queda solo la distorsión
});
after(() => { Math.random = random; });

function render(mode, { signal, cutoffHz, response, length }) {
  const p = new Filter({ processorOptions: { mode } });
  const params = {
    cutoffControl: new Float32Array([Math.log2(cutoffHz / 320) * 0.55 / 4]),
    response: new Float32Array([response])
  };
  const all = new Float64Array(length);
  for (let i = 0; i < length; i += 128) {
    const out = new Float32Array(128);
    p.process([[Float32Array.from({ length: 128 }, (_, k) => signal(i + k))]], [[out]], params);
    all.set(out, i);
  }
  return all;
}

/** Energía fuera de los armónicos de la entrada, en dB sobre el total. */
function aliasing(mode, hz) {
  const bin = Math.round(hz * N / SR);
  const x = render(mode, {
    signal: n => Math.sin(2 * Math.PI * bin * (n % N) / N), cutoffHz: hz, response: 5, length: 2 * N
  }).slice(N);
  const power = k => {
    let re = 0, im = 0;
    for (let n = 0; n < N; n++) {
      const a = 2 * Math.PI * ((k * n) % N) / N;
      re += x[n] * Math.cos(a);
      im += x[n] * Math.sin(a);
    }
    return 2 * (re * re + im * im) / (N * N);
  };
  const total = x.reduce((s, v) => s + v * v, 0) / N;
  let harmonic = (x.reduce((s, v) => s + v, 0) / N) ** 2;
  for (let k = bin; k < N / 2; k += bin) harmonic += power(k);
  return 10 * Math.log10(Math.max(1e-16, total - harmonic) / total);
}

describe('aliasing de los filtros', () => {
  for (const [mode, hz, limit] of [
    ['lowpass', 3010, -90], ['lowpass', 5030, -70], ['lowpass', 7030, -45], ['lowpass', 9010, -38],
    ['highpass', 3010, -80], ['highpass', 5030, -40], ['highpass', 7030, -38], ['highpass', 9010, -30]
  ]) {
    it(`${mode} a ${hz} Hz con resonancia 5: por debajo de ${limit} dB`, () => {
      const dB = aliasing(mode, hz);
      assert.ok(dB < limit, `${dB.toFixed(1)} dB`);
    });
  }

  it('el paso alto abierto retrasa menos de 4 muestras: no hace peine con la directa', () => {
    const hz = 1000;
    const x = render('highpass', { signal: n => 0.05 * Math.sin(2 * Math.PI * hz * n / SR), cutoffHz: 3, response: 0, length: 9600 });
    let re = 0, im = 0;
    for (let n = 4800; n < 9600; n++) {
      re += x[n] * Math.sin(2 * Math.PI * hz * n / SR);
      im += x[n] * Math.cos(2 * Math.PI * hz * n / SR);
    }
    const delay = -Math.atan2(im, re) / (2 * Math.PI * hz) * SR;
    assert.ok(Math.abs(delay) < 4, `${delay.toFixed(2)} muestras`);
  });
});
