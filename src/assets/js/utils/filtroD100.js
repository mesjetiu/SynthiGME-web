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

/**
 * Lo que deja pasar un paso bajo con sus mandos así: la cuenta del worklet para una señal pequeña, con la frecuencia de muestreo a la
 * que trabaja (al doble). Todo respecto a lo que pasa por debajo del corte sin Response, así que Level no cuenta.
 *
 * Oscilando, la onda crece hasta que el chip topa y al lazo le queda la ganancia justa: la de `q` = 1.
 *
 * @param {Object} banco filterConfig.lowPass
 * @param {number} frecuencia mando, de 0 a 10
 * @param {number} response mando, de 0 a 10
 * @param {number} [fs] frecuencia de muestreo
 * @param {number} [cv] lo que le suman los cables (V)
 * @returns {{ corte: number, q: number, oscila: boolean, fondo: number, pico: number, realce: number, enDb: (hz: number) => number }}
 *   `corte`, los polos (Hz); `fondo`, lo que queda por debajo del corte (dB); `pico`, dónde se levanta el borde (Hz) y `realce`,
 *   cuánto sobre el fondo (dB; infinito si oscila)
 */
export function pasoBajo(banco, frecuencia, response, fs = 48000, cv = 0) {
  const corte = polo(banco, frecuencia, cv);
  const suena = Math.min(corte * banco.oscila, 20000);
  const g = Math.tan(Math.PI * suena / (2 * fs)) * corte / suena;
  const q = haciaLaOscilacion(banco, response);
  const oscila = q >= 1;
  const k = Math.min(1, q) * banco.realimentacionCritica * banco.entradaDeEtapa ** 3;
  const [wChip, wNivel] = [c.salida.tauChip, c.salida.tauNivel].map(tau => 2 * Math.PI * tau);

  const enDb = (hz) => {
    const x = Math.tan(Math.PI * hz / (2 * fs)) / g;
    const u = x * x;
    const [a2, b2] = [(wChip * hz) ** 2, (wNivel * hz) ** 2];
    // (1 + jx)⁴ + k · (lo que deja pasar C11)
    const re = 1 - 6 * u + u * u + k * a2 / (1 + a2);
    const im = 4 * x * (1 - u) + k * wChip * hz / (1 + a2);
    return 10 * Math.log10(a2 / (1 + a2) * b2 / (1 + b2) / (re * re + im * im));
  };

  // Donde menos frena: el mínimo de |(1 + jx)⁴ + k|², que solo tiene uno entre 0 y el corte
  const frena = (u) => (1 + k - 6 * u + u * u) ** 2 + 16 * u * (1 - u) ** 2;
  let [de, a] = [0, 1];
  for (let i = 0; i < 40; i++) {
    const tercio = (a - de) / 3;
    if (frena(de + tercio) < frena(a - tercio)) a -= tercio; else de += tercio;
  }
  const u = oscila ? 1 : (de + a) / 2;
  return {
    corte, q, oscila, enDb,
    fondo: -20 * Math.log10(1 + k),
    pico: 2 * fs / Math.PI * Math.atan(Math.sqrt(u) * g),
    realce: oscila ? Infinity : Math.max(0, 10 * Math.log10((1 + k) ** 2 / frena(u)))
  };
}
