/**
 * Lo que marcan los mandos de una envolvente del Synthi 100 de 1982, para enseñarlo.
 *
 * Los números y las piezas de las que salen: configs/modules/envelopeShaper.config.js, `circuito`.
 * Las mismas cuentas, muestra a muestra, en worklets/envelopeShaper.worklet.js.
 * Los mandos van de 0 a 10; las tensiones de la matriz, en voltios.
 */
import { envelopeShaperConfig } from '../configs/index.js';
import { ENV_MODES } from '../configs/modules/envelopeShaper.config.js';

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

// ─── La forma entera, según el modo ───

/** Voltios de la envolvente (IC17) con `v` en el condensador del chip: el pico topa, y la punta sale recortada. */
export const voltiosDeEnvolvente = (v) => Math.min(c.tope.alto, v * c.salida.ganancia);

/** Decibelios que gana la señal en el VCA, con esos voltios de envolvente y Signal Level a tope. */
export const gananciaDeSenal = (env) =>
  20 * Math.log10(c.vca.ganancia * c.vca.trasElMando) + c.vca.dbPorVoltio * (env - c.tope.alto);

/** La tensión del condensador (V) cuando un tramo lleva `t` segundos: una carga o una descarga de verdad. */
export const tensionEn = ({ desde, meta, tau }, t) => meta + (desde - meta) * Math.exp(-t / tau);

/** Gated y Hold se quedan en el sustain; los otros tres se cierran solos al acercarse a él (IC18). */
const { GATED_FR, FREE_RUN, GATED, HOLD } = ENV_MODES;

/**
 * Lo que hace una envolvente con los mandos así, sin nada en la matriz.
 *
 * Cada tramo, `{ fase, dura, desde, meta, tau }`: segundos, y voltios del condensador (`tensionEn`). Duran lo que dice su rótulo, salvo
 * donde el modo los corta: al cerrarse sola, Decay acaba en cuanto baja al umbral; y si da vueltas, Release, al llegar al reposo.
 *
 * @param {{ mode: number, delay: number, attack: number, decay: number, sustain: number, release: number }} mandos
 * @returns {{ tramos: Object[], seQueda: boolean, sinSoltar: boolean, periodo: number, nivel: number }} `seQueda`, si hay meseta tras Decay;
 *   `sinSoltar`, si Release no llega por sí solo (Hold); `periodo`, lo que dura una vuelta, o 0 si no las da; `nivel`, donde acaba Decay
 */
export function formaDeEnvolvente({ mode, delay, attack, decay, sustain, release }) {
  const { chip, salida, sustain: s, tiempos } = c;
  const seQueda = mode === GATED || mode === HOLD;
  const vueltas = mode === GATED_FR || mode === FREE_RUN;

  const pide = (seQueda ? s.ganancia : s.gananciaAuto) * voltiosDeMando(sustain) + (seQueda ? 0 : s.sumaAuto);
  const ic11 = entre(pide, -tiempos.diodo, c.tope.alto);
  const meta = entre(ic11 * s.divisor, 0, chip.pico);
  const suelta = ic11 * salida.sueltaAuto / salida.ganancia;
  const reposo = salida.reposo / salida.ganancia;
  const nivel = seQueda ? meta : suelta;

  const tauA = constanteDeTiempo(voltiosDeMando(attack) - tiempos.menosEnAttack);
  const tauD = constanteDeTiempo(voltiosDeMando(decay));
  const tauR = constanteDeTiempo(voltiosDeMando(release));
  const hasta = (desde, al, fin, tau) => tau * Math.log((desde - al) / (fin - al));

  // Dando vueltas, el Delay empieza con la caída de la anterior sin acabar
  const espera = tiempoDeDelay(delay);
  const sale = vueltas ? reposo : 0;
  const alSubir = sale * Math.exp(-espera / tauR);
  const tramos = [
    { fase: 'delay', dura: espera, desde: sale, meta: 0, tau: tauR },
    { fase: 'attack', dura: hasta(alSubir, chip.techo, chip.pico, tauA), desde: alSubir, meta: chip.techo, tau: tauA },
    { fase: 'decay', dura: seQueda ? 3 * tauD : hasta(chip.pico, meta, suelta, tauD), desde: chip.pico, meta, tau: tauD },
    { fase: 'release', dura: vueltas ? hasta(suelta, 0, reposo, tauR) : 3 * tauR, desde: nivel, meta: 0, tau: tauR }
  ];
  return { tramos, seQueda, sinSoltar: mode === HOLD, periodo: vueltas ? tramos.reduce((a, { dura }) => a + dura, 0) : 0, nivel };
}
