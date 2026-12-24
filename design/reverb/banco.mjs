// El worklet de la reverberación, en Node: para el papel (circuito.mjs) y para los tests.
import { reverberationConfig } from '../../src/assets/js/configs/index.js';
import { voltiosDeMix } from '../../src/assets/js/utils/reverbD100.js';

export const FS = 48000;
const BLOQUE = 128;

let Procesador = null;
globalThis.sampleRate ??= FS;
globalThis.AudioWorkletProcessor ??= class {
  constructor() { this.port = { onmessage: null, postMessage() {} }; }
};
{
  const antes = globalThis.registerProcessor;
  globalThis.registerProcessor = (_, clase) => { Procesador = clase; };
  await import('../../src/assets/js/worklets/springReverb.worklet.js');
  globalThis.registerProcessor = antes;
}

/** Una reverberación recién hecha. */
export function nuevaReverb() {
  const p = new Procesador({ processorOptions: { circuito: reverberationConfig.circuito } });
  let muestra = 0;
  return {
    procesador: p,
    /**
     * Deja pasar un rato. `senal` y `cv` (lo que llega de la matriz) en voltios, un número o una función
     * del tiempo; `mix`, el mando de 0 a 10; `level`, la fracción del suyo.
     * @returns {Float64Array} lo que sale a la matriz, en voltios
     */
    pasar(segundos, { senal, mix = 0, cv = 0, level = 1 } = {}) {
      const bloques = Math.max(1, Math.round(segundos * FS / BLOQUE));
      const sale = new Float64Array(bloques * BLOQUE);
      const en = (f, i) => (typeof f === 'function' ? f((muestra + i) / FS) : f);
      for (let n = 0; n < bloques; n++) {
        const entra = senal === undefined ? [] : [Float32Array.from({ length: BLOQUE }, (_, i) => en(senal, i) / 4)];
        const mixControl = Float32Array.from({ length: BLOQUE }, (_, i) => (voltiosDeMix(mix) + en(cv, i)) / 4);
        const o = [[new Float32Array(BLOQUE)]];
        p.process([entra], o, { mixControl, level: new Float32Array([level]) });
        for (let i = 0; i < BLOQUE; i++) sale[n * BLOQUE + i] = o[0][0][i] * 4;
        muestra += BLOQUE;
      }
      return sale;
    }
  };
}

export const seno = (voltios, hz) => (t) => voltios * Math.sin(2 * Math.PI * hz * t);

/** Amplitud (V) de una frecuencia en un trozo con ciclos enteros. */
export function amplitudDe(x, hz, desde = 0) {
  let re = 0, im = 0;
  const n = x.length - desde;
  for (let i = 0; i < n; i++) {
    const w = 2 * Math.PI * hz * (i + desde) / FS;
    re += x[i + desde] * Math.sin(w);
    im += x[i + desde] * Math.cos(w);
  }
  return 2 * Math.hypot(re, im) / n;
}

export const eficaz = (x) => Math.sqrt(x.reduce((s, v) => s + v * v, 0) / x.length);

/** Ruido de una banda (Hz), siempre el mismo: senos de fase revuelta. */
export function banda(voltios, desde, hasta, cuantos = 200) {
  const senos = Array.from({ length: cuantos }, (_, n) => [
    2 * Math.PI * (desde + (hasta - desde) * (n + 0.5) / cuantos), (n * n * 2.399) % (2 * Math.PI)
  ]);
  const cada = voltios * Math.sqrt(2 / cuantos);
  return (t) => senos.reduce((s, [w, fase]) => s + Math.sin(w * t + fase), 0) * cada;
}
