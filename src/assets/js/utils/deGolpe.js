/**
 * Poner los valores de golpe, sin suavizar, mientras se carga un patch o se reinicia.
 *
 * El suavizado de los mandos es para la mano. Al cargar, el volumen está bajado y no hay nada que suavizar: los valores
 * llegaban deslizándose cuando el sonido ya había vuelto, y se oía un glissando. La marca la lleva
 * `conElSonidoBajado` (core/engine.js); la miran `setParamSmooth`, los osciladores y los mensajes a los worklets.
 */
let marca = false;

export const deGolpe = () => marca;
export const setDeGolpe = (si) => { marca = !!si; };

/** Deja el parámetro en su valor ya, quitando lo que tuviera pedido. */
export function ponerDeGolpe(param, valor, ctx) {
  param.cancelScheduledValues(ctx.currentTime);
  param.setValueAtTime(valor, ctx.currentTime);
}
