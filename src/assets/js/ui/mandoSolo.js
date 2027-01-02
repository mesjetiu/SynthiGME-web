/**
 * El mando que se mueve solo (una demo, MIDI, otro aparato de la sala), de cerca: mientras dura, en su capa.
 *
 * Girarlo, o que destelle, volvía a pintar su trozo del panel, que es un cuarto de panel con todo su dibujo: con una pieza
 * sonando la tarjeta de una tableta no daba abasto, y toda la imagen iba a 12 fotogramas por segundo (design/coste/LEEME.md,
 * «De cerca y con una pieza sonando»). Con la mano ya iba así (utils/capaDeMando.js).
 *
 * @module ui/mandoSolo
 */

import { hibridaActiva, hibridaEnMovimiento } from './vistaHibrida.js';
import { aSuCapa, deSuCapa, EN_SU_CAPA } from '../utils/capaDeMando.js';

/** Lo que espera quieto antes de volver a la del panel (ms): entrar y salir repinta su sitio, y no ha de hacerlo entre dos notas. */
export const QUIETO_MS = 3000;
/** Los que puede haber a la vez: con más es un patch que se abre, y no merece la pena. */
export const TOPE = 16;

const VISTA = { activa: hibridaActiva, enMovimiento: hibridaEnMovimiento };

/** @type {Map<Element, ReturnType<typeof setTimeout>>} */
const solos = new Map();

/** De lejos, o mientras se mueve la vista, el panel es una foto: no hay nada que repintar. */
function seVeVivo(el, vista) {
  if (!vista.activa() || vista.enMovimiento() || el.ownerDocument.body.classList.contains('render-performance')) return false;
  const panel = el.closest('.panel');
  return !!panel && !/\b(en-lienzo|en-pausa)\b/.test(panel.className);
}

function dejar(el) {
  solos.delete(el);
  // Encendido lo lleva la mano, y es ella quien lo devuelve al apagarlo
  if (!el.classList.contains('is-tooltip-active')) deSuCapa(el);
}

/**
 * @param {Element} el el mando que acaba de cambiar sin que nadie lo agarre
 * @param {{activa: () => boolean, enMovimiento: () => boolean}} [vista] para los tests
 */
export function seMueveSolo(el, vista = VISTA) {
  if (solos.has(el)) clearTimeout(solos.get(el));
  else if (solos.size >= TOPE || el.classList.contains(EN_SU_CAPA) || !seVeVivo(el, vista)) return;
  aSuCapa(el);
  solos.set(el, setTimeout(dejar, QUIETO_MS, el));
}
