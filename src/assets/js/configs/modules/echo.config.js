// ═══════════════════════════════════════════════════════════════════════════
// ECHO A.D.L. CONFIG — Synthi 100 Cuenca / Datanomics 1982
// ═══════════════════════════════════════════════════════════════════════════
//
// Eco por línea de retardo analógica (BBD SAD 4096, 4096 celdas) con reloj
// controlado por voltaje. Manual técnico, sección 14; plano D100-09 C1.
// Análisis completo: module_research/echo/NOTAS.md.
//
// Lo que sale del plano:
//   - Reloj: VCO 4046 (C26 1n, R39 12K, R36 270K) de ~3,6 kHz a ~74 kHz
//     → retardo = 4096 / (2·f) entre ~28 ms y ~571 ms («about ½ second»)
//   - Mando Delay: 10K LIN, lineal en la frecuencia del reloj (no en el
//     retardo). Hacia «+» (CW) el reloj baja y el eco se alarga.
//   - Filtros de 3 polos a la entrada (IC3) y a la salida (IC4): par de
//     polos a 4,9 kHz con Q 1,63 y un polo real a 3,3 kHz; −3 dB a 5,5 kHz
//     con +0,55 dB de pico a 3,9 kHz («deliberate peak», «5 K c/s»)
//   - Feedback: RV4 10K LOG → R4 82K a la suma de IC2: hasta ×1,22. Cerca
//     del tope el lazo pasa de 1 y el eco autooscila (Handbook, p. 50)
//   - Mix: RV5 10K LOG → IC5 → corriente de control del OTA 3080 (IC6),
//     que solo dosifica el eco. La directa pasa siempre (R24).
//   - Salida: IC7 suma directa y eco con 330K ‖ 100p (polo a 4,8 kHz), y
//     detrás del mando Level, IC11 (×11). A tope, la directa sale ×9,8.
//
// Matrices (serigrafía de los paneles 5 y 6):
//   Panel 5 (audio)
//     Input:  columna 2   (ECHO A D L)
//     Output: fila 125    (ECHO / A. D. L.)
//   Panel 6 (control)
//     Mix CV:   columna 2 (ECHO A D L · MIX)
//     Delay CV: columna 3 (ECHO A D L · DELAY)

import { SUAVIZADO_MANDO_S } from '../suavizado.js';

export default {
  schemaVersion: 1,
  id: 'panel1-echo',
  title: 'Echo A.D.L.',

  matrix: {
    panel5: {
      input: { colSynth: 2 },
      output: { rowSynth: 125 }
    },
    panel6: {
      mixCV: { colSynth: 2 },
      delayCV: { colSynth: 3 }
    }
  },

  // Kinds para blueprints y routing
  sourceKind: 'echo',
  inputKind: 'echoInput',
  mixCVKind: 'echoMixCV',
  delayCVKind: 'echoDelayCV',

  // Parámetros del DSP (los que no estén aquí toman el valor por defecto del
  // worklet, que es el del plano). Se dejan aquí los que más pesan.
  audio: {
    bbdStages: 4096,
    vcoMinHz: 3589,
    vcoSpanHz: 80749,
    inputGain: 0.27,         // R1 27K / 100K estándar de la matriz
    feedbackMaxGain: 100 / 82,
    filterPairHz: 4900,
    filterPairQ: 1.633,
    filterRealPoleHz: 3334,
    ic7PoleHz: 4823,
    bbdClipV: 2.5,           // estimado: el plano ajusta el recorte, no da su nivel
    bbdNoiseV: 2e-4,
    outputMixGain: 3.3,      // IC7: R26 330K contra R24 y R23, 100K
    outputGain: 11,          // IC11: R33 33K en el plano; con los 100K de la placa anterior, 4,3
    opampClipV: 10.5,        // IC7 e IC11, a ±12 V
    knobSmoothingMs: SUAVIZADO_MANDO_S * 1000,   // retardo, mezcla y realimentación, en su worklet
    levelLogBase: 100        // Level: potenciómetro LOG, como los demás
  },

  ramps: {
    level: SUAVIZADO_MANDO_S
  },

  knobs: {
    delay: {
      min: 0,
      max: 10,
      initial: 5,
      curve: 'linear',
      pixelsForFullRange: 900
    },
    mix: {
      min: 0,
      max: 10,
      initial: 0,
      curve: 'linear',
      pixelsForFullRange: 900
    },
    feedback: {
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
