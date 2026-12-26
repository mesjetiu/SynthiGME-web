/**
 * De dos dedos a uno: el que queda sigue moviendo lo que se movía. Pero al soltar un pellizco los dedos no se
 * levantan a la vez, así que no mueve nada hasta pasado un momento y haberse movido más que un toque; y entonces
 * desde donde está, sin salto. La cuenta, sin DOM: la misma que hace la vista general (`relevo`, en
 * navigation/viewportNavigation.js) para las ventanas de los paneles (ui/pipManager.js).
 */
import { TOQUE_PX } from './mandosAlTacto.js';

/** Lo que tarda como mucho en levantarse el segundo dedo de un pellizco (ms). */
export const RELEVO_MS = 50;

/**
 * ¿Mueve ya el dedo que queda?
 * @param {{x: number, y: number, t: number}} relevo - dónde estaba, y cuándo, al quedarse solo
 */
export const mueveElQueQueda = (relevo, x, y, t) =>
  t - relevo.t >= RELEVO_MS && Math.hypot(x - relevo.x, y - relevo.y) > TOQUE_PX;

/** Lo que se estira con el dedo por dentro de la ventana, junto al borde (px). */
export const FRANJA_PX = 18;

/**
 * Por qué borde se estira una ventana cogida ahí, o null si no es junto a ninguno.
 * @param {{left: number, top: number, right: number, bottom: number}} caja
 * @returns {'corner'|'right'|'bottom'|'left'|'top'|null}
 */
export function bordeEn(caja, x, y, franja = FRANJA_PX) {
  const der = x > caja.right - franja, abajo = y > caja.bottom - franja;
  if (der && abajo) return 'corner';
  if (der) return 'right';
  if (abajo) return 'bottom';
  if (x < caja.left + franja) return 'left';
  return y < caja.top + franja ? 'top' : null;
}
