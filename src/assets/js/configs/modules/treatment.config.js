// ═══════════════════════════════════════════════════════════════════════════
// EXTERNAL TREATMENT SENDS & RETURNS CONFIG — Synthi 100 Cuenca / Datanomics 1982
// ═══════════════════════════════════════════════════════════════════════════
//
// Cuatro envíos y cuatro retornos para equipo externo (placas de eco, cinta,
// procesadores del estudio). Manual técnico, sección 6 («Treatment Sends») y
// sección 8 («Input Amplifiers … As Treatment Returns (1 - 4)»); planos
// D100-10 C1 y W1 (envíos) y D100-12 C1 y W1/2 (retornos).
// Análisis completo: module_research/treatment_sends/NOTAS.md.
//
// Lo que sale del plano:
//   - Envío: el SEND NODE de la matriz entra en un sumador inversor (3140,
//     100K de realimentación: ganancia 1 por cada pin de 100K) → LEVEL
//     10K LOG → 5534 no inversor ×(1 + 12K/4K7) = ×3,55 → salida balanceada
//     (un segundo 5534 invierte la otra pata): ×7,1 entre patas. Acoplado en
//     continua: «control signals may also be sent». La pata 2 (RED) sale en
//     fase con el nodo.
//   - Retorno: la misma placa que los Input Amplifiers. Entrada diferencial
//     de ganancia 1 (3140 con cuatro 10K; la pata 2 entra por la no
//     inversora) → LEVEL 10K LOG → 3140 ×3,55 → matriz. También en continua.
//   - Los polos de los operacionales (33p, 100p) caen por encima de 100 kHz.
//
// Con el LEVEL a tope, los 4 V que da un oscilador pasan de lo que puede el
// operacional: a la salida del envío, como en el aparato, se recorta.
//
// Matrices (serigrafía del panel 5, «EXTERNAL TREATMENT SEND DEVICES» y
// «EXTERNAL TREATMENT RETURNS»):
//   Envíos: columnas 44-47
//   Retornos: filas 83-86

import inputAmplifier from './inputAmplifier.config.js';
import { SUAVIZADO_MANDO_S } from '../suavizado.js';

export default {
  schemaVersion: 2,
  id: 'treatment',
  title: 'External Treatment Devices',
  count: 4,

  matrix: {
    panel5: {
      sendInput: { colSynth: [44, 45, 46, 47] },
      returnOutput: { rowSynth: [83, 84, 85, 86] }
    }
  },

  // Kinds para blueprints y routing
  sendInputKind: 'treatmentSendInput',
  returnSourceKind: 'treatmentReturn',

  audio: {
    levelLogBase: 100,         // LEVEL: 10K LOG, como los demás mandos de nivel
    levelSmoothingTime: SUAVIZADO_MANDO_S   // s, para que el mando no haga clics
  },

  // Voltios de la tarjeta y de la matriz
  placas: {
    envio: {
      entra: 4,                  // el 1,0 de la matriz
      ganancia: 1 + 12 / 4.7,    // 5534, por pata
      tope: 10.5,                // operacional a ±12 V
      sale: 1                    // su tope es el 1,0 de la tarjeta
    },
    retorno: inputAmplifier.placa
  },

  knobs: {
    sendLevel: {
      min: 0,
      max: 10,
      initial: 0,
      curve: 'log',
      pixelsForFullRange: 900
    },
    returnLevel: {
      min: 0,
      max: 10,
      initial: 0,
      curve: 'log',
      pixelsForFullRange: 900
    }
  }
};
