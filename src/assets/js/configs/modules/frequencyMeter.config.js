// ═══════════════════════════════════════════════════════════════════════════
// FREQUENCY METER CONFIG — Synthi 100 Cuenca / Datanomics 1982
// ═══════════════════════════════════════════════════════════════════════════
//
// «FREQUENCY - COUNTER - TIMER» del panel 2. Manual técnico, sección 17: «this
// meter uses a commercial unit with minor changes», con la entrada por un
// tercio de una placa de convertidores lineal/TTL (planos D100-18 C1 y
// D100-23 W1). Análisis completo: module_research/frequency_meter/NOTAS.md.
//
// El aparato de la foto no es el Dawe de seis cifras del folleto de 1971: sus
// seis FUNCTION, sus cuatro RANGE y sus ocho cifras son las del contador
// Intersil ICM7216 (hoja de datos FN3166), y de ahí sale cómo se comporta.
//
// Entrada (serigrafía del panel 5, «FREQUENCY METER»): columna 56.

export default {
  schemaVersion: 1,
  id: 'frequency-meter',
  title: 'Frequency Meter',

  matrix: {
    panel5: {
      input: { colSynth: 56 }
    }
  },

  // Kind para blueprints y routing
  inputKind: 'frequencyMeterInput',

  audio: {
    // Convertidor lineal/TTL (D100-18 C1)
    feedbackOhm: 100000,     // R2 de IC1 (3140); con un pin de 100K, ganancia 1
    feedbackF: 330e-12,      // C1: paso bajo de un polo a ~4,8 kHz
    referenceV: 0.6,         // D1 1N4148: «trigger reference voltage being 0.6V»
    r3Ohm: 10000,            // IC2 (3130): realimentación positiva R4/R3
    r4Ohm: 100000,
    ttlV: 5,                 // alimentación de IC2
    // Contador (ICM7216 con cristal de 10 MHz)
    clockHz: 10000000,
    pauseSeconds: 0.2,       // «0.2s between measurements in all ranges»
    maxCount: 100000000,     // ocho décadas
    // UNIT COUNTER enseña la cuenta sin parar; en la web, a 20 por segundo
    liveRefreshSeconds: 0.05
  },

  // Posiciones de FUNCTION, en el orden de la serigrafía. decimalPoint: cifra
  // que lleva el punto en cada RANGE (1 = la de la derecha), tabla 3 de la
  // hoja de datos. FREQUENCY y OSC FREQUENCY leen en kHz; PERIOD y TIME
  // INTERVAL, en µs.
  functions: [
    { id: 'frequency', decimalPoint: [2, 3, 4, 5] },
    { id: 'period', decimalPoint: [2, 3, 4, 5] },
    { id: 'ratio', decimalPoint: [1, 2, 3, 4] },
    { id: 'interval', decimalPoint: [2, 3, 4, 5] },
    { id: 'units', decimalPoint: [1, 1, 1, 1] },
    { id: 'oscillator', decimalPoint: [2, 3, 4, 5] }
  ],

  // RANGE: tiempo de puerta (FREQUENCY, OSC FREQUENCY) o ciclos que se miden
  // (PERIOD, FREQUENCY RATIO, TIME INTERVAL). En la serigrafía, «1HZ ·01S»…
  ranges: [
    { gateSeconds: 0.01, cycles: 1 },
    { gateSeconds: 0.1, cycles: 10 },
    { gateSeconds: 1, cycles: 100 },
    { gateSeconds: 10, cycles: 1000 }
  ],

  // Como estaban en la foto de la máquina: FREQUENCY y 10HZ ·1S
  knobs: {
    function: { min: 0, max: 5, initial: 0 },
    range: { min: 0, max: 3, initial: 1 }
  },

  display: {
    digits: 8,
    // Con todo el mueble a la vista el panel 2 es una instantánea que se
    // rehace (100-200 ms) con cada cambio: ahí la cifra va más despacio
    overviewRefreshMs: 2000
  }
};
