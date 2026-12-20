// ═══════════════════════════════════════════════════════════════════════════
// OSCILLOSCOPE CONFIG — Gould OS300, Synthi 100 Cuenca / Datanomics 1982
// ═══════════════════════════════════════════════════════════════════════════
//
// El osciloscopio del panel 2 es un Gould OS300 comercial: 20 MHz, dos canales
// y pantalla de 10 × 8 cm. Los números salen de su manual de servicio (M), de
// calcular sobre su esquema (C) o son estimados (E); de dónde sale cada uno,
// en module_research/oscilloscope/NOTAS.md.
//
// Entradas (serigrafía de los paneles 5 y 6): «Y1» y «Y2 [X]».

export default {
  schemaVersion: 2,
  id: 'oscilloscope',
  title: 'Oscilloscope',

  // ─────────────────────────────────────────────────────────────────────────
  // ENTRADAS
  // ─────────────────────────────────────────────────────────────────────────

  // A qué canal del Gould va cada columna de las matrices. La [X] de «Y2 [X]»
  // solo cuadra con «CH1 (X)»; no lo confirma ningún plano, así que si el
  // cableado fuera al revés basta con cruzar estos dos números.
  inputs: {
    Y: 2, // columnas «Y1» → CH2 (Y)
    X: 1  // columnas «Y2 [X]» → CH1 (X)
  },

  audio: {
    voltsPerUnit: 4,          // 1,0 digital
    // La columna no acaba en un sumador, como las demás, sino en 1 MΩ: en
    // unidades de 100 kΩ, 0,1 (modules/oscilloscopeModel.js, inputLoadGain)
    inputConductance: 0.1,
    acCouplingHz: 1.6,        // C: C105/C135 0,1 µF con 1 MΩ
    framesPerSecond: 60       // envíos del worklet a la pantalla
  },

  // ─────────────────────────────────────────────────────────────────────────
  // CIRCUITO
  // ─────────────────────────────────────────────────────────────────────────

  timebase: {
    sweepCm: 11.7,            // C: longitud del barrido; se ven 10
    holdoffFast: 5.3e-6,      // C: R518 con C502
    holdoffSlow: 1.17e-3,     // C: R518 con C502 + C501
    slowFrom: 0.5e-3,         // M: de 0,5 ms/cm para abajo, espera larga y troceado
    magnifier: 10             // M
  },

  trigger: {
    hysteresisCm: 0.17,       // C: total, R623 270k
    acCouplingHz: 7.2,        // C: C603/C604 2,2 µF con 10k
    brightLineSeconds: 0.05,  // M: corre libre por debajo de 20 Hz
    tvSliceCm: 0.3,           // E: cuánto por debajo de la punta se corta
    tvPeakSeconds: 0.05,      // E: caída del detector de pico
    tvFieldSeconds: 0.27e-3,  // C: C609 0,1 µF con R617 2k7
    tvFieldFrom: 1e-4         // M: de 100 µs/cm para abajo, cuadros
  },

  // ─────────────────────────────────────────────────────────────────────────
  // MANDOS
  // ─────────────────────────────────────────────────────────────────────────

  // Posiciones de los selectores, girando a la derecha
  modes: ['xy', 'ch1', 'dual', 'ch2', 'add'],
  voltsPerCm: [10, 5, 2, 1, 0.5, 0.2, 0.1, 0.05, 0.02, 0.01, 0.005, 0.002],
  secondsPerCm: [
    0.2, 0.1, 0.05, 0.02, 0.01, 0.005, 0.002, 0.001, 0.5e-3, 0.2e-3, 0.1e-3,
    50e-6, 20e-6, 10e-6, 5e-6, 2e-6, 1e-6, 0.5e-6
  ],
  couplings: ['ac', 'gnd', 'dc'],

  // Perillas. Las de posición y nivel, en centímetros de pantalla; VAR, de 0 a
  // 10 con 10 = CAL; con INTENSITY a 0 el aparato está apagado.
  knobs: {
    positionCh1: { min: -10, max: 10, initial: -2 },   // C, aprox.
    positionCh2: { min: -10, max: 10, initial: 2 },
    positionX: { min: -7, max: 7, initial: 0 },        // E
    varSensCh1: { min: 0, max: 10, initial: 10, ratio: 2.5 }, // M
    varSensCh2: { min: 0, max: 10, initial: 10, ratio: 2.5 },
    varSweep: { min: 0, max: 10, initial: 10, ratio: 3 },     // M
    triggerLevel: { min: -3.6, max: 3.6, initial: 0 }, // C
    intensity: { min: 0, max: 10, initial: 7 },
    focus: { min: 0, max: 10, initial: 5 }
  },
  selectors: {
    mode: { initial: 2 },        // Dual
    voltsCh1: { initial: 2 },    // 2 V/cm
    voltsCh2: { initial: 2 },
    timebase: { initial: 6 }     // 2 ms/cm
  },
  // Botones: 1 = metido. Fuera, lo de la serigrafía de debajo; dentro, lo de
  // encima (BRIGHT LINE metido = apagada).
  buttons: {
    invert: { initial: 0 },
    brightLine: { initial: 0 },
    triggerCh1: { initial: 0 },
    triggerCh2: { initial: 1 },
    triggerAc: { initial: 0 },
    triggerDc: { initial: 1 },
    slope: { initial: 0 },
    magnifier: { initial: 0 }
  },
  sliders: {
    couplingCh1: { initial: 2 }, // DC
    couplingCh2: { initial: 2 }
  },

  // ─────────────────────────────────────────────────────────────────────────
  // TUBO
  // ─────────────────────────────────────────────────────────────────────────

  display: {
    color: '#00ff00',
    pixelsPerCm: 64,           // resolución del lienzo
    persistenceSeconds: 0.09,
    beamCm: 0.05,              // grosor del haz enfocado
    haloCm: 0.22,
    defocusCm: 0.3             // lo que engorda con FOCUS en un extremo
  }
};
