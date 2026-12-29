/**
 * Poner los valores sin suavizar cuando no los mueve una mano.
 *
 * El suavizado de los mandos es para la mano. Hay dos marcas, y las dos las miran `setParamSmooth`, los osciladores y los
 * mensajes a los worklets:
 *
 * - `true`, mientras se carga un patch o se reinicia todo: el volumen está bajado y no hay nada que cuidar. La lleva
 *   `conElSonidoBajado` (core/engine.js).
 * - `MOMENTO`, con el sonido puesto: deshacer, rehacer, un paso de un tutorial, reiniciar un mando, un módulo o un panel.
 *   La altura, el corte de un filtro y las tensiones van de golpe; lo que cambia lo fuerte que suena, en `FUNDIDO_S`,
 *   que no se nota y sin él chasca (design/coste/LEEME.md, F1i6).
 */
export const MOMENTO = 'momento';

/** Lo que dura el fundido de un nivel que no mueve una mano (s), y su constante de tiempo en los que van por ella. */
export const FUNDIDO_S = 0.005;
export const FUNDIDO_TAU_S = 0.0012;

let marca = false;

export const deGolpe = () => marca;
export const setDeGolpe = (si) => { marca = si === MOMENTO ? MOMENTO : !!si; };

/** Lo que hay que hacer al acabar cada `alMomento` (los osciladores avisan a sus worklets, core/engine.js). */
const alAcabar = new Set();
export const alAcabarElMomento = (fn) => { alAcabar.add(fn); };

/**
 * Hace un cambio que no es de una mano, para que llegue ya. `cambiar` ha de ser síncrono: así ningún gesto puede caer en
 * medio y llevarse la marca.
 * @template T
 * @param {() => T} cambiar
 * @returns {T}
 */
export function alMomento(cambiar) {
  if (marca) return cambiar();
  marca = MOMENTO;
  try {
    return cambiar();
  } finally {
    marca = false;
    for (const fn of alAcabar) fn();
  }
}

/** Deja el parámetro en su valor ya, quitando lo que tuviera pedido. */
export function ponerDeGolpe(param, valor, ctx) {
  param.cancelScheduledValues(ctx.currentTime);
  param.setValueAtTime(valor, ctx.currentTime);
}
