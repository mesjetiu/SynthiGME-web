/**
 * Las tomas de la matriz en un worklet de muchas entradas: una ganancia por toma, y el cable de ella
 * al worklet solo mientras haya algún pin puesto. El navegador recorre las que cuelgan de un worklet
 * despierto aunque no lleven nada, y copia sus ceros en cada bloque: con el secuenciador y las tres
 * envolventes eran 32 (design/coste/LEEME.md). Para el worklet, no tener cable o recibir ceros es lo mismo.
 */

/** @type {WeakMap<GainNode, {worklet: AudioWorkletNode, entrada: number, pines: number}>} */
const tomas = new WeakMap();

/**
 * @param {AudioContext} ctx
 * @param {AudioWorkletNode} worklet
 * @param {number} entrada
 * @returns {GainNode} donde se enchufa el pin; suelta hasta que lo haya
 */
export function crearToma(ctx, worklet, entrada) {
  const nodo = ctx.createGain();
  nodo.gain.value = 1;
  tomas.set(nodo, { worklet, entrada, pines: 0 });
  return nodo;
}

/** Entra un pin en ese nodo. Si no es una toma, nada. */
export function ocuparToma(nodo) {
  const t = tomas.get(nodo);
  if (t && t.pines++ === 0) nodo.connect(t.worklet, 0, t.entrada);
}

/** Sale un pin. */
export function soltarToma(nodo) {
  const t = tomas.get(nodo);
  if (!t || t.pines === 0 || --t.pines > 0) return;
  try { nodo.disconnect(t.worklet, 0, t.entrada); } catch { /* el módulo ya se ha desmontado */ }
}
