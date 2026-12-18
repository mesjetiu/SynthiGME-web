/**
 * El candado de la vista general del modo zoom (los dos botones de la barra
 * rápida cuando no hay una ventana flotante con el foco). Con los dos puestos la
 * vista está quieta: ni se desplaza ni se amplía, los mandos obedecen al primer
 * toque y se pueden mover varios a la vez.
 *
 * El estado es el de siempre, window.__synthNavLocks, que en el modo Ventanas está
 * echado por el modo. No se recuerda: al abrir la aplicación, la vista se mueve.
 */

import { isModoZoom } from '../utils/muebleState.js';

const bloqueos = () => globalThis.window?.__synthNavLocks;

/** @param {{panLocked?: boolean, zoomLocked?: boolean}} cambios */
export function bloquearVista(cambios) {
  const b = bloqueos();
  if (!b) return;
  Object.assign(b, cambios);
  document.dispatchEvent(new CustomEvent('synth:bloqueoVistaChange'));
}

/** Lo que puede hacer el usuario: en el modo Ventanas no hay nada que echar ni soltar. */
export function getBloqueoVista() {
  const b = bloqueos();
  const sePuede = isModoZoom() && !!b;
  return { sePuede, panLocked: sePuede && b.panLocked, zoomLocked: sePuede && b.zoomLocked };
}

/** ¿Quieta del todo, por el candado? */
export function vistaQuieta() {
  const b = getBloqueoVista();
  return b.panLocked && b.zoomLocked;
}
