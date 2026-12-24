/**
 * Lo que marcan los mandos de una envolvente del Synthi 100 de 1982, para enseñarlo.
 *
 * Los números y las piezas de las que salen: configs/modules/envelopeShaper.config.js, `circuito`.
 * Las mismas cuentas, muestra a muestra, en worklets/envelopeShaper.worklet.js.
 * Los mandos van de 0 a 10; las tensiones de la matriz, en voltios.
 */
import { envelopeShaperConfig } from '../configs/index.js';

const c = envelopeShaperConfig.circuito;
const entre = (x, min, max) => Math.max(min, Math.min(max, x));

/** Voltios del cursor de Attack, Decay, Sustain y Release. */
export const voltiosDeMando = (dial) => c.vcc * dial / 10;
/** Voltios del cursor de Delay, que va de −12 a +12. */
export const voltiosDeDelay = (dial) => -c.vcc + c.delay.mando * dial / 10;

/** Constante de tiempo (s) de una fase, con los voltios que le lleguen. */
export function constanteDeTiempo(voltios) {
  const control = entre(voltios, -c.tiempos.diodo, c.tope.bajo);
  return c.tiempos.rc * Math.pow(10, c.tiempos.decadasPorVoltio * control);
}

/** Lo que tarda el Attack (s) en subir de cero al pico. */
export const tiempoDeAttack = (dial, cv = 0) =>
  constanteDeTiempo(voltiosDeMando(dial) - c.tiempos.menosEnAttack + cv) * Math.log(c.chip.techo / (c.chip.techo - c.chip.pico));

/** Lo que tardan Decay y Release (s) en hacer el 95 % del camino: la curva no llega nunca del todo. */
export const tiempoDeCaida = (dial, cv = 0) => 3 * constanteDeTiempo(voltiosDeMando(dial) + cv);

/** Lo que dura el Delay (s). Va en línea recta con el mando. */
export function tiempoDeDelay(dial, cv = 0) {
  const { divisor, reposo, pendiente, minimo } = c.delay;
  const ic4 = entre(-(voltiosDeDelay(dial) + cv), -c.tope.bajo, c.tope.alto);
  return Math.max(minimo, (reposo - ic4 * divisor) / pendiente);
}

/** Voltios de la envolvente en el sustain (el pico topa en 10,5). */
export function voltiosDeSustain(dial, cv = 0) {
  const ic11 = entre(voltiosDeMando(dial) - cv, 0, c.tope.alto);
  return Math.min(c.tope.alto, Math.min(c.chip.pico, ic11 * c.sustain.divisor) * c.salida.ganancia);
}

/** Pico de la envolvente que sale a la matriz (V), con su signo. */
export const picoDeEnvolvente = (dial) => c.tope.alto * dial / 5;
