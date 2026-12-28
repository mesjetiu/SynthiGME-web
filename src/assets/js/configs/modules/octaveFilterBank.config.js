// ═══════════════════════════════════════════════════════════════════════════
// OCTAVE FILTER BANK CONFIG — Synthi 100 Cuenca / Datanomics 1982
// ═══════════════════════════════════════════════════════════════════════════
//
// Banco de Filtros de Ocho Octavas (Eight-Octave Filter Bank).
// Placa PC-22 (D100-22C1), Rack 1.
//
// Planos de Datanomics, 1982: D100-22 C1 (circuito) y D100-22 W1 (mandos).
// Ocho filtros paso banda iguales, uno por octava, que solo cambian de
// condensador. Sin ajustes de fábrica y sin control por voltaje.
// El circuito, resuelto aparte: design/filtros/circuito.mjs
// La comprobación: module_research/octave_filter_bank/comprobacion_2026-12.md
//
// Matrices:
//   Panel 5 (audio)
//     Input:  columna 23
//     Output: fila 109
//
//   Panel 6 (control): sin conexiones

import { SUAVIZADO_MANDO_S } from '../suavizado.js';

/** Condensadores (los dos de cada filtro son iguales), de grave a agudo */
const CONDENSADORES = [11e-9, 5.6e-9, 2.7e-9, 1.5e-9, 680e-12, 330e-12, 150e-12, 82e-12];

/** 1M de la salida a la entrada; 120K en serie y otra de 120K a masa */
const R_VUELTA = 1e6;
const R_ENTRADA = 120e3;
const R_VISTA = R_ENTRADA / 2;

export default {
  schemaVersion: 2,
  id: 'panel2-octave-filter-bank',
  title: 'Octave Filter Bank',

  // Posiciones en matrices del Synthi 100
  matrix: {
    panel5: {
      input: { colSynth: 23 },
      output: { rowSynth: 109 }
    }
  },

  // Kinds para blueprints y routing
  sourceKind: 'octaveFilterBank',
  inputKind: 'octaveFilterBankInput',

  // Lo que pone en el panel (Hz)
  centerFrequencies: [63, 125, 250, 500, 1000, 2000, 4000, 8000],

  // El circuito
  circuito: {
    /** Centro de cada banda con esas piezas (Hz): un poco por debajo del rótulo (la de 500, un 13 %), menos la de 4000 */
    centros: CONDENSADORES.map((c) => 1 / (2 * Math.PI * c * Math.sqrt(R_VUELTA * R_VISTA))),
    q: Math.sqrt(R_VUELTA / R_VISTA) / 2,
    /** En el centro de la banda: 12,4 dB */
    ganancia: R_VUELTA / (2 * R_ENTRADA),
    /** Hasta dónde llegan los operacionales (5534 y LF355) a ±12 V */
    tope: 10
  },

  // Mandos de banda, 10K LOG
  levelLogBase: 100,

  // Tiempos de rampa (suavizado de parámetros)
  ramps: {
    bandLevel: SUAVIZADO_MANDO_S
  },

  // Knobs (8 bandas, rango del dial 0-10)
  knobs: {
    bandLevel: {
      min: 0,
      max: 10,
      initial: 10,
      curve: 'log',
      pixelsForFullRange: 900
    }
  }
};
