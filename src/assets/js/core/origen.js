/**
 * De dónde viene lo que se está moviendo: la mano de quien está aquí, o un
 * mensaje de MIDI, de OSC o de otro aparato de la sala.
 *
 * Quien aplica un mensaje lo envuelve en `desde`. A quien le interese (la
 * grabadora de sesiones) se le avisa justo antes, cuando todavía no ha cambiado
 * nada: lo movido hasta ahí no era del mensaje.
 *
 * @module core/origen
 */

/** @typedef {'mano'|'midi'|'osc'|'sala'|'sesion'|'tutorial'} Origen */

export const MANO = 'mano';
/** Lo que hace un tutorial cuando se le pide («Hazlo por mí»). No va en los ficheros: una sesión lo guarda como de la mano. */
export const TUTORIAL = 'tutorial';
/** Los que puede llevar una sesión guardada, con estos nombres: ni se cambian ni se añaden, que las versiones de antes no la abrirían. */
export const ORIGENES = new Set([MANO, 'midi', 'osc', 'sala', 'sesion']);

let ahora = MANO;
const oyentes = new Set();

/** @returns {Origen} */
export const origenActual = () => ahora;

/** Hace algo que viene de ese sitio. @template T @param {Origen} origen @param {() => T} fn @returns {T} */
export function desde(origen, fn) {
  const antes = ahora;
  for (const oir of oyentes) oir(origen);
  ahora = origen;
  try {
    return fn();
  } finally {
    ahora = antes;
  }
}

/** Avisa antes de cada cosa que llega. @param {(origen: Origen) => void} fn @returns {() => void} para dejar de oír */
export function alLlegar(fn) {
  oyentes.add(fn);
  return () => oyentes.delete(fn);
}
