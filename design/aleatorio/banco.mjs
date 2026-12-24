// El worklet del generador aleatorio, en Node: para el papel (circuito.mjs) y para los tests.
import { randomVoltageConfig } from '../../src/assets/js/configs/index.js';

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
  await import('../../src/assets/js/worklets/randomCV.worklet.js');
  globalThis.registerProcessor = antes;
}

/** Un generador recién hecho. */
export function nuevoAleatorio() {
  const p = new Procesador({ processorOptions: { circuito: randomVoltageConfig.circuito } });
  return {
    procesador: p,
    /**
     * Deja pasar un rato. Los mandos, en su posición del panel.
     * @returns {{v1: Float64Array, v2: Float64Array, key: Float64Array}} en voltios
     */
    pasar(segundos, { mean = 0, variance = -5, voltage1 = 1, voltage2 = 1, key = 5 } = {}) {
      const mandos = {
        mean: Float32Array.of(mean * 2.4),
        variance: Float32Array.of((variance + 5) / 10),
        voltage1: Float32Array.of(voltage1),
        voltage2: Float32Array.of(voltage2),
        key: Float32Array.of(key / 5)
      };
      const bloques = Math.max(1, Math.round(segundos * FS / BLOQUE));
      const sale = [0, 1, 2].map(() => new Float64Array(bloques * BLOQUE));
      const o = [0, 1, 2].map(() => [new Float32Array(BLOQUE)]);
      for (let n = 0; n < bloques; n++) {
        for (const [canal] of o) canal.fill(0);
        p.process([], o, mandos);
        for (let c = 0; c < 3; c++) for (let i = 0; i < BLOQUE; i++) sale[c][n * BLOQUE + i] = o[c][0][i] * 4;
      }
      return { v1: sale[0], v2: sale[1], key: sale[2] };
    }
  };
}

/** Las muestras donde empieza cada pulso de Key (con el mando en positivo). */
export function disparos(key) {
  const donde = [];
  for (let i = 1; i < key.length; i++) if (key[i] > 0 && key[i - 1] <= 0) donde.push(i);
  return donde;
}
