// ═══════════════════════════════════════════════════════════════════════════
// DIGITAL SEQUENCER 1000 + CLOCK CONFIG
// ═══════════════════════════════════════════════════════════════════════════
//
// Configuración del secuenciador digital del Synthi 100
// (modelo Cuenca/Datanomics 1982, Digital Sequencer 1000).
//
// Almacenamiento digital en RAM:
//   - 1024 eventos máximo (8K RAM = 8192 bytes, 8 bytes por evento)
//   - 6 pistas analógicas (A-F, 0-7V DC, resolución 8-bit = 256 niveles)
//   - 4 pistas digitales (Keys 1-4, on/off, empaquetadas en 1 byte)
//
// Clock interno: VCO IC17 (4046), cuadrada de 0 a 5 V. Su tope no está escrito; con
// las piezas del plano D100-23 C1 sale entre 25 y 45 Hz, y el Handbook pide que un
// reloj de fuera no pase de 50 («below 5ØC/S», no 500). De ahí los 50 Hz.
// Clock externo: responde a más de 1 V. Aquí se aceptan también más rápidos.
//
// Conversores A/D:
//   - Converter 1 (IC 6): canales A, C, E (comparten fuente)
//   - Converter 2 (IC 7): canales B, D, F (comparten fuente)
//   - 4 keys digitales: sin conversión A/D, lectura directa
//
// UI repartida en dos paneles:
//   - Panel 7: 8 toggle switches, 8 pushbuttons, Clock Rate knob (vernier)
//   - Panel 4: knobs de rango de salida (Voltage A-F, Keys 1-4), display hex
//
// Referencia: Planos CPU_RAM_board_circuit, sequencer_1000_analogue_input_buffer,
//             sequencer_1000_digital_interface
//
// ═══════════════════════════════════════════════════════════════════════════

export default {
  schemaVersion: 1,

  id: 'sequencer',
  title: 'Digital Sequencer 1000',

  // ─────────────────────────────────────────────────────────────────────────
  // FILAS/COLUMNAS DE MATRICES
  // ─────────────────────────────────────────────────────────────────────────

  // Filas de salida en Panel 5 (audio)
  audioMatrixRow: {
    key4: 87,           // Key 4 — con un pin a la col 52 (Reset) la secuencia se repite
    clock: 88           // Reloj interno — con un pin a la col 51 hace avanzar el contador
  },

  // Columnas de entrada de control en Panel 5 (audio)
  audioMatrixCol: {
    clock: 51,          // Clock externo
    reset: 52,          // Reset sequence
    forward: 53,        // Run forward
    reverse: 54,        // Run reverse
    stop: 55            // Stop
  },

  // Filas de salida en Panel 6 (control voltage)
  controlMatrixRow: {
    voltageA: 100,
    voltageB: 101,
    key1: 102,
    voltageC: 103,
    voltageD: 104,
    key2: 105,
    voltageE: 106,
    voltageF: 107,
    key3: 108,
    key4: 109,
    clockRate: 110
  },

  // Columnas de entrada de voltaje en Panel 6 (control voltage)
  controlMatrixCol: {
    voltageACE: 60,     // A·C·E comparten converter 1
    voltageBDF: 61,     // B·D·F comparten converter 2
    key: 62             // Key digital input
  },

  // ─────────────────────────────────────────────────────────────────────────
  // PARÁMETROS DE AUDIO (worklet)
  // ─────────────────────────────────────────────────────────────────────────
  audio: {
    maxEvents: 1024,             // Eventos máximo en RAM (8K / 8 bytes)
    bytesPerEvent: 8,            // 6 analógicos + 1 keys + 1 padding
    analogResolutionBits: 8,     // 256 niveles por canal analógico
    analogVoltageRange: 7,       // 0-7V DC por canal analógico
    // Lo que tiembla, a cada lado, lo que llega al conversor A/D, en peldaños (0,2 son
    // unos 5 mV). El Handbook da por hecho que una nota sostenida puede bailar, y que
    // se quita afinando el «pitch spread»; cuánto tiembla el de verdad no está escrito.
    adcNoise: 0.2,
    keyOnVoltage: 5,             // +5V cuando key está activa
    keyThreshold: 0.6,           // Umbral Schmitt trigger para grabar key (V)
    // Dónde los mandos de nivel A-F devuelven lo mismo que se grabó, como el 9 del
    // «pitch spread» del teclado. El Handbook parte de 9 en los dos y luego pide
    // retocar: con el teclado a 3 peldaños por semitono (8,89) el nivel ha de
    // pasar de 9 (9,11) para volver a la octava justa. A 10 da ×1,11.
    outputUnityDial: 9,
    // Lo que da el mando Clock Rate a tope por la fila 110. En el plano D100-23 C1
    // su cursor va de 0 a −12 V; el del panel (D100-23 W1) dibuja un extremo a
    // +12 V. Manda el C1, que es el de la placa.
    clockRateKnobVoltage: -12,
    clockMinFreq: 0.1,           // Frecuencia mínima del clock interno (Hz)
    clockMaxFreq: 50,            // Frecuencia máxima del clock interno (Hz)
    extClockThreshold: 1.0,      // Umbral ALTO Schmitt trigger (V)
    extClockLowThreshold: 0.5,   // Umbral BAJO Schmitt trigger (histéresis, V)
    extClockBlankingTime: 0.0005 // 0.5ms — protección contra ringing (s)
  },

  // ─────────────────────────────────────────────────────────────────────────
  // TIEMPOS DE RAMPA
  // ─────────────────────────────────────────────────────────────────────────
  ramps: {
    outputLevel: 0.005  // 5ms — suavizado de salida (anti-click)
  },

  // ─────────────────────────────────────────────────────────────────────────
  // KNOBS (Panel 7 + Panel 4)
  // ─────────────────────────────────────────────────────────────────────────
  knobs: {
    // Panel 7: Clock Rate (vernier, potenciómetro 10K, 0-12V)
    clockRate: {
      min: 0,
      max: 10,
      initial: 5,
      curve: 'exponential',
      label: 'Clock Rate'
    },

    // Panel 4: Sequencer Output Range — Voltages (vernier / normal)
    voltageA: {
      min: 0,
      max: 10,
      initial: 0,
      curve: 'linear',
      label: 'Voltage A'
    },
    voltageB: {
      min: 0,
      max: 10,
      initial: 0,
      curve: 'linear',
      label: 'Voltage B'
    },
    voltageC: {
      min: 0,
      max: 10,
      initial: 0,
      curve: 'linear',
      label: 'Voltage C'
    },
    voltageD: {
      min: 0,
      max: 10,
      initial: 0,
      curve: 'linear',
      label: 'Voltage D'
    },
    voltageE: {
      min: 0,
      max: 10,
      initial: 0,
      curve: 'linear',
      label: 'Voltage E'
    },
    voltageF: {
      min: 0,
      max: 10,
      initial: 0,
      curve: 'linear',
      label: 'Voltage F'
    },

    // Panel 4: Keys (bipolar)
    key1: {
      min: -5,
      max: 5,
      initial: 0,
      curve: 'linear',
      label: 'Key 1'
    },
    key2: {
      min: -5,
      max: 5,
      initial: 0,
      curve: 'linear',
      label: 'Key 2'
    },
    key3: {
      min: -5,
      max: 5,
      initial: 0,
      curve: 'linear',
      label: 'Key 3'
    },
    key4: {
      min: -5,
      max: 5,
      initial: 0,
      curve: 'linear',
      label: 'Key 4'
    }
  },

  // ─────────────────────────────────────────────────────────────────────────
  // SWITCHES (Panel 7 — controles de grabación)
  // ─────────────────────────────────────────────────────────────────────────
  //
  // 8 toggle switches fijan qué pistas se graban.
  // El panel dice «RECORD WHEN DOWN»: con la palanca ABAJO se graba y ARRIBA no
  // (SAFE). Aquí `true` es «graba»; hacia dónde mira la palanca lo pone
  // panelAssembler. Run Clock es la única que marcha arriba.
  //
  switches: {
    abKey1: {
      initial: false,
      label: 'A/B + Key 1',
      records: { analog: ['A', 'B'], digital: ['key1'] }
    },
    b: {
      initial: false,
      label: 'B',
      records: { analog: ['B'], digital: [] }
    },
    cdKey2: {
      initial: false,
      label: 'C + Key 2',
      records: { analog: ['C'], digital: ['key2'] }
    },
    d: {
      initial: false,
      label: 'D',
      records: { analog: ['D'], digital: [] }
    },
    efKey3: {
      initial: false,
      label: 'E + Key 3',
      records: { analog: ['E'], digital: ['key3'] }
    },
    f: {
      initial: false,
      label: 'F',
      records: { analog: ['F'], digital: [] }
    },
    key4: {
      initial: false,
      label: 'Key 4',
      records: { analog: [], digital: ['key4'] }
    },
    runClock: {
      initial: true,
      label: 'Run Clock / Stop Clock'
    }
  },

  // ─────────────────────────────────────────────────────────────────────────
  // BUTTONS (Panel 7 — controles de transporte)
  // ─────────────────────────────────────────────────────────────────────────
  buttons: {
    masterReset: { label: 'Master Reset' },
    runForward: { label: 'Run Forward' },
    runReverse: { label: 'Run Reverse' },
    stop: { label: 'Stop' },
    resetSequence: { label: 'Reset Sequence' },
    stepForward: { label: 'Step Forward' },
    stepReverse: { label: 'Step Reverse' },
    testOP: { label: 'Test O/P' }
  }
};
