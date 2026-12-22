/**
 * Lo que llega por OSC para un mando, antes de aplicarlo.
 *
 * @module osc/oscEntrada
 */

import { oscBridge } from './oscBridge.js';

/**
 * El número que trae un mensaje.
 * @param {*} value - Lo que da oscBridge: el argumento, o el array de varios (o de ninguno)
 * @returns {number} NaN si no trae ninguno
 */
export function numeroDe(value) {
  const primero = Array.isArray(value) ? value[0] : value;
  if (typeof primero === 'string') return primero.trim() === '' ? NaN : Number(primero);
  if (typeof primero === 'number' || typeof primero === 'boolean') return Number(primero);
  return NaN;
}

/**
 * Escucha la dirección de un mando. Lo que no es un número se descarta y lo que
 * se sale del recorrido se queda en el tope, como el mando.
 *
 * El valor recibido se apunta como último conocido por los demás: así no se
 * devuelve como eco, y volver luego al valor que se envió antes sí se envía.
 *
 * @param {{ _lastSentValues: Map<string, *> }} sync
 * @param {string} address
 * @param {(value: number) => void} aplicar
 * @param {{ min?: number, max?: number }} [recorrido]
 * @returns {Function} Cancela la suscripción
 */
export function escucharMando(sync, address, aplicar, { min = 0, max = 10 } = {}) {
  return oscBridge.on(address, (value) => {
    const numero = numeroDe(value);
    if (!Number.isFinite(numero)) return;
    const acotado = Math.min(max, Math.max(min, numero));
    sync._lastSentValues.set(address, acotado);
    aplicar(acotado);
  });
}
