// MIC AMP: los dos amplificadores de micrófono (D100-11 A1). El plano no lleva valores; ver modules/microphoneAmp.js

export default {
  schemaVersion: 1,
  count: 2,
  /** +20 dB, a ojo */
  ganancia: 10,
  /** Hasta donde llega un operacional a ±12 V, en voltios */
  tope: 10.5
};
