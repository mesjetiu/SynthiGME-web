// ═══════════════════════════════════════════════════════════════════════════
// ENVELOPE FOLLOWER CONFIG — Synthi 100 Cuenca / Datanomics 1982
// ═══════════════════════════════════════════════════════════════════════════
//
// Dos seguidores de envolvente en una placa (PC-14). Manual técnico,
// sección 20; planos D100-14 C1 (esquema) y D100-14 W (cableado).
// Análisis completo: module_research/envelope_followers/NOTAS.md.
//
// Lo que sale del plano:
//   - A1: rectificador de onda completa con diodos 1N4148 en la
//     realimentación: la salida es LOGARÍTMICA, ~0,9 V por cada 6 dB.
//   - A2: diferencial ×28 (R11 220K / 7K8) con dos polos reales, ~33 Hz
//     (R11·C4) y ~41 Hz (R6‖R8 con C3): responde en ~10 ms.
//   - Muy sensible: de ~1 mV (≈1,6 V) a ~1 V (≈10 V); por encima, A2 llega
//     a su tope. Una señal a plena escala (8 Vpp) con pin de 100K lo satura.
//   - Mando LEVEL 10K LIN (CW = salida de A2, CCW = 0 V) y A3 (2·cursor − A2):
//     de −A2 (0) a +A2 (10), cero en el centro: «voltage and polarity».
//
// Matrices (serigrafía):
//   Panel 5 (audio): entradas, columnas 48 y 49 (ENVELOPE FOLLOWER 1 y 2)
//   Panel 6 (control): salidas, filas 92 y 93 (ENVELOPE FOLLOWERS 1 y 2)

import { SUAVIZADO_MANDO_S } from '../suavizado.js';

export default {
  schemaVersion: 1,
  id: 'envelope-follower',
  title: 'Envelope Follower',
  count: 2,

  matrix: {
    panel5: {
      input: { colSynth: [48, 49] }
    },
    panel6: {
      output: { rowSynth: [92, 93] }
    }
  },

  // Kinds para blueprints y routing
  sourceKind: 'envelopeFollower',
  inputKind: 'envelopeFollowerInput',

  // Parámetros del DSP (los que no estén aquí toman el valor por defecto del
  // worklet, que es el del plano).
  audio: {
    inputOhm: 110000,          // pin estándar 100K + R1 10K
    diodeIs: 2.52e-9,          // 1N4148 (estimado: modelo SPICE habitual)
    diodeN: 1.752,
    knobSmoothingMs: SUAVIZADO_MANDO_S * 1000,   // el del mando, en su worklet
    offsetV: 0                 // PR1: 0 V en A2 sin señal
  },

  knobs: {
    // «Range» en la serigrafía del panel 4: el LEVEL del plano
    level: {
      min: 0,
      max: 10,
      initial: 5,              // centro = salida nula
      curve: 'linear',
      pixelsForFullRange: 900
    }
  }
};
