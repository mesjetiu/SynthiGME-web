// El worklet del ruido, en Node: para el papel (circuito.mjs) y para los tests.
import { noiseConfig } from '../../src/assets/js/configs/index.js';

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
  await import('../../src/assets/js/worklets/noiseGenerator.worklet.js');
  globalThis.registerProcessor = antes;
}

/** Un generador recién hecho. Con `fuente`, en vez del ruido de la unión entra eso, y sin control de ganancia. */
export function nuevoRuido(fuente) {
  const p = new Procesador({ processorOptions: { circuito: noiseConfig.circuito } });
  let muestra = 0;
  if (fuente) {
    p.union.pasar = () => fuente(muestra++ / FS);
    p.aCarga = p.aDescarga = 0;
    p.c2 = noiseConfig.circuito.agc.nivel;         // ganancia 1
  }
  return {
    procesador: p,
    /** Deja pasar un rato. `colour` de −1 a +1; `level`, la fracción del mando. En voltios. */
    pasar(segundos, { colour = 0, level = 1 } = {}) {
      const bloques = Math.max(1, Math.round(segundos * FS / BLOQUE));
      const sale = new Float64Array(bloques * BLOQUE);
      const o = [[new Float32Array(BLOQUE)]];
      for (let n = 0; n < bloques; n++) {
        o[0][0].fill(0);
        p.process([], o, { colour: Float32Array.of(colour), level: Float32Array.of(level) });
        for (let i = 0; i < BLOQUE; i++) sale[n * BLOQUE + i] = o[0][0][i] * 4;
      }
      return sale;
    }
  };
}

export const eficaz = (x) => Math.sqrt(x.reduce((s, v) => s + v * v, 0) / x.length);
