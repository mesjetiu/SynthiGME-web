/**
 * Los filtros resonantes no deben inventar notas.
 *
 * Lo que topa crea armónicos; los que no caben a la frecuencia de muestreo se
 * plegaban y salían como notas ajenas, a solo −16…−30 dB de la buena con la
 * resonancia alta y tonos de 5 a 9 kHz. Aquí se mide todo lo que sale fuera de
 * los armónicos de la entrada, y que el arreglo casi no retrase la señal.
 */

import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';

const SR = 48000;
const N = 1 << 14;
let nuevoFiltro;
const random = Math.random;

before(async () => {
  ({ nuevoFiltro } = await import('../../design/filtros/banco.mjs'));
  Math.random = () => 0.5; // sin el ruido de fondo: queda solo la distorsión
});
after(() => { Math.random = random; });

/** `cutoffHz` es la frecuencia a la que resuena; la señal, en voltios. */
function render(tipo, { signal, cutoffHz, response, length }) {
  return nuevoFiltro(tipo).pasar(length / SR, {
    cv: Math.log2(cutoffHz / 1000), response, level: 0.5, senal: t => signal(Math.round(t * SR))
  });
}

/** Energía fuera de los armónicos de la entrada, en dB sobre el total, a punto de oscilar en esa misma nota. */
function aliasing(tipo, hz, voltios) {
  const bin = Math.round(hz * N / SR);
  const x = render(tipo, {
    signal: n => voltios * Math.sin(2 * Math.PI * bin * (n % N) / N), cutoffHz: hz, response: tipo === 'bajo' ? 2.8 : 5.8, length: 2 * N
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
  for (const [tipo, hz, normal, aTope] of [
    ['bajo', 3010, -100, -50], ['bajo', 5030, -100, -42], ['bajo', 7030, -100, -33], ['bajo', 9010, -90, -35],
    ['alto', 3010, -100, -60], ['alto', 5030, -70, -50], ['alto', 7030, -75, -44], ['alto', 9010, -60, -38]
  ]) {
    it(`paso ${tipo} a ${hz} Hz: por debajo de ${normal} dB con 1 V, y de ${aTope} dB con 4 V, chocando con los topes del chip`, () => {
      for (const [voltios, limite] of [[1, normal], [4, aTope]]) {
        const dB = aliasing(tipo, hz, voltios);
        assert.ok(dB < limite, `${voltios} V: ${dB.toFixed(1)} dB`);
      }
    });
  }

  it('el paso alto abierto retrasa menos de 4 muestras: no hace peine con la directa', () => {
    const hz = 1000;
    const x = render('alto', { signal: n => 0.05 * Math.sin(2 * Math.PI * hz * n / SR), cutoffHz: 3, response: 0, length: 9600 });
    let re = 0, im = 0;
    for (let n = 4800; n < 9600; n++) {
      re += x[n] * Math.sin(2 * Math.PI * hz * n / SR);
      im += x[n] * Math.cos(2 * Math.PI * hz * n / SR);
    }
    // Sale del revés, como en el plano: se mide contra la entrada invertida
    const delay = -Math.atan2(-im, -re) / (2 * Math.PI * hz) * SR;
    assert.ok(Math.abs(delay) < 4, `${delay.toFixed(2)} muestras`);
  });
});
