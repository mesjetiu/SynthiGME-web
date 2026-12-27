/**
 * Las tomas de la matriz en un worklet de muchas entradas: a qué entrada va cada pin.
 *
 * No hay ningún nodo en medio: el navegador ya suma en la entrada todo lo que le llega, y una
 * ganancia a 1 por toma eran ocho que calcular en cada bloque para nada (design/coste/LEEME.md).
 * Sin pin, el worklet no tiene cable, que para él es lo mismo que recibir ceros.
 */
export class Toma {
  /**
   * @param {AudioWorkletNode} worklet
   * @param {number} entrada
   */
  constructor(worklet, entrada) {
    Object.assign(this, { worklet, entrada });
  }
}

/**
 * Lleva la salida de un nodo a un destino de la matriz.
 * @param {AudioNode} nodo
 * @param {Toma|AudioNode|AudioParam} destino
 */
export function enchufar(nodo, destino) {
  if (destino instanceof Toma) nodo.connect(destino.worklet, 0, destino.entrada);
  else nodo.connect(destino);
}
