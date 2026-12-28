// ═══════════════════════════════════════════════════════════════════════════
// PITCH TO VOLTAGE CONVERTER — Synthi 100 de Cuenca (Datanomics, 1982)
// ═══════════════════════════════════════════════════════════════════════════
//
// Planos D100-25 C1 (esquema), L (placa) y W1 (el mando).
// El circuito, resuelto aparte: design/altura-tension/circuito.mjs
// La comprobación entera: module_research/pitch_to_voltage_converter/comprobacion_2026-12.md
//
// ═══════════════════════════════════════════════════════════════════════════

import { SUAVIZADO_MANDO_S } from '../suavizado.js';

export default {
  schemaVersion: 2,

  id: 'pitch-to-voltage-converter',
  title: 'Pitch to Voltage Converter',

  /** Columna del panel 5 */
  matrixCol: { input: 50 },

  /** Fila del panel 6 */
  matrixRow: { voltage: 121 },

  // Lo que recibe worklets/pitchToVoltageConverter.worklet.js. Voltios, amperios, ohmios, faradios y segundos.
  circuito: {
    /** Los 1N4148 (corriente de saturación e idealidad de catálogo) y la tensión térmica */
    diodo: { is: 2.5e-9, n: 1.8, vt: 0.0257 },

    // A2, A3 y el Schmitt
    entrada: {
      /** El pin de 100K y R6 10K: detrás está la tierra virtual */
      r: 110e3,
      /** C1 2,5 µ con las dos: 0,6 Hz */
      acoplo: 0.275,
      /** R9 y R10 */
      carga: 1e3,
      /** A3: R15 220K contra R11 + R13 7K8 */
      ganancia: 28.2,
      /** C3 0,47 µ × (R11 + R12) */
      tauC3: 3.7e-3,
      /** C4 47 n × R15 220K */
      tauC4: 10.3e-3,
      /** R25 3K3 contra R26 100K, con A1 en ±10,5 V */
      schmitt: 0.335,
      /** Estimado: por debajo de esto, para A3 no hay nada. Un seno lo coge a unos 20 mV de pico y lo suelta a 12 */
      minima: 8e-3
    },

    // La escalera de diodos, A4, y su salida, Q2 y Q3
    filtro: {
      /** C7 a C10 */
      c: 100e-9,
      /** Toda la de R19 2K7 */
      maxima: 4.2e-3,
      /** Por R39 1M: 98 Hz, lo más abajo que llega */
      minima: 11.4e-6,
      /** De la fuente de Q6 a la base 12: R24 390 y R44 5K6 */
      divisor: 390 / 5990,
      /** Q2 y Q3: 2,05 mA de R21 por R23 12K, a los dos lados */
      amplitud: 12.3,
      /** R40 470 contra R20 22K */
      vuelta: 470 / 22470,
      /** (R20 + R40) × C12 16 µ */
      tauMedia: 0.36,
      /** C13 0,22 µ × R27 10K */
      acoplo: 2.2e-3,
      /** PR2: «set for widest range of tracking». Buscado con el circuito resuelto */
      entra: 0.05
    },

    // A7 y lo que cuelga
    lazo: {
      /** R27 */
      rEntra: 10e3,
      /** R36 220K contra R32 + R34 7K8 */
      ganancia: 28.2,
      /** PR4: 5,3 V por R46 100K, ×2,2. Buscado a la vez que PR2 */
      ajuste: 11.7,
      tope: 10.5,
      /** R42 56K, C17 0,22 µ y C18 47 n */
      r: 56e3,
      c17: 0.22e-6,
      c18: 47e-9,
      arranque: 5
    },

    // Q8, C20 y el par A5
    rampa: {
      /** «Adjust for 0V at A11 pin 6 for freq … 320 Hz (Synthi 100)» */
      referencia: 320,
      /** Sin disparos, se queda abajo (s) */
      larga: 0.05
    },
    /** R56, R57 y el doble de A10: 0,95 a 25 °C y 1,00 a 40. El manual quiere 1 */
    voltiosPorOctava: 1,
    /** A10: R1 = R58 27K, C15 150 n y C21 220 n, ganancia 2 */
    a10: { w: 204, q: 0.626 },
    /** R2 270 × C16 10 µ */
    tauC16: 2.7e-3,
    /** A11: R64 = R65 18K, C22 = C23 0,22 µ */
    tauSalida: 3.96e-3
  },

  /** Suavizado del mando (s) */
  ramps: { range: SUAVIZADO_MANDO_S },

  knobs: {
    // PITCH SPREAD, 10K LIN de diez vueltas entre la salida y 0 V: de nada a una octava por octava. No invierte
    range: {
      min: 0,
      max: 10,
      initial: 10,
      curve: 'linear',
      label: 'Range'
    }
  }
};
