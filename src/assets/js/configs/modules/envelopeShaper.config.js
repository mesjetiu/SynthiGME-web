// ═══════════════════════════════════════════════════════════════════════════
// LAS TRES ENVOLVENTES
// ═══════════════════════════════════════════════════════════════════════════
//
// Planos de Datanomics, 1982: D100-17 C1, L1 y W1 (el generador, con un CEM
// 3310) y D100-08 C1 y W1/2 (su VCA, la misma placa que la de los canales).
// El circuito, resuelto aparte: design/envolventes/circuito.mjs
// La comprobación entera: module_research/envelope_shapers/comprobacion_2026-12.md
//
// Modos, en el orden del selector:
//   0: GATED F/R  — ciclos seguidos mientras haya puerta
//   1: FREE RUN   — ciclos seguidos, él solo
//   2: GATED      — se queda en el sustain mientras haya puerta
//   3: TRIGGERED  — un ciclo por disparo
//   4: HOLD       — se queda en el sustain hasta que se mueva el selector
//
// ═══════════════════════════════════════════════════════════════════════════

/** Modos del selector (índices coinciden con posiciones del knob selector) */
export const ENV_MODES = {
  GATED_FR:  0,
  FREE_RUN:  1,
  GATED:     2,
  TRIGGERED: 3,
  HOLD:      4
};

/** Nombres legibles de los modos */
export const ENV_MODE_NAMES = [
  'Gated F/R',
  'Free Run',
  'Gated',
  'Triggered',
  'Hold'
];

import { SUAVIZADO_MANDO_S } from '../suavizado.js';

export default {
  schemaVersion: 1,

  id: 'envelopeShaper',
  title: 'Envelope Shaper',

  /** Número de instancias (ES1, ES2, ES3) */
  instances: 3,

  // ─────────────────────────────────────────────────────────────────────────
  // FILAS DE LA MATRIZ DE CONTROL (Panel 6) — SOURCES
  // ─────────────────────────────────────────────────────────────────────────
  // Salidas de envolvente CV (voltaje puro, sin audio)
  matrixRow: {
    envelope1: 97,
    envelope2: 98,
    envelope3: 99
  },

  // ─────────────────────────────────────────────────────────────────────────
  // COLUMNAS DE LA MATRIZ DE CONTROL (Panel 6) — DESTINATIONS
  // ─────────────────────────────────────────────────────────────────────────
  // Entradas de modulación CV para cada parámetro de cada ES
  // 6 parámetros × 3 instancias = 18 columnas
  // Cols 4-9: ES1 (KEY, DELAY, ATTACK, DECAY, SUSTAIN, RELEASE)
  // Cols 10-15: ES2
  // Cols 16-21: ES3
  matrixCol: {
    es1: { key: 4, delay: 5, attack: 6, decay: 7, sustain: 8, release: 9 },
    es2: { key: 10, delay: 11, attack: 12, decay: 13, sustain: 14, release: 15 },
    es3: { key: 16, delay: 17, attack: 18, decay: 19, sustain: 20, release: 21 }
  },

  // ─────────────────────────────────────────────────────────────────────────
  // FILAS/COLUMNAS AUDIO (Panel 5)
  // ─────────────────────────────────────────────────────────────────────────
  audio: {
    // Entradas de señal de audio (pasan por VCA interno)
    signalInputs: [9, 10, 11],
    // Entradas de trigger/gate (disparan la envolvente)
    signalTriggers: [12, 13, 14],
    // Salidas de audio procesado (señal × envolvente)
    shaperOutputs: [118, 119, 120]
  },

  // ─────────────────────────────────────────────────────────────────────────
  // EL CIRCUITO (lo que recibe worklets/envelopeShaper.worklet.js)
  // ─────────────────────────────────────────────────────────────────────────
  // Tensiones en voltios, tiempos en segundos. Cada número, con sus piezas.
  circuito: {
    /** Alimentación de los mandos: ±12 V */
    vcc: 12,
    /** Hasta dónde llega un 3140 a ±12 V, por arriba y por abajo */
    tope: { alto: 10.5, bajo: 11.4 },

    // ── Detector de puerta: IC1, IC2 e IC3 ───────────────────────────────
    puerta: {
      /** La de control (panel 6), sola: abre al pasar de 1,23 V y cierra al bajar de 0,94 (R7, R74 y la histéresis de R8) */
      abre: 1.23,
      cierra: 0.935,
      /** Lo que pesa la de señal, ya rectificada: R74 con R7 y R8 */
      pesoAlterna: 0.897,
      /** C1 0,22 µ con el pin de 100K: 7 Hz */
      tauAcoplo: 22e-3,
      /** C2 4,7 µ: se carga por R3 1K8 y se descarga por R1 y R74, hacia una tensión negativa que depende de IC3 */
      tauCarga: 8.46e-3,
      tauDescarga: 0.363,
      fondoCerrada: -2.88,
      fondoAbierta: -2.19
    },

    // ── Delay: IC4, IC5, IC6 y TR1 ───────────────────────────────────────
    delay: {
      /** El mando va de −12 a +12 V; la tensión de la matriz se le suma */
      mando: 24,
      /** R14 / (R13 + R14) */
      divisor: 12 / 22,
      /** Lo que baja el integrador: 11,8 V / (10M × 1,5 µ). Va en línea recta: no es exponencial */
      pendiente: 0.787,
      /** Donde espera: el zener de 5V1 y su diodo */
      reposo: 5.7,
      /** Con lo que vuelve al reposo: 9,5 mA en C5 */
      vuelta: 6300,
      /** Lo mínimo. En los planos es la diferencia de dos topes y no se puede saber; pero el pulso Key del
       *  generador aleatorio, que dura 0,36 ms, dispara las envolventes (Handbook, PDF 69), así que es menos */
      minimo: 1e-4
    },

    // ── Attack, Decay y Release: IC8, IC9, IC10 y el CEM 3310 ────────────
    tiempos: {
      /** (R48 36K + VR2 10K a la mitad) × C12 33 n: la constante de tiempo con 0 V de control */
      rc: 41000 * 33e-9,
      /** 270R / (12K + 270R) entre los 60 mV por década del chip: décadas por voltio */
      decadasPorVoltio: (270 / 12270) / 0.06,
      /** R27 1M2 a −12 V: el Attack lleva 1 V de menos, para compensar que su curva es más larga */
      menosEnAttack: 1,
      /** Los diodos D9 a D11 no dejan pasar de aquí al otro lado */
      diodo: 0.5
    },

    // ── La curva: RC de verdad, hacia un techo más alto que el pico ──────
    chip: { techo: 6.5, pico: 5 },

    // ── Sustain: IC11 ────────────────────────────────────────────────────
    sustain: {
      /** R41 100K contra R39 100K; en los modos que se cierran solos, con R40 33K en paralelo */
      ganancia: 1,
      gananciaAuto: 0.248,
      /** Lo que le suma VR1, a la mitad, en esos modos: para que el ciclo acabe aun con el mando a 0 */
      sumaAuto: 0.67,
      /** R44 1K8 contra R45 3K3 ‖ (R54 + R55): lo que llega al chip */
      divisor: 0.572
    },

    // ── Salida: IC17 y los dos detectores de los modos automáticos ───────
    salida: {
      /** 1 + 10K / 6K8. El pico pediría 12,4 V: topa, y la punta sale recortada */
      ganancia: 1 + 10 / 6.8,
      /** IC18 suelta la puerta cuando la envolvente baja de tantas veces la salida de IC11 */
      sueltaAuto: 2.333,
      /** IC19 da el ciclo por acabado por debajo de esto (VR3 a la mitad), en voltios de envolvente */
      reposo: 0.118
    },

    // ── VCA: la placa de los canales (D100-08), con la envolvente en el sitio del fader ──
    vca: {
      /**
       * Ganancia con la envolvente a tope. La pone FADER CAL: el manual manda subirlo, con una
       * sierra a tope de nivel (4 V de pico), hasta justo antes de que IC5 recorte.
       */
      ganancia: 2.5,
      /** 36K/1K delante de un chip de 3 mV/dB. O sea: la envolvente manda en decibelios */
      dbPorVoltio: 9,
      /** R36 100K ‖ C20 330p */
      tauControl: 33e-6,
      ic5: 10.5,
      /** R16 1K2 con el mando de 10K, y el ×2 de IC6 */
      trasElMando: 2 * 10 / 11.2,
      ic6: 10
    }
  },

  // ─────────────────────────────────────────────────────────────────────────
  // CURVAS DE POTENCIÓMETRO
  // ─────────────────────────────────────────────────────────────────────────
  // Signal Level: 10K LOG (D100-08 W1/2), con la curva de los demás de la casa.
  // Los otros seis son 10K LIN (D100-17 W1).
  signalLevelCurve: {
    type: 'log',
    logBase: 100
  },

  // Suavizado de los dos mandos de nivel, que llegan a escalones (constante de tiempo, s). Solo del mando: la
  // envolvente se multiplica después, y su ataque no pasa por él
  ramps: {
    level: SUAVIZADO_MANDO_S,
    envelope: SUAVIZADO_MANDO_S
  },

  // ─────────────────────────────────────────────────────────────────────────
  // KNOBS (rangos del dial, mapeados desde la escala del panel)
  // ─────────────────────────────────────────────────────────────────────────
  knobs: {
    mode: {
      min: 0,
      max: 4,
      initial: 2,       // GATED por defecto
      steps: 5,
      labels: ENV_MODE_NAMES
    },
    delay: {
      min: 0,
      max: 10,
      initial: 0,
      curve: 'linear'
    },
    attack: {
      min: 0,
      max: 10,
      initial: 0,
      curve: 'linear'
    },
    decay: {
      min: 0,
      max: 10,
      initial: 5,
      curve: 'linear'
    },
    sustain: {
      min: 0,
      max: 10,
      initial: 7,
      curve: 'linear'
    },
    release: {
      min: 0,
      max: 10,
      initial: 3,
      curve: 'linear'
    },
    envelopeLevel: {
      min: -5,
      max: 5,
      initial: 5,
      curve: 'linear',
      scaleMin: -5,
      scaleMax: 5
    },
    signalLevel: {
      min: 0,
      max: 10,
      initial: 0,
      curve: 'log'
    }
  }
};
