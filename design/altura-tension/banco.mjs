// El worklet del convertidor de altura a tensión, en Node: para el papel (circuito.mjs) y para los tests.
import { pitchToVoltageConverterConfig } from '../../src/assets/js/configs/index.js';

export const FS = 48000;
const BLOQUE = 128;

globalThis.sampleRate ??= FS;
globalThis.AudioWorkletProcessor ??= class {
  constructor() { this.port = { onmessage: null, postMessage() {} }; }
};
let Procesador = null;
{
  const antes = globalThis.registerProcessor;
  globalThis.registerProcessor = (_, clase) => { Procesador = clase; };
  await import('../../src/assets/js/worklets/pitchToVoltageConverter.worklet.js');
  globalThis.registerProcessor = antes;
}

/** Un convertidor recién hecho. */
export function nuevoConvertidor() {
  const p = new Procesador({ processorOptions: { circuito: pitchToVoltageConverterConfig.circuito } });
  let muestra = 0;
  return {
    procesador: p,
    /** Deja pasar un rato de `onda(t)`, en voltios; sin ella, nada enchufado. Devuelve lo que sale, en voltios. */
    pasar(segundos, onda = null, spread = 1) {
      const bloques = Math.max(1, Math.round(segundos * FS / BLOQUE));
      const sale = new Float64Array(bloques * BLOQUE);
      const i = new Float32Array(BLOQUE);
      const o = [[new Float32Array(BLOQUE)]];
      for (let n = 0; n < bloques; n++) {
        if (onda) for (let k = 0; k < BLOQUE; k++) i[k] = onda((muestra + k) / FS) / 4;
        p.process(onda ? [[i]] : [[]], o, { spread: Float32Array.of(spread) });
        for (let k = 0; k < BLOQUE; k++) sale[n * BLOQUE + k] = o[0][0][k] * 4;
        muestra += BLOQUE;
      }
      return sale;
    }
  };
}

const armonicos = (f, tope = 20000) => Math.floor(tope / f);
/** Ondas de prueba, sin aliasing: `f` en Hz y `a`, la amplitud en voltios. */
export const ondas = {
  seno: (f, a = 2) => (t) => a * Math.sin(2 * Math.PI * f * t),
  sierra: (f, a = 2) => (t) => {
    let s = 0;
    for (let n = 1; n <= armonicos(f); n++) s += Math.sin(2 * Math.PI * n * f * t) / n;
    return a * s * 2 / Math.PI;
  },
  cuadrada: (f, a = 2) => (t) => {
    let s = 0;
    for (let n = 1; n <= armonicos(f); n += 2) s += Math.sin(2 * Math.PI * n * f * t) / n;
    return a * s * 4 / Math.PI;
  },
  /** La fundamental con esa parte de la energía, y lo demás en la octava */
  floja: (f, parte, a = 2) => (t) => a * (Math.sqrt(parte) * Math.sin(2 * Math.PI * f * t)
    + Math.sqrt(1 - parte) * Math.sin(4 * Math.PI * f * t + 1))
};

export const media = (x) => x.reduce((s, v) => s + v, 0) / x.length;
