/**
 * MIC AMP: los dos amplificadores de micrófono de la regleta (panel C). Cada uno sube la señal de un micrófono al nivel
 * que piden los INPUT AMPLIFIERS y la mete en uno de ellos: de serie, el 1 en el INPUT 1 y el 2 en el 2, que es donde los
 * pone el Handbook («Inputs 1 and 2 have special additional microphone sockets», PDF 17). Se suma a lo que le llegue por
 * su enchufe de línea.
 *
 * El manual técnico trae el dibujo de la placa (D100-11 A1: dos integrados y un ajuste), sin valores. La ganancia es a
 * ojo: la de un micrófono de ordenador, que ya llega amplificado por la tarjeta, no la de uno profesional a secas.
 *
 * No se crea nada hasta que hace falta: son cuatro nodos.
 */

import { crearTope } from '../utils/topeD100.js';
import { inputAmplifierConfig, microphoneAmpConfig } from '../configs/index.js';

const { placa } = inputAmplifierConfig;
const { count, ganancia, tope } = microphoneAmpConfig;
/** El tope del operacional, contado como lo cuenta la entrada: 1 es lo más que da la tarjeta */
const TECHO = tope / placa.entra;

export class MicrophoneAmps {
  /** @param {() => import('./inputAmplifier.js').InputAmplifierModule} entradas los INPUT AMPLIFIERS */
  constructor(entradas) {
    this._entradas = entradas;
    /** A qué INPUT va cada uno, desde 0 */
    this.destinos = Array.from({ length: count }, (_, i) => i);
    /** @type {Array<{entra: GainNode, tope: WaveShaperNode, va: AudioNode|null}>} */
    this._amplis = [];
  }

  /** Donde se conecta la entrada física de un micrófono; null si aún no hay audio. */
  getInputNode(i) {
    return this._ampli(i)?.entra ?? null;
  }

  /** @param {number} entrada desde 0 */
  setDestino(i, entrada) {
    this.destinos[i] = entrada;
    if (this._amplis[i]) this._conectar(i);
  }

  _ampli(i) {
    const nodo = this._entradas()?.getInputNode(this.destinos[i]);
    if (!nodo || !(i >= 0 && i < count)) return null;
    if (!this._amplis[i]) {
      const ctx = this._entradas().getAudioCtx();
      const entra = ctx.createGain();
      entra.gain.value = ganancia / TECHO;
      const salida = crearTope(ctx, TECHO);
      entra.connect(salida);
      this._amplis[i] = { entra, tope: salida, va: null };
    }
    this._conectar(i);
    return this._amplis[i];
  }

  _conectar(i) {
    const ampli = this._amplis[i];
    const nodo = this._entradas()?.getInputNode(this.destinos[i]);
    if (!nodo || ampli.va === nodo) return;
    ampli.tope.disconnect();
    ampli.tope.connect(nodo);
    ampli.va = nodo;
  }
}
