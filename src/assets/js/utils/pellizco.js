/** La cuenta del pellizco de la vista general (navigation/viewportNavigation.js), sin DOM. */

/** Con los dedos más juntos que esto (px), el pellizco se amortigua para que no dé saltos. */
export const PELLIZCO_MIN_DIST = 60;

/**
 * Cuánto amplía un paso del pellizco: la proporción entre las dos distancias, para que lo
 * que hay bajo los dedos los siga. Muy juntos se amortigua, pero siempre amplía: antes,
 * por debajo de 180 px no hacía nada, y en un móvil apaisado eso es medio pellizco.
 */
export function factorDePellizco(antes, ahora, minimo = PELLIZCO_MIN_DIST) {
  return antes >= minimo && ahora >= minimo ? ahora / antes : 1 + (ahora - antes) / Math.max(minimo, (antes + ahora) / 2);
}
