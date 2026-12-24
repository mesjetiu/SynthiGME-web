/**
 * El tope de un operacional del Synthi 100, alimentado a ±12 V, con nodos nativos: hasta ahí, exacto y en
 * continua; de ahí no pasa.
 */

/**
 * Un LEVEL a tope y su amplificador, de lo que vale 1 a la entrada al tope de la salida.
 * @param {{entra: number, ganancia: number, tope: number}} placa - En voltios
 */
export const gananciaDePlaca = ({ entra, ganancia, tope }) => entra * ganancia / tope;

/**
 * Lo que entra ha de venir ya dividido entre `techo`: a la entrada, ±1 es el tope.
 * @param {AudioContext} ctx
 * @param {number} techo - Lo que sale cuando topa
 * @returns {WaveShaperNode}
 */
export function crearTope(ctx, techo) {
  const tope = ctx.createWaveShaper();
  tope.curve = new Float32Array([-techo, techo]);
  return tope;
}
