// ═══════════════════════════════════════════════════════════════════════════
// LOS OCHO FILTROS
// ═══════════════════════════════════════════════════════════════════════════
//
// Planos de Datanomics, 1982: D100-03 C1 (paso bajo), D100-04 C1 (paso alto) y
// D100-03/04 W (mandos). El chip es un CEM 3320, y la placa, la misma para los dos.
// El circuito, resuelto aparte: design/filtros/circuito.mjs
// La comprobación entera: module_research/filters/comprobacion_2026-12.md
//
// Matrices:
//   Panel 5 (audio)     entradas LP 15-18, HP 19-22; salidas LP 110-113, HP 114-117
//   Panel 6 (control)   frecuencia LP 22-25, HP 26-29
//
// ═══════════════════════════════════════════════════════════════════════════

import { SUAVIZADO_MANDO_S } from '../suavizado.js';

const buildIds = (prefix) => Array.from({ length: 4 }, (_, index) => `${prefix}${index + 1}`);
const buildRange = (start) => Array.from({ length: 4 }, (_, index) => start + index);

/** Lo que ve cada etapa: su resistencia de 100K con el 1M del propio chip en paralelo */
const R_ETAPA = 100e3 * 1e6 / (100e3 + 1e6);

/** Un paso alto oscila más arriba que sus polos: donde tres adelantos compensan un retraso, tan(67,5°) */
const OSCILA_PASO_ALTO = 1 + Math.SQRT2;

export default {
  schemaVersion: 2,
  processor: 'synthi-filter',

  // ─────────────────────────────────────────────────────────────────────────
  // EL CIRCUITO (lo que recibe worklets/synthiFilter.worklet.js)
  // ─────────────────────────────────────────────────────────────────────────
  // Tensiones en voltios. Cada número, con sus piezas.
  circuito: {
    /** Hasta dónde llega un 3140 a ±12 V, por arriba y por abajo */
    tope: { alto: 10.5, bajo: 11.4 },

    /** Mando de frecuencia, 10K LIN de −12 a +12 V, por R3 100K: pesa lo mismo que un pin de 100K */
    mandoDeFrecuencia: 24,

    // ── Frecuencia: IC2 (invierte) y la celda de ganancia del CEM 3320 ───
    frecuencia: {
      /** Con VR2 en su sitio, R7 56K y R26 1K dejan los 17,5 mV por octava del chip */
      voltiosPorOctava: 1,
      /** Un polo con la celda a ganancia 1: 1 / (2π · 90K9 · 270p) */
      poloUnidad: 1 / (2 * Math.PI * R_ETAPA * 270e-12),
      /** Ganancia de la celda con 0 V de control, y lo más que da: el techo de frecuencia */
      gananciaEnCero: 0.9,
      gananciaMaxima: 3,
      /** Lo brusco que es ese techo: 4 % de error a −25 mV, el típico de la hoja */
      codo: 6
    },

    // ── Resonancia: la patilla 9 y su amplificador de transconductancia ──
    resonancia: {
      /** Mando de 0 a +12 V, 10K LIN */
      mando: 12,
      /** R18 51K contra los 3K6 de la patilla 8 */
      divisor: 3.6 / (51 + 3.6),
      /** gm = pendiente · I / (1 + I / codo): 1 mS a 100 µA (tabla) y 1,6 mS a 300 µA (gráfica) */
      pendiente: 1 / 0.06,
      codo: 150e-6,
      resistencia: R_ETAPA
    },

    // ── Lo que aguanta el chip por dentro, alrededor de su reposo ────────
    chip: {
      /** La celda no puede dar menos de cero: I_REF · 90K9, con I_REF = (0,46 · 12 − 0,65) / 100K */
      celda: ((0.46 * 12 - 0.65) / 100e3) * R_ETAPA,
      /** Salida de cada etapa: 12 − 3 = 9 V de pico a pico */
      etapa: 4.5,
      /** Ruido, a −86 dB del máximo: es lo que hace arrancar la oscilación */
      ruido: 4e-4
    },

    // ── Salida: C11, el mando de nivel (10K LOG), C5 e IC4 ───────────────
    salida: {
      /** C11 10 µ contra el mando y R18: 1,9 Hz */
      tauChip: 10e-6 * (10e3 * 54.6e3) / (10e3 + 54.6e3),
      /** C5 0,47 µ con R9 82K: 4,1 Hz */
      tauNivel: 0.47e-6 * 82e3,
      /** 1 + R10 330K / R11 100K */
      ganancia: 4.3
    }
  },

  /** Mando de nivel, 10K LOG: la misma curva que los demás de la casa */
  levelLogBase: 100,

  /** Suavizado de los mandos; el de frecuencia, en el módulo, que se alarga si los valores llegan despacio (los voltios de la matriz no pasan por aquí: IC2 tarda 10 µs) */
  ramps: {
    response: SUAVIZADO_MANDO_S,
    level: SUAVIZADO_MANDO_S
  },

  knobs: {
    frequency: {
      min: 0,
      max: 10,
      initial: 5,
      curve: 'linear',
      pixelsForFullRange: 900
    },
    response: {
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
  },

  lowPass: {
    title: 'Filter Low Pass',
    mode: 'lowpass',
    /** Polo con el mando a 5: VR1 a la mitad deja la oscilación en 1 kHz (R27 470K) */
    polo: 1000,
    /** R2: lo que manda el mando de Response a la patilla 9 */
    resistenciaDeResponse: 68e3,
    /** R14 / R13 (91K): lo que gana cada etapa con la señal de la anterior */
    entradaDeEtapa: R_ETAPA / 91e3,
    /** Veces la frecuencia del polo a la que oscila, y realimentación con la que empieza */
    oscila: 1,
    realimentacionCritica: 4 / (R_ETAPA / 91e3) ** 3,
    count: 4,
    ids: buildIds('flp'),
    sourceKind: 'filterLP',
    inputKind: 'filterLPInput',
    cutoffDestKind: 'filterLPCutoffCV',
    matrix: {
      audioInputs: buildRange(15),
      audioOutputs: buildRange(110),
      controlInputs: buildRange(22)
    }
  },

  highPass: {
    title: 'Filter High Pass',
    mode: 'highpass',
    /** R27 es aquí de 330K: baja el polo lo que sube la oscilación, y los dos tipos suenan igual con el mando igual */
    polo: 1000 / OSCILA_PASO_ALTO,
    /** R2: con menos corriente, empieza a oscilar mucho más arriba en el mando */
    resistenciaDeResponse: 180e3,
    /** Las etapas van unidas por condensadores: ganancia 1 */
    entradaDeEtapa: 1,
    oscila: OSCILA_PASO_ALTO,
    /** 1 / (cos 67,5° · sen³ 67,5°) */
    realimentacionCritica: 1 / (Math.cos(3 * Math.PI / 8) * Math.sin(3 * Math.PI / 8) ** 3),
    count: 4,
    ids: buildIds('fhp'),
    sourceKind: 'filterHP',
    inputKind: 'filterHPInput',
    cutoffDestKind: 'filterHPCutoffCV',
    matrix: {
      audioInputs: buildRange(19),
      audioOutputs: buildRange(114),
      controlInputs: buildRange(26)
    }
  }
};
