/**
 * El reparto de una fuente (un canal, un bus de panorama, un envío) por los canales de la tarjeta:
 * una ganancia por canal, y casi todas a cero.
 *
 * Una ganancia a cero también se calcula en cada bloque, si va a alguna parte. Con dos altavoces
 * eran 34 y se llevaban un 3-4 % del hilo del sonido; con 16 salidas son cientos
 * (design/coste/LEEME.md). Así que cada una solo está unida a su maestro mientras no valga cero.
 *
 * El corte va siempre en ese lado y nunca entre la fuente y la ganancia: en Chromium, unir o
 * separar algo de una curva (WaveShaper) hace saltar lo que suena.
 */
import { setParamSmooth } from './engine.js';

/** Lo que se espera para separar una que baja a cero: 16 veces la constante de la rampa, -145 dB */
export const ESPERA_AL_SEPARAR_MS = 500;

export class Reparto {
  /**
   * @param {AudioContext} ctx
   * @param {AudioNode} fuente
   * @param {{vivo?: boolean}} [opciones] - `vivo`: con todo a cero, dejar una unida. Sin ninguna, el
   *   navegador dejaría de pedirle nada a la fuente, y lo que hay detrás (un eco, un oscilador) se
   *   quedaría parado a medias hasta que se le diera una salida
   */
  constructor(ctx, fuente, { vivo = false } = {}) {
    Object.assign(this, { ctx, fuente, vivo, cables: [] });
  }

  /** Las ganancias, una por canal de la tarjeta. */
  get ganancias() {
    return this.cables.map(c => c.ganancia);
  }

  /**
   * Hace las ganancias, y tira las que hubiera.
   * @param {GainNode[]} maestros - uno por canal de la tarjeta
   * @param {number[]} [valores]
   * @returns {GainNode[]}
   */
  montar(maestros, valores = []) {
    for (const c of this.cables) {
      clearTimeout(c.espera);
      c.ganancia.disconnect();
      // También de la fuente, o se le quedan colgando. Un canal dormido ya la tiene suelta
      try { this.fuente.disconnect(c.ganancia); } catch { /* lo estaba */ }
    }
    this.cables = maestros.map((maestro, ch) => {
      const ganancia = this.ctx.createGain(), vale = valores[ch] ?? 0;
      ganancia.gain.value = vale;
      this.fuente.connect(ganancia);
      return { ganancia, maestro, vale, unida: false, espera: null };
    });
    this._repasar();
    return this.ganancias;
  }

  /**
   * Lleva un canal a un valor, con rampa.
   * @param {number} ch
   * @param {number} valor
   * @returns {boolean} si la tarjeta tiene ese canal
   */
  poner(ch, valor) {
    const c = this.cables[ch];
    if (!c) return false;
    if (!valor && !c.vale) return true;
    c.vale = valor;
    this._repasar();          // al subir, unida antes de la rampa
    setParamSmooth(c.ganancia.gain, valor, this.ctx);
    return true;
  }

  /** @param {boolean} vivo - si la fuente ha de seguir en marcha aunque no salga por ningún canal */
  mantener(vivo) {
    this.vivo = vivo;
    this._repasar();
  }

  _repasar() {
    const callado = !this.cables.some(c => c.vale);
    this.cables.forEach((c, ch) => {
      if (c.vale || (callado && this.vivo && ch === 0)) {
        clearTimeout(c.espera);
        c.espera = null;
        if (!c.unida) c.ganancia.connect(c.maestro);
        c.unida = true;
      } else if (c.unida && !c.espera) {
        c.espera = setTimeout(() => {
          c.espera = null;
          c.unida = false;
          c.ganancia.disconnect();
        }, ESPERA_AL_SEPARAR_MS);
      }
    });
  }
}
