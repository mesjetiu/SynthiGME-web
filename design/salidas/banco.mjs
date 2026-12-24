// El worklet del canal de salida, en Node: para el papel (circuito.mjs) y para los tests.
import { outputChannelConfig } from '../../src/assets/js/configs/index.js';

export const FS = 48000;
const BLOQUE = 128;

let Procesador = null;
globalThis.sampleRate ??= FS;
globalThis.AudioWorkletProcessor ??= class {
  constructor() {
    this.port = { onmessage: null, _messages: [], postMessage(m) { this._messages.push(m); } };
  }
};
{
  const antes = globalThis.registerProcessor;
  globalThis.registerProcessor = (_, clase) => { Procesador = clase; };
  await import('../../src/assets/js/worklets/outputChannel.worklet.js');
  globalThis.registerProcessor = antes;
}

/** Un canal recién hecho, con sus mandos en las unidades del worklet. */
export function nuevoCanal({ fader = 0, filtro = 0, abierto = 1, pan = 0, medir = false } = {}) {
  const p = new Procesador({ processorOptions: outputChannelConfig.circuito });
  if (medir) p.port.onmessage({ data: { type: 'enableMeter' } });
  const mandos = { fader, filtro, abierto, pan };
  let t = 0;
  return {
    procesador: p,
    mandos,
    get medidas() { return p.port._messages.filter((m) => m.type === 'meter'); },

    /**
     * Le pasa señal un rato y devuelve lo que sale desde `desde` segundos.
     * @param {number} dura - segundos
     * @param {(t: number) => number|null} senal - null: nada conectado
     * @param {{desde?: number, cv?: (t: number) => number}} [opciones]
     */
    tocar(dura, senal, { desde = dura / 2, cv = null } = {}) {
      const bloques = Math.ceil(dura * FS / BLOQUE);
      const salen = { vuelta: [], salida: [], izq: [], der: [] };
      for (let b = 0; b < bloques; b++) {
        const de = (f) => f ? [Float32Array.from({ length: BLOQUE }, (_, i) => f((t + i) / FS))] : [];
        const out = Array.from({ length: 4 }, () => [new Float32Array(BLOQUE)]);
        p.process([de(senal), de(cv)], out, {
          fader: [mandos.fader], filtro: [mandos.filtro], abierto: [mandos.abierto], pan: [mandos.pan]
        });
        if (b * BLOQUE >= desde * FS) {
          ['vuelta', 'salida', 'izq', 'der'].forEach((k, i) => salen[k].push(...out[i][0]));
        }
        t += BLOQUE;
      }
      return salen;
    },

    /** Amplitud de pico de un seno de frecuencia `f` dentro de `x` (ventana de Hann). */
    nivel(x, f) {
      let re = 0, im = 0, w = 0;
      for (let i = 0; i < x.length; i++) {
        const h = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / x.length);
        re += h * x[i] * Math.cos(2 * Math.PI * f * i / FS);
        im += h * x[i] * Math.sin(2 * Math.PI * f * i / FS);
        w += h;
      }
      return 2 * Math.hypot(re, im) / w;
    }
  };
}
