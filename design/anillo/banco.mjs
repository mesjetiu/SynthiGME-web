// El worklet del modulador de anillo, en Node: para el papel (circuito.mjs) y para los tests.
import { ringModulatorConfig } from '../../src/assets/js/configs/index.js';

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
  await import('../../src/assets/js/worklets/ringModulator.worklet.js');
  globalThis.registerProcessor = antes;
}

/** Un modulador recién hecho. */
export function nuevoAnillo() {
  const p = new Procesador({ processorOptions: { circuito: ringModulatorConfig.circuito } });
  let muestra = 0;
  return {
    procesador: p,
    /**
     * Deja pasar un rato. `a` y `b` en voltios, un número o una función del tiempo (sin ellos, no hay
     * nada enchufado); `level`, la fracción del mando.
     * @returns {Float64Array} lo que sale a la matriz, en voltios
     */
    pasar(segundos, { a, b, level = 1 } = {}) {
      const bloques = Math.max(1, Math.round(segundos * FS / BLOQUE));
      const sale = new Float64Array(bloques * BLOQUE);
      const en = (f, i) => (typeof f === 'function' ? f((muestra + i) / FS) : f);
      const entrada = (f) => (f === undefined ? [] : [Float32Array.from({ length: BLOQUE }, (_, i) => en(f, i) / 4)]);
      for (let n = 0; n < bloques; n++) {
        const o = [[new Float32Array(BLOQUE)]];
        p.process([entrada(a), entrada(b)], o, { level: new Float32Array([level]) });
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
