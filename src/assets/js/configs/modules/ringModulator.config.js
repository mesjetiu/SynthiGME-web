// Los tres moduladores de anillo del Synthi 100 de Cuenca (Datanomics, 1982).
//
// Placa PC-05: D100-05 C1 (esquema), L (placa) y W (cableado); PDF 34, 61 y 85 del manual técnico.
// Handbook, PDF 42 a 50. Lo comprobado: module_research/ring_modulators/comprobacion_2026-12.md
// Las cuentas, desde las piezas: node design/anillo/circuito.mjs
//
// Panel 5 (audio): A en las columnas 3, 5 y 7; B en las 4, 6 y 8; salidas en las filas 121 a 123.
// En el panel 6 (control) no hay nada: «there is no relevant parameter to control in the modulators».

import { SUAVIZADO_MANDO_S } from '../suavizado.js';

export default {
  schemaVersion: 2,
  id: 'ringModulator',
  title: 'Ring Modulator',

  count: 3,
  ids: ['ringModulator1', 'ringModulator2', 'ringModulator3'],

  matrix: {
    panel5: {
      inputsA: [3, 5, 7],
      inputsB: [4, 6, 8],
      outputs: [121, 122, 123]
    }
  },

  sourceKind: 'ringModulator',
  inputAKind: 'ringModInputA',
  inputBKind: 'ringModInputB',

  circuito: {
    entrada: {
      tope: 10,                       // V: un LF355 a ±12 V (IC1, IC2)
      tau: 23.5e-6 * 2320,            // s: C2 y C3, 47 µF en serie, contra R2 + R3. 2,9 Hz
      divisor: 2200 / 2320            // R3 (2K2) y R2 (120R)
    },
    multiplicador: {
      escala: 10,                     // 4214AP: A · B / 10
      // Lo que se cuela con una sola entrada: 5 mV de 8 V a la salida del módulo (Handbook, PDF 42),
      // contados antes del ×4,3
      fuga: 5e-3 / 8 / 4.3 / (2200 / 2320)
    },
    salida: {
      ganancia: 4.3,                  // 1 + R11 / R12 (330K / 100K), detrás del mando
      tau: 0.47e-6 * 82e3,            // s: C7 contra R10. 4,1 Hz
      tope: 10.5                      // V: un 3140 a ±12 V (IC4)
    }
  },

  levelLogBase: 100,                  // Level, 10K LOG (W)

  ramps: {
    level: SUAVIZADO_MANDO_S
  },

  knobs: {
    level: {
      min: 0,
      max: 10,
      initial: 0,
      curve: 'linear',
      pixelsForFullRange: 900
    }
  }
};
