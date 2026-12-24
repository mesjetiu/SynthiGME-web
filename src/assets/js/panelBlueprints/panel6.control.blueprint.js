// ═══════════════════════════════════════════════════════════════════════════
// PANEL 6 (CONTROL) BLUEPRINT
// ═══════════════════════════════════════════════════════════════════════════
//
// Este archivo pretende ser:
// - Humano-legible (numeración Synthi: filas/columnas según serigrafía)
// - Editable sin tocar lógica de ruteo
// - Fuente única de verdad para: caja del marco, pines ocultos (huecos),
//   entradas (sources) y salidas (destinations)
//
// ─────────────────────────────────────────────────────────────────────────────
// SISTEMA DE NUMERACIÓN DE LA MATRIZ SYNTHI 100
// ─────────────────────────────────────────────────────────────────────────────
//
// El Synthi 100 original tiene matrices de pines muy grandes (60+ filas/columnas).
// Para facilitar la orientación visual del usuario, la matriz física incluye
// HUECOS (espacios vacíos sin pines) que actúan como separadores visuales.
//
// IMPORTANTE: Los huecos NO tienen pines físicos ni números en la serigrafía.
// La numeración Synthi SALTA estos espacios porque simplemente no existen.
//
// Ejemplo visual (simplificado):
//
//   Matriz física:        Numeración Synthi:
//   ┌─┬─┬─┐ ┌─┬─┬─┐        1  2  3  4  5  6
//   │●│●│●│ │●│●│●│        (los huecos no
//   └─┴─┴─┘ └─┴─┴─┘         cuentan)
//      hueco
//
// En este archivo:
// - rowSynth/colSynth: usan la numeración de la serigrafía (sin contar huecos)
// - hiddenRows0/hiddenCols0: índices físicos 0-based de los huecos
//
// Los huecos se definen en índices físicos (0-based) porque es lo que usa
// internamente LargeMatrix para deshabilitar botones en la UI.
//
// ─────────────────────────────────────────────────────────────────────────────
// CONVENCIÓN DE COORDENADAS
// ─────────────────────────────────────────────────────────────────────────────
//
// - rowSynth: número de fila en la serigrafía Synthi (comienza en 67 para la gran matriz)
// - colSynth: número de columna en la serigrafía (1..67)
//
// ─────────────────────────────────────────────────────────────────────────────
// SOURCES (FUENTES DE CV)
// ─────────────────────────────────────────────────────────────────────────────
//
// Las fuentes son señales de control (CV) que pueden modular parámetros de módulos.
// Se definen por fila de la matriz. El sistema es BIPOLAR:
//
// - Rango de señal: -1 a +1 (donde 0 es el punto central, sin modulación)
// - Valores positivos (+): incrementan el parámetro destino
// - Valores negativos (-): decrementan el parámetro destino
//
// Tipos de fuentes disponibles:
// | kind          | Descripción                               | Parámetros           |
// |---------------|-------------------------------------------|----------------------|
// | 'inputAmp'    | Canal de entrada de audio del sistema     | channel (0-7)        |
// | 'outputBus'   | Salida de bus de audio (post-fader)       | bus (1-8)            |
// | 'panel3Osc'   | Salida de oscilador del Panel 3           | oscIndex, channelId  |
// | 'joystick'    | Eje de joystick (voltaje DC bipolar)      | side, axis           |
//
// ─────────────────────────────────────────────────────────────────────────────
// DESTINATIONS (DESTINOS DE MODULACIÓN)
// ─────────────────────────────────────────────────────────────────────────────
//
// Los destinos son parámetros de módulos que pueden ser modulados por señales CV.
// Se definen por columna de la matriz.
//
// Tipos de destinos disponibles:
// | kind          | Descripción                               | Parámetros           |
// |---------------|-------------------------------------------|----------------------|
// | 'filterLPCutoffCV' | Entrada CV de cutoff LP               | index (0-3)          |
// | 'filterHPCutoffCV' | Entrada CV de cutoff HP               | index (0-3)          |
// | 'oscFreqCV'   | Entrada CV de frecuencia de oscilador     | oscIndex (0-11)      |
// | 'outputLevelCV'| Control CV del nivel de salida           | busIndex (0-7)       |
//
// ═══════════════════════════════════════════════════════════════════════════

export default {
  schemaVersion: 1,
  panelId: 'panel-6',
  matrixId: 'control',

  grid: {
    rows: 63,
    cols: 67,
    coordSystem: {
      rowBase: 67,
      colBase: 1
    }
  },

  ui: {
    // Caja del marco de la matriz, en px del panel (760×760), como en el
    // panel 5 (ver su blueprint y utils/panelBox.js). La tabla de pines se
    // encaja sola dentro (ui/largeMatrix.js, resizeToFit): llena el ancho
    // (67 columnas de 11,3125 px) y se escala por el alto
    // (0,999 × 609 / 756 = 0,805). Resultado, medido: un pin cada 9,10 px
    // en horizontal y cada 9,66 px en vertical, a menos de 1 px del centro
    // de su casilla del dibujo.
    //
    // Son los valores que daba el antiguo marco en «pasos», redondeados a
    // 1/64 px como los dejaba el navegador. Cambiar la caja mueve todos
    // los pines: no se toca (HOJA-DE-RUTA.md, «Matrices: como están»).
    box: { x: 14.515625, y: 85.96875, w: 758.515625, h: 609.46875 },

    // Pines que no existen / huecos del panel.
    // Índices físicos 0-based (columna 34 absoluta = índice 33).
    // Las filas útiles en numeración Synthi van de 67 a 126.
    hiddenCols0: [33],
    // Filas 31, 32 y 33 absolutas (índices 30, 31, 32).
    hiddenRows0: [30, 31, 32]
  },

  // ─────────────────────────────────────────────────────────────────────────
  // FUENTES DE CV (filas → señales de control)
  // ─────────────────────────────────────────────────────────────────────────
  //
  // Cada fila de la matriz puede conectarse a una fuente de señal de control.
  // Las señales son BIPOLARES (-1 a +1): valores negativos modulan hacia abajo.
  //
  // Estructura de cada entrada:
  // - rowSynth: número de fila según serigrafía del Synthi
  // - source: objeto que describe el módulo/salida origen
  //   - kind: tipo de fuente ('panel3Osc', etc.)
  //   - oscIndex: índice del oscilador (0-based)
  //   - channelId: canal de salida del oscilador ('sineSaw' o 'triPulse')
  //
  // OSCILADORES 10-12 (filas 83-88)
  // ─────────────────────────────────────────────────────────────────────────
  // Cada oscilador tiene 2 filas de salida (igual que en Panel 5):
  // - Fila impar: sineSaw (suma de Sine + Sawtooth)
  // - Fila par:   triPulse (suma de Triangle + Pulse)
  //
  sources: [
    // ─────────────────────────────────────────────────────────────────────────
    // INPUT AMPLIFIERS (filas 67-74) - 8 canales de entrada del Synthi 100
    // ─────────────────────────────────────────────────────────────────────────
    // Señales de audio externas que pueden usarse como fuentes de modulación CV.
    // Útil para: control por audio externo, modulación por micrófono, etc.
    //
    { rowSynth: 67, source: { kind: 'inputAmp', channel: 0 } },
    { rowSynth: 68, source: { kind: 'inputAmp', channel: 1 } },
    { rowSynth: 69, source: { kind: 'inputAmp', channel: 2 } },
    { rowSynth: 70, source: { kind: 'inputAmp', channel: 3 } },
    { rowSynth: 71, source: { kind: 'inputAmp', channel: 4 } },
    { rowSynth: 72, source: { kind: 'inputAmp', channel: 5 } },
    { rowSynth: 73, source: { kind: 'inputAmp', channel: 6 } },
    { rowSynth: 74, source: { kind: 'inputAmp', channel: 7 } },

    // ─────────────────────────────────────────────────────────────────────────
    // OUTPUT BUSES (filas 75-82) - 8 salidas de audio del Synthi 100
    // ─────────────────────────────────────────────────────────────────────────
    // Señales de audio de los buses de salida (post-fader) que pueden usarse
    // como fuentes de modulación CV. Útil para: feedback controlado,
    // auto-modulación, modulación cruzada entre canales, etc.
    //
    { rowSynth: 75, source: { kind: 'outputBus', bus: 1 } },
    { rowSynth: 76, source: { kind: 'outputBus', bus: 2 } },
    { rowSynth: 77, source: { kind: 'outputBus', bus: 3 } },
    { rowSynth: 78, source: { kind: 'outputBus', bus: 4 } },
    { rowSynth: 79, source: { kind: 'outputBus', bus: 5 } },
    { rowSynth: 80, source: { kind: 'outputBus', bus: 6 } },
    { rowSynth: 81, source: { kind: 'outputBus', bus: 7 } },
    { rowSynth: 82, source: { kind: 'outputBus', bus: 8 } },

    // ─────────────────────────────────────────────────────────────────────────
    // OSCILLATORS 10-12 (filas 83-88)
    // ─────────────────────────────────────────────────────────────────────────
    // Osc 10 (oscIndex: 9)
    { rowSynth: 83, source: { kind: 'panel3Osc', oscIndex: 9, channelId: 'sineSaw' } },
    { rowSynth: 84, source: { kind: 'panel3Osc', oscIndex: 9, channelId: 'triPulse' } },
    // Osc 11 (oscIndex: 10)
    { rowSynth: 85, source: { kind: 'panel3Osc', oscIndex: 10, channelId: 'sineSaw' } },
    { rowSynth: 86, source: { kind: 'panel3Osc', oscIndex: 10, channelId: 'triPulse' } },
    // Osc 12 (oscIndex: 11)
    { rowSynth: 87, source: { kind: 'panel3Osc', oscIndex: 11, channelId: 'sineSaw' } },
    { rowSynth: 88, source: { kind: 'panel3Osc', oscIndex: 11, channelId: 'triPulse' } },

    // ─────────────────────────────────────────────────────────────────────────
    // RANDOM CONTROL VOLTAGE GENERATOR (filas 89-91)
    // ─────────────────────────────────────────────────────────────────────────
    // Placa PC-21 (D100-21 C1). Tres salidas simultáneas y sincronizadas:
    //   Fila 89: Key Pulse — pulso de 5ms, amplitud ajustable ±5V
    //   Fila 90: Voltage 1 — DC aleatorio ±2.5V, distribución uniforme
    //   Fila 91: Voltage 2 — DC aleatorio ±2.5V, independiente de V1
    //
    // Referencia: Manual Datanomics 1982, placa de control derecha
    // ─────────────────────────────────────────────────────────────────────────
    { rowSynth: 89, source: { kind: 'randomCV', output: 'key' } },
    { rowSynth: 90, source: { kind: 'randomCV', output: 'voltage1' } },
    { rowSynth: 91, source: { kind: 'randomCV', output: 'voltage2' } },

    // ─────────────────────────────────────────────────────────────────────────
    // ENVELOPE FOLLOWERS (filas 92-93) y SLEW LIMITERS (filas 94-96)
    // ─────────────────────────────────────────────────────────────────────────
    // Serigrafía: «ENVELOPE FOLLOWERS» 1-2 y «SLEW LIMITERS» 1-3, entre el
    // voltaje aleatorio y los envelope shapers. Placas PC-14 (D100-14 C1)
    // y PC-06 (D100-06 C1).
    { rowSynth: 92, source: { kind: 'envelopeFollower', index: 0 } },
    { rowSynth: 93, source: { kind: 'envelopeFollower', index: 1 } },
    { rowSynth: 94, source: { kind: 'slewLimiter', index: 0 } },
    { rowSynth: 95, source: { kind: 'slewLimiter', index: 1 } },
    { rowSynth: 96, source: { kind: 'slewLimiter', index: 2 } },

    // ─────────────────────────────────────────────────────────────────────────
    // PANEL 1 ENVELOPE SHAPERS (filas 97-99)
    // ─────────────────────────────────────────────────────────────────────────
    // 3 Envelope Shapers (CEM 3310). Salida de voltaje de envolvente (CV).
    // Rango ±5V hardware → ±1.25 normalizado (controlado por Envelope Level).
    { rowSynth: 97, source: { kind: 'envelopeShaper', index: 0, output: 'envelope' } },
    { rowSynth: 98, source: { kind: 'envelopeShaper', index: 1, output: 'envelope' } },
    { rowSynth: 99, source: { kind: 'envelopeShaper', index: 2, output: 'envelope' } },

    // ─────────────────────────────────────────────────────────────────────────
    // KEYBOARDS (filas 111-116) — Teclados duales de 5 octavas
    // ─────────────────────────────────────────────────────────────────────────
    // Cada teclado genera 3 señales DC simultáneas:
    //   Pitch:    voltaje 1V/Oct, 0 V en la nota más grave (MIDI 36) y 5 V en la más aguda
    //   Velocity: voltaje proporcional a la velocidad de pulsación
    //   Gate:     señal de puerta (envelope trigger)
    //
    // Upper Keyboard:
    //   Fila 111: Pitch
    //   Fila 112: Velocity
    //   Fila 113: Gate
    //
    // Lower Keyboard:
    //   Fila 114: Pitch
    //   Fila 115: Velocity
    //   Fila 116: Gate
    //
    // Prioridad de nota más alta. Pitch y Velocity con Sample & Hold.
    // Referencia: Manual Datanomics 1982, teclados revisión microprocesador
    // ─────────────────────────────────────────────────────────────────────────
    { rowSynth: 111, source: { kind: 'keyboardUpper', output: 'pitch' } },
    { rowSynth: 112, source: { kind: 'keyboardUpper', output: 'velocity' } },
    { rowSynth: 113, source: { kind: 'keyboardUpper', output: 'gate' } },
    { rowSynth: 114, source: { kind: 'keyboardLower', output: 'pitch' } },
    { rowSynth: 115, source: { kind: 'keyboardLower', output: 'velocity' } },
    { rowSynth: 116, source: { kind: 'keyboardLower', output: 'gate' } },

    // ─────────────────────────────────────────────────────────────────────────
    // JOYSTICKS (filas 117-120) — Fuentes de voltaje DC bipolar
    // ─────────────────────────────────────────────────────────────────────────
    // Cada joystick tiene 2 ejes (Y, X), cada eje produce ±8V DC
    // escalado por el pot de rango correspondiente.
    //
    // Joystick Left (LH):
    //   Fila 117: eje Y (vertical)
    //   Fila 118: eje X (horizontal)
    //
    // Joystick Right (RH):
    //   Fila 119: eje Y (vertical)
    //   Fila 120: eje X (horizontal)
    //
    // Referencia: Manual Datanomics 1982, PC-12 Joystick Buffer
    // ─────────────────────────────────────────────────────────────────────────
    { rowSynth: 117, source: { kind: 'joystick', side: 'left', axis: 'y' } },
    { rowSynth: 118, source: { kind: 'joystick', side: 'left', axis: 'x' } },
    { rowSynth: 119, source: { kind: 'joystick', side: 'right', axis: 'y' } },
    { rowSynth: 120, source: { kind: 'joystick', side: 'right', axis: 'x' } },

    // ─────────────────────────────────────────────────────────────────────────
    // PITCH TO VOLTAGE CONVERTER (fila 121)
    // ─────────────────────────────────────────────────────────────────────────
    // Salida de voltaje DC proporcional a la frecuencia fundamental detectada.
    // 1V/Octava, referencia 440 Hz. Placa PC-25 (D100-25 C1).
    { rowSynth: 121, source: { kind: 'pitchToVoltageConverter', output: 'voltage' } },

    // INVERTOR/BUFFER (fila 122; su entrada, la columna 65). Planos D100-15 W1/2 y C1/2
    { rowSynth: 122, source: { kind: 'invertorBuffer' } },

    // ─────────────────────────────────────────────────────────────────────────
    // DIGITAL SEQUENCER 1000 (filas 100-110)
    // ─────────────────────────────────────────────────────────────────────────
    // 6 pistas analógicas (A-F, 0-7V DC, resolución 8-bit) agrupadas en
    // 3 layers de 2 voltajes + 1 key digital cada uno.
    // Key 4 adicional (fila 109) y Clock Rate (fila 110).
    //
    // Layer 1: Voltage A, Voltage B, Key 1
    { rowSynth: 100, source: { kind: 'sequencer', output: 'voltageA' } },
    { rowSynth: 101, source: { kind: 'sequencer', output: 'voltageB' } },
    { rowSynth: 102, source: { kind: 'sequencer', output: 'key1' } },
    // Layer 2: Voltage C, Voltage D, Key 2
    { rowSynth: 103, source: { kind: 'sequencer', output: 'voltageC' } },
    { rowSynth: 104, source: { kind: 'sequencer', output: 'voltageD' } },
    { rowSynth: 105, source: { kind: 'sequencer', output: 'key2' } },
    // Layer 3: Voltage E, Voltage F, Key 3
    { rowSynth: 106, source: { kind: 'sequencer', output: 'voltageE' } },
    { rowSynth: 107, source: { kind: 'sequencer', output: 'voltageF' } },
    { rowSynth: 108, source: { kind: 'sequencer', output: 'key3' } },
    // Key 4 + Clock Rate
    { rowSynth: 109, source: { kind: 'sequencer', output: 'key4' } },
    { rowSynth: 110, source: { kind: 'sequencer', output: 'clockRate' } }
  ],

  // ─────────────────────────────────────────────────────────────────────────
  // DESTINOS DE MODULACIÓN (columnas → parámetros de módulos)
  // ─────────────────────────────────────────────────────────────────────────
  //
  // Los números colSynth son los de la SERIGRAFÍA del Synthi 100.
  // La numeración Synthi NO cuenta los huecos (columnas ocultas).
  // El mapper convierte automáticamente: Synthi # → índice físico.
  //
  // Cada columna de la matriz puede conectarse a un parámetro modulable.
  // La señal CV se suma al valor base establecido por el knob del módulo.
  //
  // ─────────────────────────────────────────────────────────────────────────
  // OSCILLATORS FREQUENCY CONTROL (columnas 30-41)
  // ─────────────────────────────────────────────────────────────────────────
  // - CV = +1 → frecuencia sube según freqCVScale (ej: +1000 Hz)
  // - CV =  0 → sin modulación (frecuencia = valor del knob)
  // - CV = -1 → frecuencia baja según freqCVScale (ej: -1000 Hz)
  //
  // El factor freqCVScale se define en panel3.config.js y puede ser distinto
  // para cada oscilador.
  //
  destinations: [
    // ─────────────────────────────────────────────────────────────────────────
    // PANEL 1 REVERBERATION MIX CV (columna 1)
    // ─────────────────────────────────────────────────────────────────────────
    { colSynth: 1, dest: { kind: 'reverbMixCV', index: 0 } },

    // ─────────────────────────────────────────────────────────────────────────
    // PANEL 1 ECHO A.D.L. (columnas 2-3: «ECHO A D L», MIX y DELAY)
    // ─────────────────────────────────────────────────────────────────────────
    { colSynth: 2, dest: { kind: 'echoMixCV', index: 0 } },
    { colSynth: 3, dest: { kind: 'echoDelayCV', index: 0 } },

    // ─────────────────────────────────────────────────────────────────────────
    // PANEL 1 ENVELOPE SHAPER PARAMETER CV (columnas 4-21)
    // ─────────────────────────────────────────────────────────────────────────
    // Cada ES tiene 6 parámetros modulables por CV:
    //   KEY, DELAY, ATTACK, DECAY, SUSTAIN, RELEASE
    // ES1: cols 4-9, ES2: cols 10-15, ES3: cols 16-21
    //
    // KEY: trigger/gate externo (equivalente al botón GATE del panel)
    // DELAY/ATTACK/DECAY/RELEASE: CV suma al valor del knob (exponencial)
    // SUSTAIN: CV suma al nivel de sustain configurado
    //
    // Envelope Shaper 1
    { colSynth: 4, dest: { kind: 'envelopeShaperKeyCV', index: 0 } },
    { colSynth: 5, dest: { kind: 'envelopeShaperDelayCV', index: 0 } },
    { colSynth: 6, dest: { kind: 'envelopeShaperAttackCV', index: 0 } },
    { colSynth: 7, dest: { kind: 'envelopeShaperDecayCV', index: 0 } },
    { colSynth: 8, dest: { kind: 'envelopeShaperSustainCV', index: 0 } },
    { colSynth: 9, dest: { kind: 'envelopeShaperReleaseCV', index: 0 } },
    // Envelope Shaper 2
    { colSynth: 10, dest: { kind: 'envelopeShaperKeyCV', index: 1 } },
    { colSynth: 11, dest: { kind: 'envelopeShaperDelayCV', index: 1 } },
    { colSynth: 12, dest: { kind: 'envelopeShaperAttackCV', index: 1 } },
    { colSynth: 13, dest: { kind: 'envelopeShaperDecayCV', index: 1 } },
    { colSynth: 14, dest: { kind: 'envelopeShaperSustainCV', index: 1 } },
    { colSynth: 15, dest: { kind: 'envelopeShaperReleaseCV', index: 1 } },
    // Envelope Shaper 3
    { colSynth: 16, dest: { kind: 'envelopeShaperKeyCV', index: 2 } },
    { colSynth: 17, dest: { kind: 'envelopeShaperDelayCV', index: 2 } },
    { colSynth: 18, dest: { kind: 'envelopeShaperAttackCV', index: 2 } },
    { colSynth: 19, dest: { kind: 'envelopeShaperDecayCV', index: 2 } },
    { colSynth: 20, dest: { kind: 'envelopeShaperSustainCV', index: 2 } },
    { colSynth: 21, dest: { kind: 'envelopeShaperReleaseCV', index: 2 } },

    // ─────────────────────────────────────────────────────────────────────────
    // PANEL 1 FILTER CUTOFF CV (columnas 22-29)
    // ─────────────────────────────────────────────────────────────────────────
    { colSynth: 22, dest: { kind: 'filterLPCutoffCV', index: 0 } },
    { colSynth: 23, dest: { kind: 'filterLPCutoffCV', index: 1 } },
    { colSynth: 24, dest: { kind: 'filterLPCutoffCV', index: 2 } },
    { colSynth: 25, dest: { kind: 'filterLPCutoffCV', index: 3 } },
    { colSynth: 26, dest: { kind: 'filterHPCutoffCV', index: 0 } },
    { colSynth: 27, dest: { kind: 'filterHPCutoffCV', index: 1 } },
    { colSynth: 28, dest: { kind: 'filterHPCutoffCV', index: 2 } },
    { colSynth: 29, dest: { kind: 'filterHPCutoffCV', index: 3 } },

    // ─────────────────────────────────────────────────────────────────────────
    // OSCILLATORS FREQUENCY CONTROL (columnas 30-41) - Synthi 100 nomenclature
    // ─────────────────────────────────────────────────────────────────────────
    { colSynth: 30, dest: { kind: 'oscFreqCV', oscIndex: 0 } },  // Osc 1 Frequency
    { colSynth: 31, dest: { kind: 'oscFreqCV', oscIndex: 1 } },  // Osc 2 Frequency
    { colSynth: 32, dest: { kind: 'oscFreqCV', oscIndex: 2 } },  // Osc 3 Frequency
    { colSynth: 33, dest: { kind: 'oscFreqCV', oscIndex: 3 } },  // Osc 4 Frequency
    { colSynth: 34, dest: { kind: 'oscFreqCV', oscIndex: 4 } },  // Osc 5 Frequency
    { colSynth: 35, dest: { kind: 'oscFreqCV', oscIndex: 5 } },  // Osc 6 Frequency
    { colSynth: 36, dest: { kind: 'oscFreqCV', oscIndex: 6 } },  // Osc 7 Frequency
    { colSynth: 37, dest: { kind: 'oscFreqCV', oscIndex: 7 } },  // Osc 8 Frequency
    { colSynth: 38, dest: { kind: 'oscFreqCV', oscIndex: 8 } },  // Osc 9 Frequency
    { colSynth: 39, dest: { kind: 'oscFreqCV', oscIndex: 9 } },  // Osc 10 Frequency
    { colSynth: 40, dest: { kind: 'oscFreqCV', oscIndex: 10 } }, // Osc 11 Frequency
    { colSynth: 41, dest: { kind: 'oscFreqCV', oscIndex: 11 } }, // Osc 12 Frequency

    // ─────────────────────────────────────────────────────────────────────────
    // VOLTAGE INPUT - CANALES DE SALIDA 1-4 (columnas 42-45)
    // ─────────────────────────────────────────────────────────────────────────
    // Estas son entradas de VOLTAJE (señal de control) que van al mismo punto
    // que las entradas de audio del Panel 5: el input del bus ANTES del VCA.
    //
    // ARQUITECTURA:
    //   Panel 5 (audio) ────────┬───→ [busInput] → [VCA] → [filtros] → salida
    //   Panel 6 (voltage) ──────┘
    //
    // CASO DE USO PRINCIPAL:
    // Permite usar el Output Channel como "slew limiter" o filtro de control:
    // 1. Conectar señal de control rápida (LFO, envelope) a esta entrada
    // 2. La señal pasa por el VCA con su filtro anti-click τ=5ms
    // 3. Usar la re-entrada POST-fader del canal (filas 75-78) como fuente suavizada
    //
    // DIFERENCIA CON outputLevelCV (columnas 46-53):
    // - Voltage Input: la señal PASA POR el canal y sale post-fader
    // - outputLevelCV: la señal MODULA la ganancia del VCA
    //
    { colSynth: 42, dest: { kind: 'outputBus', bus: 1 } }, // Voltage Input Ch 1
    { colSynth: 43, dest: { kind: 'outputBus', bus: 2 } }, // Voltage Input Ch 2
    { colSynth: 44, dest: { kind: 'outputBus', bus: 3 } }, // Voltage Input Ch 3
    { colSynth: 45, dest: { kind: 'outputBus', bus: 4 } }, // Voltage Input Ch 4

    // ─────────────────────────────────────────────────────────────────────────
    // OUTPUT LEVEL CONTROL (columnas 46-53) - Control CV del nivel de salida
    // ─────────────────────────────────────────────────────────────────────────
    // Permiten modular el nivel (gain) del VCA de los 8 canales de salida.
    // La señal CV se SUMA al voltaje del fader y controla la ganancia.
    // Útil para: tremolo, ducking, mezcla dinámica, envelope following, etc.
    //
    { colSynth: 46, dest: { kind: 'outputLevelCV', busIndex: 0 } }, // Out 1 Level
    { colSynth: 47, dest: { kind: 'outputLevelCV', busIndex: 1 } }, // Out 2 Level
    { colSynth: 48, dest: { kind: 'outputLevelCV', busIndex: 2 } }, // Out 3 Level
    { colSynth: 49, dest: { kind: 'outputLevelCV', busIndex: 3 } }, // Out 4 Level
    { colSynth: 50, dest: { kind: 'outputLevelCV', busIndex: 4 } }, // Out 5 Level
    { colSynth: 51, dest: { kind: 'outputLevelCV', busIndex: 5 } }, // Out 6 Level
    { colSynth: 52, dest: { kind: 'outputLevelCV', busIndex: 6 } }, // Out 7 Level
    { colSynth: 53, dest: { kind: 'outputLevelCV', busIndex: 7 } }, // Out 8 Level

    // ─────────────────────────────────────────────────────────────────────────
    // SLEW LIMITERS (columnas 54-59)
    // ─────────────────────────────────────────────────────────────────────────
    // Serigrafía: «SLEW LIMITERS», con «VOLTAGE INPUT» 1-3 (54-56) y «SLEW
    // CONTROL» 1-3 (57-59). Nodos I/P y C/V de la placa PC-06 (D100-06 W).
    { colSynth: 54, dest: { kind: 'slewLimiterInput', index: 0 } },
    { colSynth: 55, dest: { kind: 'slewLimiterInput', index: 1 } },
    { colSynth: 56, dest: { kind: 'slewLimiterInput', index: 2 } },
    { colSynth: 57, dest: { kind: 'slewLimiterControl', index: 0 } },
    { colSynth: 58, dest: { kind: 'slewLimiterControl', index: 1 } },
    { colSynth: 59, dest: { kind: 'slewLimiterControl', index: 2 } },

    // INVERTOR/BUFFER (columna 65: «BUFFER / INVERTOR» en la serigrafía)
    { colSynth: 65, dest: { kind: 'invertorBufferInput' } },

    // ─────────────────────────────────────────────────────────────────────────
    // OSCILLOSCOPE (columnas 63-64) - Visualización de señales de control
    // ─────────────────────────────────────────────────────────────────────────
    // Permite visualizar señales CV en el osciloscopio compartido.
    // Columna 63: entrada Y (vertical / forma de onda)
    // Columna 64: entrada X (horizontal / modo Lissajous)
    //
    { colSynth: 63, dest: { kind: 'oscilloscope', channel: 'Y' } },
    { colSynth: 64, dest: { kind: 'oscilloscope', channel: 'X' } },

    // ─────────────────────────────────────────────────────────────────────────
    // SEQUENCER VOLTAGE INPUTS (columnas 60-62)
    // ─────────────────────────────────────────────────────────────────────────
    // Entradas de voltaje al secuenciador para grabación.
    // A·C·E comparten Converter 1 (IC 6): la misma fuente se graba en A, C y E.
    // B·D·F comparten Converter 2 (IC 7): la misma fuente se graba en B, D y F.
    // Key: entrada digital compartida por las 4 keys.
    { colSynth: 60, dest: { kind: 'sequencerInput', inputType: 'voltageACE' } },
    { colSynth: 61, dest: { kind: 'sequencerInput', inputType: 'voltageBDF' } },
    { colSynth: 62, dest: { kind: 'sequencerInput', inputType: 'key' } }
  ]
};
