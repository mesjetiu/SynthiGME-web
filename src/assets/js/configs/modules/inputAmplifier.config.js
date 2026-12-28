// ═══════════════════════════════════════════════════════════════════════════
// INPUT AMPLIFIER CONFIG
// ═══════════════════════════════════════════════════════════════════════════
//
// Los ocho amplificadores de entrada del Synthi 100 (D100-12 C1 y W1/1): entrada diferencial ×1, LEVEL de
// 10K LOG y ×3,55 detrás. La misma placa que los retornos externos (treatment.config.js).
// module_research/treatment_sends/NOTAS.md
//
// ═══════════════════════════════════════════════════════════════════════════

import { SUAVIZADO_MANDO_S } from '../suavizado.js';

export default {
  schemaVersion: 2,
  
  // Número de canales de entrada
  count: 8,
  
  // ─────────────────────────────────────────────────────────────────────────
  // CONFIGURACIÓN DE KNOBS
  // ─────────────────────────────────────────────────────────────────────────
  
  knobs: {
    level: {
      min: 0,
      max: 10,
      initial: 0,           // Empiezan en silencio
      curve: 'log',         // 10K LOG
      pixelsForFullRange: 900  // Alta resolución (6× para mayor precisión)
    }
  },
  
  // ─────────────────────────────────────────────────────────────────────────
  // PARÁMETROS DE AUDIO
  // ─────────────────────────────────────────────────────────────────────────
  
  audio: {
    levelLogBase: 100,         // Curva del 10K LOG: a 5, −21 dB
    levelSmoothingTime: SUAVIZADO_MANDO_S   // s, para que el mando no haga clics
  },

  // De la tarjeta de sonido a la matriz, en voltios
  placa: {
    /** El 1,0 de la tarjeta es lo más que el manual pide a la entrada: +16 dBu, 6,9 V de pico */
    entra: 6.9,
    /** 1 + R 12K / 4K7 */
    ganancia: 1 + 12 / 4.7,
    /** Hasta donde llega un operacional a ±12 V */
    tope: 10.5,
    /** El tope, en unidades de la matriz (4 V) */
    sale: 10.5 / 4
  }
};
