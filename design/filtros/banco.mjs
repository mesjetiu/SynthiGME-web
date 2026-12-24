// El worklet de los filtros, en Node: para el papel (circuito.mjs) y para los tests.
import { filterConfig } from '../../src/assets/js/configs/index.js';
import { opcionesDelWorklet } from '../../src/assets/js/utils/filtroD100.js';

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
  await import('../../src/assets/js/worklets/synthiFilter.worklet.js');
  globalThis.registerProcessor = antes;
}

export const BANCOS = { bajo: filterConfig.lowPass, alto: filterConfig.highPass };

/** Un filtro recién hecho, 'bajo' o 'alto'. */
export function nuevoFiltro(tipo) {
  const p = new Procesador({ processorOptions: opcionesDelWorklet(BANCOS[tipo]) });
  let muestra = 0;
  return {
    procesador: p,
    /**
     * Deja pasar un rato. `senal` y `cv` en voltios, un número o una función del tiempo; `level`, la
     * fracción del mando de nivel.
     * @returns {Float64Array} lo que sale a la matriz, en voltios
     */
    pasar(segundos, { dial = 5, response = 0, level = 1, senal, cv = 0 } = {}) {
      const bloques = Math.max(1, Math.round(segundos * FS / BLOQUE));
      const sale = new Float64Array(bloques * BLOQUE);
      const en = (f, i) => (typeof f === 'function' ? f((muestra + i) / FS) : f);
      for (let b = 0; b < bloques; b++) {
        const entra = senal === undefined ? [] : [Float32Array.from({ length: BLOQUE }, (_, i) => en(senal, i) / 4)];
        const control = Float32Array.from({ length: BLOQUE }, (_, i) => ((dial - 5) * 2.4 + en(cv, i)) / 4);
        const o = [[new Float32Array(BLOQUE)]];
        p.process([entra], o, {
          cutoffControl: control, response: new Float32Array([response]), level: new Float32Array([level])
        });
        for (let i = 0; i < BLOQUE; i++) sale[b * BLOQUE + i] = o[0][0][i] * 4;
        muestra += BLOQUE;
      }
      return sale;
    }
  };
}

/** Amplitud (V) y fase de una frecuencia en un trozo con ciclos enteros. */
export function componente(x, hz, desde = 0) {
  let re = 0, im = 0;
  const n = x.length - desde;
  for (let i = 0; i < n; i++) {
    const a = 2 * Math.PI * hz * (i + desde) / FS;
    re += x[i + desde] * Math.sin(a);
    im += x[i + desde] * Math.cos(a);
  }
  return { amplitud: 2 * Math.hypot(re, im) / n, fase: Math.atan2(im, re) };
}

/** Frecuencia por pasos por cero hacia arriba, afinados entre muestras. */
export function frecuenciaDe(x) {
  let primero = -1, ultimo = -1, n = -1;
  for (let i = 1; i < x.length; i++) {
    if (x[i - 1] < 0 && x[i] >= 0) {
      ultimo = i - x[i] / (x[i] - x[i - 1]);
      if (primero < 0) primero = ultimo;
      n++;
    }
  }
  return n > 0 ? n * FS / (ultimo - primero) : 0;
}
