/**
 * Las cuentas del generador aleatorio (D100-21 C1) que hacen falta fuera de su worklet: para los
 * rótulos de los mandos y para design/aleatorio/circuito.mjs. Sin nada del navegador.
 */

/**
 * Disparos por segundo.
 * @param {Object} reloj - randomVoltageConfig.circuito.reloj
 * @param {number} mean - Mando, de −5 a +5
 * @param {number} [desvio] - Lo que pone Variance, de −1 a +1
 */
export function hercios(reloj, mean, desvio = 0) {
  const v = reloj.centro + reloj.porMean * 2.4 * mean + reloj.porVariance * desvio;
  return Math.max(reloj.minimo, reloj.maximo / (1 + Math.exp(-v / reloj.vt)));
}

/**
 * La salida Key: lo que hay entre pulsos y hasta dónde llega el pulso, en voltios.
 * @param {Object} key - randomVoltageConfig.circuito.key
 * @param {number} dial - De −5 a +5
 */
export function tensionesDeKey(key, dial) {
  const giro = dial / 5;
  const { corriente, fija, r } = key.reposo;
  const arriba = key.alto - key.falta * Math.exp(-key.dura / key.tau);
  return { reposo: giro * corriente / (fija + (1 - giro) / (2 * r)), pulso: giro * arriba };
}
