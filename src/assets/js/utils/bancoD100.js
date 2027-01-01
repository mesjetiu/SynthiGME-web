/**
 * El banco de ocho octavas del Synthi 100 de 1982: los números de sus filtros y lo que dejan pasar con los mandos así. De aquí los toma
 * modules/octaveFilterBank.js para sonar y ui/dibujosDeMandos.js para enseñarlo, así que no hay dos cuentas. Las piezas de las que salen:
 * configs/modules/octaveFilterBank.config.js, `circuito`. Los mandos van de 0 a 10.
 */
import config from '../configs/modules/octaveFilterBank.config.js';
import { dialToLogGain } from './audioConversions.js';

const { circuito, levelLogBase } = config;

/** Lo que recibe el BiquadFilterNode de una banda. El biquad estrecha las agudas; con esa `q` conservan su ancho. */
export function filtroDeOctava(banda, fs) {
  const hz = circuito.centros[banda];
  const w = 2 * Math.PI * hz / fs;
  return { hz, q: circuito.q * Math.sin(w) / w };
}

/** Lo que deja pasar el mando de una banda, de 0 a 1. */
export const gananciaDeOctava = (dial) => dialToLogGain(dial, levelLogBase);

const enDb = (cuanto) => 20 * Math.log10(cuanto);

/**
 * Lo que deja pasar el banco a una señal pequeña, que no llega a los topes: el biquad de paso banda, 1 / (1 + jQ(r − 1/r)), con `r` la
 * frecuencia entre la del centro, las dos como las tuerce el muestreo.
 *
 * @param {number[]} diales los ocho mandos
 * @param {number} [fs] frecuencia de muestreo
 * @returns {{ banda: (i: number, hz: number) => number, suma: (hz: number) => number }} en dB; −Infinity si no pasa nada. En `suma`,
 *   cada banda con su fase: donde se cruzan, unas se ayudan y otras se quitan
 */
export function bancoDeOctavas(diales, fs = 48000) {
  const bandas = diales.map((dial, i) => {
    const { hz, q } = filtroDeOctava(i, fs);
    return { q, centro: Math.tan(Math.PI * hz / fs), sube: circuito.ganancia * gananciaDeOctava(dial) };
  });
  /** La parte en cuadratura, con la otra en 1: la banda es `sube` / (1 + j·desvio). */
  const desvio = ({ q, centro }, tuerce) => q * (tuerce / centro - centro / tuerce);
  return {
    banda(i, hz) {
      return enDb(bandas[i].sube / Math.hypot(1, desvio(bandas[i], Math.tan(Math.PI * hz / fs))));
    },
    suma(hz) {
      const tuerce = Math.tan(Math.PI * hz / fs);
      let [re, im] = [0, 0];
      for (const b of bandas) {
        const d = desvio(b, tuerce);
        const parte = b.sube / (1 + d * d);
        re += parte;
        im -= parte * d;
      }
      return enDb(Math.hypot(re, im));
    }
  };
}
