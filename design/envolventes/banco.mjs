// El worklet de las envolventes, en Node: para el papel (circuito.mjs) y para los tests.
import { envelopeShaperConfig } from '../../src/assets/js/configs/index.js';

export const FS = 48000;
const BLOQUE = 128;
const TOMAS = ['senal', 'disparo', 'puerta', 'delay', 'attack', 'decay', 'sustain', 'release'];

let Procesador = null;
globalThis.sampleRate ??= FS;
globalThis.AudioWorkletProcessor ??= class {
  constructor() { this.port = { onmessage: null, postMessage() {} }; }
};
{
  const antes = globalThis.registerProcessor;
  globalThis.registerProcessor = (_, clase) => { Procesador = clase; };
  await import('../../src/assets/js/worklets/envelopeShaper.worklet.js');
  globalThis.registerProcessor = antes;
}

/**
 * Una envolvente recién hecha. Los mandos, en su dial; por defecto, todo al mínimo, en Gated y con
 * los dos niveles a tope.
 */
export function nuevaEnvolvente(mandos = {}) {
  const { circuito, signalLevelCurve, ramps } = envelopeShaperConfig;
  const p = new Procesador({ processorOptions: { circuito, logBase: signalLevelCurve.logBase, ramps } });
  const pilotos = [];
  let muestra = 0;
  p.port.postMessage = (m) => { if (m.type === 'active') pilotos.push({ t: muestra / FS, encendido: m.value }); };
  const enviar = (type, value) => p.port.onmessage({ data: { type, value } });
  const poner = (m) => {
    for (const [mando, valor] of Object.entries(m)) enviar(`set${mando[0].toUpperCase()}${mando.slice(1)}`, valor);
  };
  poner({ mode: 2, delay: 0, attack: 0, decay: 0, sustain: 0, release: 0, envelopeLevel: 5, signalLevel: 10, ...mandos });
  return {
    procesador: p,
    pilotos,
    poner,
    boton: (pulsado) => enviar('gate', pulsado),

    /**
     * Deja pasar un rato. En las tomas (`senal`, `disparo`, `puerta`, `delay`…), voltios: un número o
     * una función del tiempo; lo que no se da está sin enchufar.
     * @returns {{env: Float64Array, senal: Float64Array}} en voltios
     */
    pasar(segundos, tomas = {}) {
      const bloques = Math.max(1, Math.round(segundos * FS / BLOQUE));
      const env = new Float64Array(bloques * BLOQUE);
      const senal = new Float64Array(bloques * BLOQUE);
      for (let b = 0; b < bloques; b++) {
        const entradas = TOMAS.map((k) => {
          const f = tomas[k];
          if (f === undefined) return [];
          return [Float32Array.from({ length: BLOQUE }, (_, i) => (typeof f === 'function' ? f((muestra + i) / FS) : f) / 4)];
        });
        const sale = [[new Float32Array(BLOQUE)], [new Float32Array(BLOQUE)]];
        p.process(entradas, sale);
        for (let i = 0; i < BLOQUE; i++) {
          env[b * BLOQUE + i] = sale[0][0][i] * 4;
          senal[b * BLOQUE + i] = sale[1][0][i] * 4;
        }
        muestra += BLOQUE;
      }
      return { env, senal };
    }
  };
}

/** Segundos hasta la primera muestra que cumple, o Infinity. */
export function cuando(x, cumple) {
  const i = x.findIndex(cumple);
  return i < 0 ? Infinity : i / FS;
}
