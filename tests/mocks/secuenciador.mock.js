/**
 * Un secuenciador de verdad —modules/sequencerModule.js con su worklet— en Node
 * y sin audio: los bloques se piden a mano, y lo que el worklet dice al hilo
 * principal espera en una fila hasta que se entrega, como en el navegador.
 */
import { createMockAudioContext, createMockAudioWorkletNode } from './audioContext.mock.js';

let Procesador;
globalThis.sampleRate = 48000;
globalThis.AudioWorkletProcessor ??= class { constructor() { this.port = { onmessage: null, postMessage() {} }; } };
const registrar = globalThis.registerProcessor;
globalThis.registerProcessor = (_, clase) => { Procesador = clase; };
await import('../../src/assets/js/worklets/sequencer.worklet.js');
globalThis.registerProcessor = registrar;

globalThis.AudioWorkletNode = class {
  constructor(_, nombre, opciones) {
    const nodo = createMockAudioWorkletNode(nombre, opciones);
    const p = nodo.procesador = new Procesador(opciones);
    nodo.porEntregar = [];
    nodo.port.postMessage = (data) => p.port.onmessage({ data: structuredClone(data) });
    p.port.postMessage = (data) => nodo.porEntregar.push(structuredClone(data));
    return nodo;
  }
};
const { SequencerModule } = await import('../../src/assets/js/modules/sequencerModule.js');

/** Entradas del worklet (Panel 5, cols. 51-55, y Panel 6, cols. 60-62). */
export const ENTRADA = { reloj: 0, reset: 1, adelante: 2, atras: 3, parar: 4, ace: 5, bdf: 6, llave: 7 };

export function secuenciador({ audio = true } = {}) {
  const sec = new SequencerModule({ audioCtx: audio ? createMockAudioContext() : null }, 'sequencer');
  const entradas = [Array.from({ length: 8 }, () => new Float32Array(128))];
  const salidas = [Array.from({ length: 13 }, () => new Float32Array(128))];
  let alto = false;
  let muestra = 0;
  const s = {
    sec,
    /** El pin de la fila 88 a la columna 51: el reloj interno lo hace avanzar */
    cable: false,
    /** Un oscilador de fuera en la entrada de reloj, en Hz; 0, ninguno */
    oscilador: 0,
    /** Pulsos que han salido por la fila 88 */
    pulsos: 0,
    arrancar() { sec.engine.audioCtx ??= createMockAudioContext(); sec.start(); },
    /** Tensión constante en una entrada, en voltios (digital 1 = 4 V). */
    poner(entrada, voltios) { entradas[0][entrada].fill(voltios / 4); },
    bloques(n = 1) {
      for (let i = 0; i < n; i++) {
        if (s.cable) entradas[0][ENTRADA.reloj].set(salidas[0][12]);
        if (s.oscilador) entradas[0][ENTRADA.reloj].forEach((_, m, e) => { e[m] = (muestra++ * s.oscilador / sampleRate) % 1 < 0.5 ? 1.25 : 0; });
        sec.workletNode?.procesador.process(entradas.flatMap(e => e.map(c => [c])), salidas);
        for (const v of salidas[0][12]) { if (v > 0.25 && !alto) s.pulsos++; alto = v > 0.25; }
      }
      return s;
    },
    /** Un pulso en el reloj externo: un paso. */
    pulso(n = 1) {
      for (let i = 0; i < n; i++) { s.poner(ENTRADA.reloj, 5); s.bloques(); s.poner(ENTRADA.reloj, 0); s.bloques(); }
      return s;
    },
    /** Lo que el worklet ha dicho llega al hilo principal. */
    entregar() {
      for (const data of sec.workletNode?.porEntregar.splice(0) ?? []) sec.workletNode.port.onmessage({ data });
      return s;
    },
    /** Tensión en un canal de salida, del 0 al 12, en voltios. */
    sale: (canal) => salidas[0][canal][127] * 4
  };
  if (audio) s.arrancar();
  return s;
}
