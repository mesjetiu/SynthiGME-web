/**
 * ═══════════════════════════════════════════════════════════════════════════
 * KEYBOARD CONFIG — Synthi 100 Cuenca (Datanomics 1982)
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * Configuración de parámetros para los teclados duales del Synthi 100.
 * Cada teclado tiene 3 knobs (Pitch Spread, Velocity Level, Gate Level),
 * un Pitch Offset (vernier), un toggle de Inverting Buffer, y un selector
 * rotativo de Retrigger mode.
 *
 * Los knobs están en el Panel 4 (Keyboard Output Range, columnas 2 y 3).
 *
 * @module configs/modules/keyboard.config
 */

export default {
  schemaVersion: 1,

  id: 'keyboard',
  title: 'Keyboard',

  // ─────────────────────────────────────────────────────────────────────────
  // FILAS DE LA MATRIZ DE CONTROL (Panel 6)
  // ─────────────────────────────────────────────────────────────────────────
  //
  // Upper Keyboard: filas 111-113
  // Lower Keyboard: filas 114-116
  //
  matrixRow: {
    upper: {
      pitch: 111,
      velocity: 112,
      gate: 113
    },
    lower: {
      pitch: 114,
      velocity: 115,
      gate: 116
    }
  },

  // ─────────────────────────────────────────────────────────────────────────
  // PARÁMETROS DE AUDIO
  // ─────────────────────────────────────────────────────────────────────────
  audio: {
    /**
     * Nota MIDI que da 0 V: la más grave del teclado (do). Con el Pitch a 9 la
     * más aguda da 5 V. Manual técnico de 1982, secc. 8 y 23.
     */
    pivotNote: 36,
    /** La más aguda: son 61 teclas, y lo que llegue de fuera más allá no es ninguna. */
    ultimaNota: 96,
    /** Valor de Pitch Spread que da 1V/Oct exacto */
    spreadUnity: 9,
    /** Semitonos por octava (parámetro estándar) */
    semitonesPerOctave: 12,
    /**
     * Lo que cae el disparo al redisparar, en ms. La única cifra escrita es de
     * una máquina anterior, la de Radio Belgrado: unos 20 ms. En la de 1982 lo
     * decide el programa del procesador del teclado, que no se conserva escrito.
     */
    retriggerGapMs: 20
  },

  // ─────────────────────────────────────────────────────────────────────────
  // TIEMPOS DE RAMPA
  // ─────────────────────────────────────────────────────────────────────────
  ramps: {
    level: 0.06
  },

  // ─────────────────────────────────────────────────────────────────────────
  // DEFINICIÓN DE KNOBS (controles del Panel 4)
  // ─────────────────────────────────────────────────────────────────────────
  //
  // Cada teclado tiene los mismos controles, definidos una sola vez aquí.
  //
  knobs: {
    pitchSpread: {
      min: 0,
      max: 10,
      initial: 9,      // 1V/Oct
      curve: 'linear',
      label: 'Pitch'
    },
    pitchOffset: {
      min: -5,
      max: 5,
      initial: 0,
      curve: 'linear',
      label: 'Pitch Offset'
    },
    velocityLevel: {
      min: -5,
      max: 5,
      initial: 0,       // centro (0V)
      curve: 'linear',
      label: 'Key Velocity'
    },
    gateLevel: {
      min: -5,
      max: 5,
      initial: 0,       // centro (0V)
      curve: 'linear',
      label: 'Env. Control'
    }
  },

  // ─────────────────────────────────────────────────────────────────────────
  // SWITCHES
  // ─────────────────────────────────────────────────────────────────────────
  switches: {
    retrigger: {
      initial: 0,        // 0 = Retrigger Key Release (Kbd), 1 = Key Release or New Pitch (On)
      labelA: 'On',      // izquierda (← hardware panel)
      labelB: 'Kbd'      // derecha (← hardware panel)
    }
  }
};
