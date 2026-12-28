// ═══════════════════════════════════════════════════════════════════════════
// RANDOM CONTROL VOLTAGE GENERATOR — Synthi 100 de Cuenca (Datanomics, 1982)
// ═══════════════════════════════════════════════════════════════════════════
//
// Planos D100-21 C1 (esquema), L1 (placa) y W1 (mandos), y D100-15 C1 (Key).
// El circuito, resuelto aparte: design/aleatorio/circuito.mjs
// La comprobación entera: module_research/random_voltage/comprobacion_2026-12.md
//
// ═══════════════════════════════════════════════════════════════════════════

import { SUAVIZADO_MANDO_S } from '../suavizado.js';

const deCincoACinco = { min: -5, max: 5, initial: 0, curve: 'linear', scaleMin: -5, scaleMax: 5 };
const deCeroADiez = { min: 0, max: 10, initial: 0, curve: 'linear' };

export default {
  schemaVersion: 2,

  id: 'panel3-random-cv',
  title: 'Random Control Voltage',

  // Filas del panel 6
  matrixRow: {
    key: 89,
    voltage1: 90,
    voltage2: 91
  },

  // Lo que recibe worklets/randomCV.worklet.js. Voltios y segundos.
  circuito: {
    reloj: {
      /** Toda la corriente de R22 en C4: 0,518 mA / (1 µ × 6,9 V de la unijuntura) */
      maximo: 75.1,
      /** Con menos corriente, unos 1,4 µA, la unijuntura no llega a disparar. El Handbook da 5 s */
      minimo: 0.2,
      /** Lo que pone PR2 en la base de Q11: elegido para 2 Hz con Mean a la mitad */
      centro: -0.0910,
      /** De un voltio del cursor de Mean a la base: R20 39K contra R19 390 y las demás */
      porMean: 0.00944,
      /** De Variance a tope a la base: ±2,2 V de la rampa por R17 10K */
      porVariance: 0.081,
      vt: 0.0253
    },
    /** V1 y V2 */
    tensiones: {
      /** PR4 y PR5 las centran; el tope es el del Handbook */
      maxima: 2.5,
      vcc: 12,
      /** (R45 1K5 + R44 4K7) × 5 µ */
      tauSube: 31e-3,
      /** R44 4K7 × 5 µ */
      tauBaja: 23.5e-3
    },
    key: {
      /** Lo que tarda C14 en dejar cerrarse a Q14, y hacia dónde va mientras el colector de Q15 */
      dura: 0.36e-3,
      tau: 0.28e-3,
      /** 12 V menos la base-emisor de Q17 y D10 */
      alto: 10.7,
      /** R25 2K7 × la corriente con que empieza a cargarse C14 */
      falta: 4.98,
      /** En reposo: −12 V por 27K; mando de 10K más esos 27K; y los 4K7 de la pata −, según el giro */
      reposo: { corriente: -12 / 27e3, fija: 1 / 27e3 + 1 / 10e3, r: 4700 },
      tope: 10.5
    }
  },

  /** V1 y V2, 10K LOG */
  levelLogBase: 100,

  /** Suavizado de los mandos (s) */
  ramps: {
    mean: SUAVIZADO_MANDO_S,
    variance: SUAVIZADO_MANDO_S,
    voltage1: SUAVIZADO_MANDO_S,
    voltage2: SUAVIZADO_MANDO_S,
    key: SUAVIZADO_MANDO_S
  },

  knobs: {
    mean: { ...deCincoACinco },        // 10K LIN entre −12 y +12 V
    variance: { ...deCincoACinco },    // 10K LIN: −5 es nada; +5, todo
    voltage1: { ...deCeroADiez },
    voltage2: { ...deCeroADiez },
    key: { ...deCincoACinco }          // 10K LIN: amplitud y polaridad
  }
};
