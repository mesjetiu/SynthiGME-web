// ═══════════════════════════════════════════════════════════════════════════
// SLEW LIMITER CONFIG — Synthi 100 Cuenca / Datanomics 1982
// ═══════════════════════════════════════════════════════════════════════════
//
// Tres limitadores de pendiente en una placa (PC-06). Manual técnico,
// sección 16; planos D100-06 C1 (esquema, diseño de Tim Orr) y D100-06 W
// (cableado). Análisis completo: module_research/slew_limiters/NOTAS.md.
//
// Lo que sale del plano:
//   - Ganancia 1 entre VOLTAGE I/P y VOLTAGE O/P (no invierte): IC1 suma con
//     Rf 100K y el lazo IC2–IC3–IC4 la vuelve a invertir.
//   - IC2 en lazo abierto: la salida sube o baja en RAMPA RECTA a Iabc/C2
//     (C2 0,1 µF) hasta alcanzar la entrada. No es un paso bajo.
//   - Iabc = (V_IC5 + 11,4 V) / R7 1M2. Mando 10K LIN entre 0 V (CCW) y
//     +12 V (CW): a 0, ~92 V/s (lo más rápido); la pendiente baja lineal
//     con el mando y pasado ~9,5 la salida se congela (track & hold).
//   - CV (nodo SLEW CONTROL, Rf 100K): positivo frena, negativo acelera
//     hasta saturar IC5 (~×1,9).
//
// Matrices (serigrafía del panel 6, rótulos SLEW LIMITERS):
//   Voltage Input 1-3: columnas 54-56
//   Slew Control 1-3:  columnas 57-59
//   Salidas 1-3:       filas 94-96

import { SUAVIZADO_MANDO_S } from '../suavizado.js';

export default {
  schemaVersion: 1,
  id: 'slew-limiter',
  title: 'Slew Limiter',
  count: 3,

  matrix: {
    panel6: {
      voltageInput: { colSynth: [54, 55, 56] },
      slewControl: { colSynth: [57, 58, 59] },
      output: { rowSynth: [94, 95, 96] }
    }
  },

  // Kinds para blueprints y routing
  sourceKind: 'slewLimiter',
  inputKind: 'slewLimiterInput',
  controlKind: 'slewLimiterControl',

  // Parámetros del DSP (los que no estén aquí toman el valor por defecto del
  // worklet, que es el del plano).
  audio: {
    potV: 12,
    abcOhm: 1.2e6,
    abcOffsetV: 11.4,
    integratorF: 1e-7,
    inputPoleHz: 4823,
    controlPoleHz: 4823,
    knobSmoothingMs: SUAVIZADO_MANDO_S * 1000   // el del mando, en su worklet
  },

  knobs: {
    rate: {
      min: 0,
      max: 10,
      initial: 0,
      curve: 'linear',
      pixelsForFullRange: 900
    }
  }
};
