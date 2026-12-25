/**
 * MIC AMP: los dos amplificadores de micrófono de la regleta (panel C). Cada uno sube la señal de un micrófono al nivel
 * que piden los INPUT AMPLIFIERS y la mete en uno de ellos: de serie, el 1 en el INPUT 1 y el 2 en el 2, que es donde los
 * pone el Handbook («Inputs 1 and 2 have special additional microphone sockets», PDF 17). Se suma a lo que le llegue por
 * su enchufe de línea.
 *
 * El plano (D100-11 C1) son dos NE5534: ×165 fijo (301K / 1K82) y de ×1 a ×19 con un ajuste de placa (1 + 100K / 5K6): de 44 a
 * 70 dB. Eso es para un micrófono a secas, de milivoltios. El de un ordenador llega ya amplificado por la tarjeta, así que
 * aquí solo se pone lo que falta para el nivel de línea, y cuánto falta es a ojo. Lo que sí es del plano: los
 * condensadores de la entrada y de la salida no dejan pasar la continua, y topa donde sus operacionales.
 *
 * No se crea nada hasta que hace falta: son seis nodos.
 */

import { crearTope } from '../utils/topeD100.js';
import { inputAmplifierConfig, microphoneAmpConfig } from '../configs/index.js';

const { placa } = inputAmplifierConfig;
const { count, ganancia, graves, tope } = microphoneAmpConfig;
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
      const condensadores = ctx.createBiquadFilter();
      condensadores.type = 'highpass';
      condensadores.frequency.value = graves;
      condensadores.Q.value = -3;
      const salida = crearTope(ctx, TECHO);
      entra.connect(condensadores);
      condensadores.connect(salida);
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
