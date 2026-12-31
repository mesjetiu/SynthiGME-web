/**
 * Los rótulos de los mandos que hacen falta en un tutorial, aunque estén quitados en Ajustes. Una regla para todos: donde se
 * toca algo, la posición («súbelo hasta 7,5»); y si sus pasos hablan de voltios o de hercios, también esas cifras.
 *
 * @module tutoriales/rotulos
 */

import { STORAGE_KEYS as K } from '../utils/constants.js';

const VOLTAJES = /voltio|ohmio/i;
const AUDIO = /hercio|decibelio|ganancia/i;

/** @returns {string[]} las claves de Ajustes; ninguna si solo se mira */
export function rotulosQuePide({ pasos }, textos) {
  if (pasos.every(p => p.meta.mira)) return [];
  const dicho = JSON.stringify(textos.pasos);
  return [
    K.TOOLTIP_SHOW_POSITION,
    ...(VOLTAJES.test(dicho) ? [K.TOOLTIP_SHOW_VOLTAGE] : []),
    ...(AUDIO.test(dicho) ? [K.TOOLTIP_SHOW_AUDIO_VALUES] : [])
  ];
}
