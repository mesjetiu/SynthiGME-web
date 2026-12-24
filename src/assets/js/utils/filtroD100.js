/**
 * Lo que marcan los mandos de un filtro del Synthi 100 de 1982, para enseñarlo.
 *
 * Los números y las piezas de las que salen: configs/modules/filter.config.js, `circuito`.
 * Las mismas cuentas, muestra a muestra, en worklets/synthiFilter.worklet.js.
 * Los mandos van de 0 a 10; las tensiones de la matriz, en voltios.
 */
import filterConfig from '../configs/modules/filter.config.js';

const c = filterConfig.circuito;

/** Voltios del cursor de Frequency, de −12 a +12. */
export const voltiosDeFrecuencia = (dial) => c.mandoDeFrecuencia * (dial / 10 - 0.5);

/** Voltios a la salida de IC2 con el mando a 5 y sin nada en la matriz: lo que pone VR1. */
export function reposoDeControl(banco) {
  const { poloUnidad, gananciaEnCero, voltiosPorOctava } = c.frecuencia;
  return -voltiosPorOctava * Math.log2(banco.polo / (poloUnidad * gananciaEnCero));
}

/** Frecuencia de los cuatro polos (Hz), con el suelo de IC2 y el techo del chip. */
export function polo(banco, dial, cv = 0) {
  const { poloUnidad, gananciaEnCero, gananciaMaxima, codo, voltiosPorOctava } = c.frecuencia;
  const pedido = reposoDeControl(banco) - voltiosDeFrecuencia(dial) - cv;
  const ic2 = Math.max(-c.tope.bajo, Math.min(c.tope.alto, pedido));
  const ganancia = gananciaEnCero * Math.pow(2, -ic2 / voltiosPorOctava);
  return poloUnidad * ganancia / Math.pow(1 + Math.pow(ganancia / gananciaMaxima, codo), 1 / codo);
}

/** Realimentación de la resonancia: cuántas veces vuelve a la entrada lo que sale. */
export function realimentacion(banco, dial) {
  const { mando, pendiente, codo, divisor, resistencia } = c.resonancia;
  const corriente = mando * dial / 10 / banco.resistenciaDeResponse;
  return pendiente * corriente / (1 + corriente / codo) * divisor * resistencia;
}

/** Lo que falta para oscilar: de 0 a 1, y por encima de 1 ya oscila. */
export const haciaLaOscilacion = (banco, dial) => realimentacion(banco, dial) / banco.realimentacionCritica;

/** Lo que recibe el worklet de un filtro de ese banco. */
export function opcionesDelWorklet(banco) {
  const { mode, resistenciaDeResponse, entradaDeEtapa, oscila, realimentacionCritica } = banco;
  return { circuito: c, mode, resistenciaDeResponse, entradaDeEtapa, oscila, realimentacionCritica, reposo: reposoDeControl(banco) };
}
