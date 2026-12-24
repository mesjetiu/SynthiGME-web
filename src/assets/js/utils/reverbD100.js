/**
 * La mezcla de la reverberación de 1982, para enseñarla: cuánto abre cada camino.
 *
 * Los números y las piezas de las que salen: configs/modules/reverberation.config.js, `circuito`.
 * Las mismas cuentas, muestra a muestra, en worklets/springReverb.worklet.js.
 */
import reverberationConfig from '../configs/modules/reverberation.config.js';

const { excitacion, mezcla, ota, suma, salida } = reverberationConfig.circuito;
const entre = (x, min, max) => Math.max(min, Math.min(max, x));

/** Voltios del cursor de Mix, de −12 a +12. */
export const voltiosDeMix = (dial) => mezcla.mando * (dial / 10 - 0.5);

/** Ganancia de la directa y de los muelles hasta el mando de nivel, para lo que suman el mando y la matriz (V). */
export function gananciasDeMezcla(voltios) {
  const { suma: { alto, bajo, inversor }, directa, muelle, corrienteMaxima, emisor } = mezcla;
  const ic2 = entre(-voltios, -bajo, alto);
  const ic4 = entre(-ic2 * inversor, -bajo, alto);
  const ganancia = (corriente) => entre(corriente, 0, corrienteMaxima) / ota.dosVt / ota.divisor * suma.resistencia;
  return {
    directa: ganancia((ic2 - emisor) / directa.resistencia + directa.reposo),
    muelle: ganancia((ic4 - emisor) / muelle.resistencia + muelle.reposo)
  };
}

/** Ganancia de la directa, plena y con Level a tope, de la matriz a la salida. */
export const gananciaDeLaDirecta = () => excitacion.ganancia * gananciasDeMezcla(voltiosDeMix(0)).directa * salida.ganancia;
