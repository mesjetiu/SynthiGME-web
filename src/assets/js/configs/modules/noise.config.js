// ═══════════════════════════════════════════════════════════════════════════
// RUIDOS 1 y 2 — Synthi 100 de Cuenca (Datanomics, 1982)
// ═══════════════════════════════════════════════════════════════════════════
//
// Planos D100-01 C1 (esquema), L1 (placa) y W (mandos).
// El circuito, resuelto aparte: design/ruido/circuito.mjs
// La comprobación entera: module_research/noise/comprobacion_2026-12.md
//
// ═══════════════════════════════════════════════════════════════════════════

import { SUAVIZADO_MANDO_S } from '../suavizado.js';

const knobs = {
  // COLOUR, 10K LIN con el cursor a masa: 0 oscuro (paso bajo), 5 casi plano, 10 silbante (paso alto)
  colour: {
    min: 0,
    max: 10,
    initial: 5,
    curve: 'linear',
    pixelsForFullRange: 900
  },
  // LEVEL, 10K LOG: la curva la pone el módulo
  level: {
    min: 0,
    max: 10,
    initial: 0,
    curve: 'linear',
    pixelsForFullRange: 900
  }
};

export default {
  schemaVersion: 3,

  /** Suavizado de los mandos (s) */
  ramps: {
    colour: SUAVIZADO_MANDO_S,
    level: SUAVIZADO_MANDO_S
  },

  /** LEVEL, 10K LOG */
  levelLogBase: 100,

  // Lo que recibe worklets/noiseGenerator.worklet.js. Voltios, ohmios, faradios y segundos.
  circuito: {
    acoplos: {
      /** C3 0,33 µ × R3 100K: 4,8 Hz */
      c3: 33e-3,
      /** C4, en faradios: lo que ve depende de Colour */
      c4: 10e-6,
      /** C7 0,47 µ × R10 100K: 3,4 Hz */
      c7: 47e-3
    },
    /** R6 = R7 = R8, C5 = C6 y el mando: la misma red que en los canales de salida */
    colour: { resistencia: 2700, condensador: 47e-9, mando: 10000 },
    /** El control automático de ganancia: D1, R9, C2 y Q1 */
    agc: {
      /** R9 10K × C2 1 µ */
      carga: 10e-3,
      /** Estimado: C2 solo se vacía por las fugas del diodo de germanio */
      descarga: 1,
      /** Estimado: lo que ha de haber en C2 para que Q1 aguante. Deja 0,5 V eficaces, 3 V p-p, en el filtro */
      nivel: 0.86,
      /** Por dónde empieza, para no arrancar de golpe */
      arranque: 1.2
    },
    salida: {
      /** A3: 1 + R12 330K / R11 100K */
      ganancia: 4.3,
      /** Un 3140 a ±12 V */
      tope: 10.5
    }
  },

  noise1: {
    id: 'panel3-noise-1',
    title: 'Noise 1',
    matrixRow: 89,          // panel 5
    knobs
  },

  noise2: {
    id: 'panel3-noise-2',
    title: 'Noise 2',
    matrixRow: 90,
    knobs
  }
};
