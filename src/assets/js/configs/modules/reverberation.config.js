// La reverberación de muelle del Synthi 100 de Cuenca (Datanomics, 1982).
//
// Placa PC-16: D100-16 C1 (esquema), L1 (placa) y W1 (cableado); PDF 46, 71 y 97 del manual técnico.
// Handbook, PDF 51 y 52. Lo comprobado: module_research/spring_reverb/comprobacion_2026-12.md
// Las cuentas, desde las piezas: node design/reverb/circuito.mjs
//
// Panel 5 (audio): entrada en la columna 1, salida en la fila 124. Panel 6 (control): Mix en la columna 1.
// El manual habla de dos unidades; en el panel de Cuenca hay una, y el eco donde iría la otra.

import { SUAVIZADO_MANDO_S } from '../suavizado.js';

export default {
  schemaVersion: 2,
  id: 'panel1-reverberation1',
  title: 'Reverberation',

  matrix: {
    panel5: {
      input: { colSynth: 1 },
      output: { rowSynth: 124 }
    },
    panel6: {
      mixCV: { colSynth: 1 }
    }
  },

  sourceKind: 'reverberation',
  inputKind: 'reverbInput',
  mixCVKind: 'reverbMixCV',

  circuito: {
    excitacion: {
      ganancia: 0.68,                 // R1 (68K) contra el pin de 100K
      tope: 9.3,                      // V: un LF355 a ±12 V (IC1), menos lo que cae en los transistores
      tau: 100e-6 * 33                // s: C3 contra R31. 48 Hz, solo para los muelles
    },

    // De los muelles, el plano solo tiene el dibujo. Los tiempos son del Handbook (PDF 51); lo demás,
    // estimado: ver «Lo que no consta» en la hoja
    muelles: {
      viajes: [0.035, 0.040],         // s, de punta a punta
      caida: 2.4,                     // s en bajar 60 dB
      agudos: 4500,                   // Hz: lo que pierden de más en cada ida y vuelta
      corte: 4500,                    // Hz: por encima, un muelle no lleva el sonido
      dispersion: { celdas: 100, coeficiente: 0.62 },
      ganancia: 0.57                  // para que los muelles solos suenen tan fuertes como la directa sola
    },

    mezcla: {
      mando: 24,                      // V de punta a punta: 10K LIN entre −12 y +12 (W1)
      suma: { alto: 10.5, bajo: 11.9, inversor: 0.27 },   // IC2 e IC4 (3140 a ±12 V); R14 / R12 = 2K7 / 10K
      emisor: 0.6,                    // V: el emisor de TR3 y TR4
      directa: { resistencia: 10e3, reposo: 11.4 / 15e3 },  // R10 y R13
      muelle: { resistencia: 4.7e3, reposo: 11.4 / 22e3 },  // R15 y R16
      corrienteMaxima: 1.18e-3        // A: lo que dejan pasar R11 y R17 (10K) hasta la patilla 5
    },

    ota: {
      divisor: 100220 / 220,          // R5 y R6, delante de IC3
      dosVt: 0.0506                   // V: 2·kT/q a 20 °C (CA3080)
    },
    suma: {
      resistencia: 39e3,              // R23 (IC7). Los muelles pasan antes por IC6 y dan lo mismo
      tau: 330e-12 * 39e3             // s: C8. 12,4 kHz
    },
    salida: {
      ganancia: 4.3,                  // 1 + R27 / R26 (330K / 100K), detrás del mando
      tau: 0.47e-6 * 82e3,            // s: C12 contra R25. 4,1 Hz
      tope: 10.5                      // V: un 3140 a ±12 V
    }
  },

  levelLogBase: 100,                  // Level, 10K LOG (W1)

  ramps: {
    level: SUAVIZADO_MANDO_S,
    mix: SUAVIZADO_MANDO_S
  },

  knobs: {
    mix: {
      min: 0,
      max: 10,
      initial: 0,
      curve: 'linear',
      pixelsForFullRange: 900
    },
    level: {
      min: 0,
      max: 10,
      initial: 0,
      curve: 'linear',
      pixelsForFullRange: 900
    }
  }
};
