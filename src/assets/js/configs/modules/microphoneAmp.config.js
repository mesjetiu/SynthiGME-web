// MIC AMP: los dos amplificadores de micrófono (D100-11 C1). Las cuentas, en modules/microphoneAmp.js

export default {
  schemaVersion: 1,
  count: 2,
  /** +20 dB sobre lo que da la tarjeta, que ya trae el micrófono amplificado: a ojo */
  ganancia: 10,
  /** 22 µF con 1K82 en cada pata: la continua no pasa (Hz) */
  graves: 4,
  /** Hasta donde llega un operacional a ±12 V, en voltios */
  tope: 10.5
};
