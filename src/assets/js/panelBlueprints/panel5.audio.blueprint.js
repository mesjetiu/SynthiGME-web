// ═════════════════════════════════════════════════════════════════════════════
// PANEL 5 (AUDIO) BLUEPRINT
// ═════════════════════════════════════════════════════════════════════════════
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
// NOTA SOBRE OSCILADORES
// ─────────────────────────────────────────────────────────────────────────────
//
// - Cada oscilador tiene 2 canales de salida:
//   - sineSaw: suma de Sine + Sawtooth (fila impar)
//   - triPulse: suma de Triangle + Pulse (fila par siguiente)
// - Cada oscilador ocupa 2 filas físicas consecutivas.
// - Entre grupos de osciladores hay huecos (filas ocultas) que NO cuentan.
//
// ═════════════════════════════════════════════════════════════════════════════

export default {
  schemaVersion: 1,
  panelId: 'panel-5',
  matrixId: 'audio',

  grid: {
    rows: 63,
    cols: 69,
    coordSystem: {
      rowBase: 67,
      colBase: 1
    }
  },

  ui: {
    // Caja del marco de la matriz, en px del panel (760×760), como las de
    // los módulos de los otros paneles (utils/panelBox.js). Dentro, la
    // tabla de pines se encaja sola (ui/largeMatrix.js, resizeToFit): llena
    // el ancho del marco (69 columnas de 11,296875 px) y se escala por el
    // alto (0,999 × 610 / 756 = 0,806). Resultado, medido: un pin cada
    // 9,11 px en horizontal y cada 9,67 px en vertical, a menos de 1 px del
    // centro de su casilla del dibujo. Por eso el marco es más ancho que el
    // panel (acaba en x 792): la rejilla visible, centrada, mide 628 px.
    //
    // Son los valores que daba el antiguo marco en «pasos» del cuadrado
    // (squarePercent, translateSteps, marginsSteps…), ya redondeados a
    // 1/64 px como los dejaba el navegador. Cambiar la caja mueve todos
    // los pines: no se toca (HOJA-DE-RUTA.md, «Matrices: como están»).
    box: { x: 12.71875, y: 85.578125, w: 779.65625, h: 609.640625 },

    // Pines que no existen / huecos del panel (NO cuentan en numeración Synth).
    // Para evitar ambigüedades, aquí se definen en índices físicos 0-based
    // (los que usa internamente LargeMatrix para deshabilitar botones).
    hiddenCols0: [33, 67, 68],
    hiddenRows0: [30, 31, 32]
  },

  // Fuentes (entradas al router): fila -> salida de módulo
  // Para Panel 5: 
  // - 8 amplificadores de entrada (filas 67-74)
  // - 2 generadores de ruido (filas 89-90)
  // - 9 osciladores (del panel 3), cada uno con 2 canales (filas 91-108)
  // - 8 filtros del Panel 1: 4 LP + 4 HP (filas 110-117)
  //
  // Filas impares de osciladores: sineSaw (sine + sawtooth)
  // Filas pares de osciladores: triPulse (triangle + pulse)
  sources: [
    // ─────────────────────────────────────────────────────────────────────────
    // INPUT AMPLIFIERS (filas 67-74) - 8 canales de entrada del Synthi 100
    // ─────────────────────────────────────────────────────────────────────────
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
    // como fuentes para re-ruteo (feedback, procesamiento paralelo, etc.)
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
    // EXTERNAL TREATMENT RETURNS (filas 83-86)
    // ─────────────────────────────────────────────────────────────────────────
    // Serigrafía: «EXTERNAL TREATMENT RETURNS» 1-4. Placa PC-12 (D100-12 C1,
    // la de los Input Amplifiers), cableado D100-12 W1/2: O/P NODES TO P/B.
    { rowSynth: 83, source: { kind: 'treatmentReturn', index: 0 } },
    { rowSynth: 84, source: { kind: 'treatmentReturn', index: 1 } },
    { rowSynth: 85, source: { kind: 'treatmentReturn', index: 2 } },
    { rowSynth: 86, source: { kind: 'treatmentReturn', index: 3 } },

    // ─────────────────────────────────────────────────────────────────────────
    // SEQUENCER OUTPUTS (filas 87-88)
    // ─────────────────────────────────────────────────────────────────────────
    // Fila 87: Key 4, la misma de la fila 109 del panel 6. Aquí está para el bucle:
    //          con un pin a la col 52 (Reset), la secuencia vuelve al principio.
    // Fila 88: reloj interno — con un pin a la col 51 hace avanzar el contador.
    { rowSynth: 87, source: { kind: 'sequencer', output: 'key4' } },
    { rowSynth: 88, source: { kind: 'sequencer', output: 'clock' } },

    // ─────────────────────────────────────────────────────────────────────────
    // NOISE GENERATORS (filas 89-90)
    // ─────────────────────────────────────────────────────────────────────────
    { rowSynth: 89, source: { kind: 'noiseGen', index: 0 } },
    { rowSynth: 90, source: { kind: 'noiseGen', index: 1 } },
    
    // ─────────────────────────────────────────────────────────────────────────
    // OSCILLATORS (filas 91-108)
    // ─────────────────────────────────────────────────────────────────────────
    // Osc 1
    { rowSynth: 91, source: { kind: 'panel3Osc', oscIndex: 0, channelId: 'sineSaw' } },
    { rowSynth: 92, source: { kind: 'panel3Osc', oscIndex: 0, channelId: 'triPulse' } },
    // Osc 2
    { rowSynth: 93, source: { kind: 'panel3Osc', oscIndex: 1, channelId: 'sineSaw' } },
    { rowSynth: 94, source: { kind: 'panel3Osc', oscIndex: 1, channelId: 'triPulse' } },
    // Osc 3
    { rowSynth: 95, source: { kind: 'panel3Osc', oscIndex: 2, channelId: 'sineSaw' } },
    { rowSynth: 96, source: { kind: 'panel3Osc', oscIndex: 2, channelId: 'triPulse' } },
    // Osc 4
    { rowSynth: 97, source: { kind: 'panel3Osc', oscIndex: 3, channelId: 'sineSaw' } },
    { rowSynth: 98, source: { kind: 'panel3Osc', oscIndex: 3, channelId: 'triPulse' } },
    // Osc 5
    { rowSynth: 99, source: { kind: 'panel3Osc', oscIndex: 4, channelId: 'sineSaw' } },
    { rowSynth: 100, source: { kind: 'panel3Osc', oscIndex: 4, channelId: 'triPulse' } },
    // Osc 6
    { rowSynth: 101, source: { kind: 'panel3Osc', oscIndex: 5, channelId: 'sineSaw' } },
    { rowSynth: 102, source: { kind: 'panel3Osc', oscIndex: 5, channelId: 'triPulse' } },
    // Osc 7
    { rowSynth: 103, source: { kind: 'panel3Osc', oscIndex: 6, channelId: 'sineSaw' } },
    { rowSynth: 104, source: { kind: 'panel3Osc', oscIndex: 6, channelId: 'triPulse' } },
    // Osc 8
    { rowSynth: 105, source: { kind: 'panel3Osc', oscIndex: 7, channelId: 'sineSaw' } },
    { rowSynth: 106, source: { kind: 'panel3Osc', oscIndex: 7, channelId: 'triPulse' } },
    // Osc 9
    { rowSynth: 107, source: { kind: 'panel3Osc', oscIndex: 8, channelId: 'sineSaw' } },
    { rowSynth: 108, source: { kind: 'panel3Osc', oscIndex: 8, channelId: 'triPulse' } },

    // ─────────────────────────────────────────────────────────────────────────
    // PANEL 2 OCTAVE FILTER BANK (fila 109)
    // ─────────────────────────────────────────────────────────────────────────
    { rowSynth: 109, source: { kind: 'octaveFilterBank', index: 0 } },

    // ─────────────────────────────────────────────────────────────────────────
    // PANEL 1 FILTERS (filas 110-117)
    // ─────────────────────────────────────────────────────────────────────────
    { rowSynth: 110, source: { kind: 'filterLP', index: 0 } },
    { rowSynth: 111, source: { kind: 'filterLP', index: 1 } },
    { rowSynth: 112, source: { kind: 'filterLP', index: 2 } },
    { rowSynth: 113, source: { kind: 'filterLP', index: 3 } },
    { rowSynth: 114, source: { kind: 'filterHP', index: 0 } },
    { rowSynth: 115, source: { kind: 'filterHP', index: 1 } },
    { rowSynth: 116, source: { kind: 'filterHP', index: 2 } },
    { rowSynth: 117, source: { kind: 'filterHP', index: 3 } },

    // ─────────────────────────────────────────────────────────────────────────
    // PANEL 1 ENVELOPE SHAPERS (filas 118-120)
    // ─────────────────────────────────────────────────────────────────────────
    // 3 Envelope Shapers (CEM 3310). Salida de audio post-VCA.
    // Audio entra por Signal Inputs (cols 9-11), se procesa por el VCA
    // cuya ganancia sigue la envolvente, y sale aquí.
    { rowSynth: 118, source: { kind: 'envelopeShaper', index: 0 } },
    { rowSynth: 119, source: { kind: 'envelopeShaper', index: 1 } },
    { rowSynth: 120, source: { kind: 'envelopeShaper', index: 2 } },

    // ─────────────────────────────────────────────────────────────────────────
    // PANEL 1 RING MODULATORS (filas 121-123)
    // ─────────────────────────────────────────────────────────────────────────
    // 3 moduladores de anillo (PC-05, 4214AP). Salida post-level.
    { rowSynth: 121, source: { kind: 'ringModulator', index: 0 } },
    { rowSynth: 122, source: { kind: 'ringModulator', index: 1 } },
    { rowSynth: 123, source: { kind: 'ringModulator', index: 2 } },

    // ─────────────────────────────────────────────────────────────────────────
    // PANEL 1 REVERBERATION (fila 124)
    // ─────────────────────────────────────────────────────────────────────────
    { rowSynth: 124, source: { kind: 'reverberation', index: 0 } },

    // ─────────────────────────────────────────────────────────────────────────
    // PANEL 1 ECHO A.D.L. (fila 125, «ECHO / A. D. L.» en la serigrafía)
    // ─────────────────────────────────────────────────────────────────────────
    { rowSynth: 125, source: { kind: 'echo', index: 0 } }
  ],

  // Destinos (salidas del router): columna -> destino
  // Para Panel 5, columnas 37..44 corresponden a Out 1..8.
  // Columnas 58 y 59 corresponden a las entradas del osciloscopio.
  //
  // NOTA: colSynth usa numeración directa (colSynth - 1 = índice físico).
  // Los huecos (hiddenCols0) tienen número pero están deshabilitados en la UI.
  //
  destinations: [
    // ─────────────────────────────────────────────────────────────────────────
    // PANEL 1 REVERBERATION INPUT (columna 1)
    // ─────────────────────────────────────────────────────────────────────────
    { colSynth: 1, dest: { kind: 'reverbInput', index: 0 } },

    // ─────────────────────────────────────────────────────────────────────────
    // PANEL 1 ECHO A.D.L. INPUT (columna 2, «ECHO A D L» en la serigrafía)
    // ─────────────────────────────────────────────────────────────────────────
    { colSynth: 2, dest: { kind: 'echoInput', index: 0 } },

    // ─────────────────────────────────────────────────────────────────────────
    // PANEL 1 RING MODULATOR INPUTS (columnas 3-8)
    // ─────────────────────────────────────────────────────────────────────────
    // Cada RM tiene 2 entradas (A y B) al multiplicador.
    // Placa PC-05, chip 4214AP, entrada máxima 8V p-p sin distorsión.
    { colSynth: 3, dest: { kind: 'ringModInputA', index: 0 } },
    { colSynth: 4, dest: { kind: 'ringModInputB', index: 0 } },
    { colSynth: 5, dest: { kind: 'ringModInputA', index: 1 } },
    { colSynth: 6, dest: { kind: 'ringModInputB', index: 1 } },
    { colSynth: 7, dest: { kind: 'ringModInputA', index: 2 } },
    { colSynth: 8, dest: { kind: 'ringModInputB', index: 2 } },

    // ─────────────────────────────────────────────────────────────────────────
    // PANEL 1 ENVELOPE SHAPER INPUTS (columnas 9-14)
    // ─────────────────────────────────────────────────────────────────────────
    // Signal Inputs (9-11): audio entra al VCA del envelope shaper.
    // Signal Triggers (12-14): señal de disparo/gate para iniciar la envolvente.
    // Trigger >1V (0.25 normalizado) inicia el ciclo ADSR.
    { colSynth: 9, dest: { kind: 'envelopeShaperSignalInput', index: 0 } },
    { colSynth: 10, dest: { kind: 'envelopeShaperSignalInput', index: 1 } },
    { colSynth: 11, dest: { kind: 'envelopeShaperSignalInput', index: 2 } },
    { colSynth: 12, dest: { kind: 'envelopeShaperTriggerInput', index: 0 } },
    { colSynth: 13, dest: { kind: 'envelopeShaperTriggerInput', index: 1 } },
    { colSynth: 14, dest: { kind: 'envelopeShaperTriggerInput', index: 2 } },

    // ─────────────────────────────────────────────────────────────────────────
    // PANEL 1 FILTER INPUTS (columnas 15-22)
    // ─────────────────────────────────────────────────────────────────────────
    { colSynth: 15, dest: { kind: 'filterLPInput', index: 0 } },
    { colSynth: 16, dest: { kind: 'filterLPInput', index: 1 } },
    { colSynth: 17, dest: { kind: 'filterLPInput', index: 2 } },
    { colSynth: 18, dest: { kind: 'filterLPInput', index: 3 } },
    { colSynth: 19, dest: { kind: 'filterHPInput', index: 0 } },
    { colSynth: 20, dest: { kind: 'filterHPInput', index: 1 } },
    { colSynth: 21, dest: { kind: 'filterHPInput', index: 2 } },
    { colSynth: 22, dest: { kind: 'filterHPInput', index: 3 } },

    // ─────────────────────────────────────────────────────────────────────────
    // OCTAVE FILTER BANK INPUT (columna 23)
    // ─────────────────────────────────────────────────────────────────────────
    { colSynth: 23, dest: { kind: 'octaveFilterBankInput' } },

    // ─────────────────────────────────────────────────────────────────────────
    // HARD SYNC INPUTS (columnas 24-35 → Osc 1-12 sync input)
    // ─────────────────────────────────────────────────────────────────────────
    // La señal conectada resetea la fase del oscilador en cada flanco positivo.
    // Esto permite sincronizar osciladores para crear timbres armónicos complejos.
    //
    // Conexión directa: la señal de audio pasa al input 0 del AudioWorkletNode
    // del oscilador. El worklet detecta flancos positivos y resetea this.phase = 0.
    // No se necesita GainNode intermedio porque no hay control de "sensibilidad".
    // Si en el futuro se quisiera añadir control de threshold, bastaría con
    // interponer un GainNode antes del input del worklet.
    //
    { colSynth: 24, dest: { kind: 'oscSync', oscIndex: 0 } },
    { colSynth: 25, dest: { kind: 'oscSync', oscIndex: 1 } },
    { colSynth: 26, dest: { kind: 'oscSync', oscIndex: 2 } },
    { colSynth: 27, dest: { kind: 'oscSync', oscIndex: 3 } },
    { colSynth: 28, dest: { kind: 'oscSync', oscIndex: 4 } },
    { colSynth: 29, dest: { kind: 'oscSync', oscIndex: 5 } },
    { colSynth: 30, dest: { kind: 'oscSync', oscIndex: 6 } },
    { colSynth: 31, dest: { kind: 'oscSync', oscIndex: 7 } },
    { colSynth: 32, dest: { kind: 'oscSync', oscIndex: 8 } },
    { colSynth: 33, dest: { kind: 'oscSync', oscIndex: 9 } },
    { colSynth: 34, dest: { kind: 'oscSync', oscIndex: 10 } },
    { colSynth: 35, dest: { kind: 'oscSync', oscIndex: 11 } },
    
    // ─────────────────────────────────────────────────────────────────────────
    // OUTPUT BUSES (columnas 36-43 → Out 1-8)
    // ─────────────────────────────────────────────────────────────────────────
    { colSynth: 36, dest: { kind: 'outputBus', bus: 1 } },
    { colSynth: 37, dest: { kind: 'outputBus', bus: 2 } },
    { colSynth: 38, dest: { kind: 'outputBus', bus: 3 } },
    { colSynth: 39, dest: { kind: 'outputBus', bus: 4 } },
    { colSynth: 40, dest: { kind: 'outputBus', bus: 5 } },
    { colSynth: 41, dest: { kind: 'outputBus', bus: 6 } },
    { colSynth: 42, dest: { kind: 'outputBus', bus: 7 } },
    { colSynth: 43, dest: { kind: 'outputBus', bus: 8 } },

    // ─────────────────────────────────────────────────────────────────────────
    // EXTERNAL TREATMENT SENDS (columnas 44-47)
    // ─────────────────────────────────────────────────────────────────────────
    // Serigrafía: «EXTERNAL TREATMENT SEND DEVICES» 1-4. Placas PC-10
    // (D100-10 C1), cableado D100-10 W1: NODE 1-4 (P/B).
    { colSynth: 44, dest: { kind: 'treatmentSendInput', index: 0 } },
    { colSynth: 45, dest: { kind: 'treatmentSendInput', index: 1 } },
    { colSynth: 46, dest: { kind: 'treatmentSendInput', index: 2 } },
    { colSynth: 47, dest: { kind: 'treatmentSendInput', index: 3 } },

    // ─────────────────────────────────────────────────────────────────────────
    // FREQUENCY METER (columna 56)
    // ─────────────────────────────────────────────────────────────────────────
    // Serigrafía: «FREQUENCY METER». Un tercio de la placa PC-18 de
    // convertidores lineal/TTL (D100-23 W1, «FRQ METER I/P (A)»).
    { colSynth: 56, dest: { kind: 'frequencyMeterInput' } },

    // ─────────────────────────────────────────────────────────────────────────
    // OSCILLOSCOPE (columnas 57-58)
    // ─────────────────────────────────────────────────────────────────────────
    // Y = vertical (forma de onda), X = horizontal (modo Lissajous)
    { colSynth: 57, dest: { kind: 'oscilloscope', channel: 'Y' } },
    { colSynth: 58, dest: { kind: 'oscilloscope', channel: 'X' } },

    // ─────────────────────────────────────────────────────────────────────────
    // PWM INPUTS (columnas 59-64 → Osc 1-6 pulse width modulation)
    // ─────────────────────────────────────────────────────────────────────────
    // Señal de audio conectada modula el ancho de pulso (duty cycle) del
    // oscilador destino via el AudioParam 'pulseWidth' del worklet CEM 3340.
    //
    // Basado en circuitería del Synthi 100 (Datanomics 1982):
    // - Chip CEM 3340: pin 5 controla PWM linealmente (0V→0%, 5V→100%)
    // - Nodo de suma (IC1, CA3140): Vpot × 1/12 + Vmatriz × 1
    //   · Knob Shape (0-12V) entra por R34=1.2M → ganancia 1/12
    //   · Entrada matriz entra por R2=100K → ganancia 1 (feedback R4=100K)
    // - Respuesta lineal: potenciómetro 10K LIN
    // - En extremos (0% / 100% duty cycle): señal colapsa a DC (silencio)
    // - "Thin buzz": justo antes del colapso, fundamental desaparece y solo
    //   quedan armónicos superiores (comportamiento emergente del PolyBLEP)
    //
    // Solo los 6 primeros osciladores tienen entrada PWM en la matriz de audio
    // del Synthi 100 de Cuenca (1982). La circuitería interna de los 12 es
    // idéntica (PC-02), pero solo estos 6 están cableados a la matriz.
    //
    { colSynth: 59, dest: { kind: 'oscPWM', oscIndex: 0 } },
    { colSynth: 60, dest: { kind: 'oscPWM', oscIndex: 1 } },
    { colSynth: 61, dest: { kind: 'oscPWM', oscIndex: 2 } },
    { colSynth: 62, dest: { kind: 'oscPWM', oscIndex: 3 } },
    { colSynth: 63, dest: { kind: 'oscPWM', oscIndex: 4 } },
    { colSynth: 64, dest: { kind: 'oscPWM', oscIndex: 5 } },

    // ─────────────────────────────────────────────────────────────────────────
    // PITCH TO VOLTAGE CONVERTER INPUT (columna 50)
    // ─────────────────────────────────────────────────────────────────────────
    // Entrada de audio al convertidor pitch-a-voltaje (PC-25).
    // La señal de audio se analiza para extraer la frecuencia fundamental
    // y convertirla en voltaje de control DC (1V/Oct).
    { colSynth: 50, dest: { kind: 'pitchToVoltageConverterInput' } },

    // ─────────────────────────────────────────────────────────────────────────
    // ENVELOPE FOLLOWER INPUTS (columnas 48-49, «ENVELOPE FOLLOWER» 1 y 2)
    // ─────────────────────────────────────────────────────────────────────────
    // Placa PC-14 (D100-14 C1): SIGNAL INPUT de cada seguidor de envolvente.
    { colSynth: 48, dest: { kind: 'envelopeFollowerInput', index: 0 } },
    { colSynth: 49, dest: { kind: 'envelopeFollowerInput', index: 1 } },

    // ─────────────────────────────────────────────────────────────────────────
    // SEQUENCER CONTROL INPUTS (columnas 51-55)
    // ─────────────────────────────────────────────────────────────────────────
    // Entradas de control externo al secuenciador via señales de audio.
    // Pulso >1V en cualquiera de estos inputs dispara la acción correspondiente.
    // Clock: avanza el contador un paso por cada pulso.
    // Reset/Forward/Reverse/Stop: controles de transporte remotos.
    { colSynth: 51, dest: { kind: 'sequencerControl', controlType: 'clock' } },
    { colSynth: 52, dest: { kind: 'sequencerControl', controlType: 'reset' } },
    { colSynth: 53, dest: { kind: 'sequencerControl', controlType: 'forward' } },
    { colSynth: 54, dest: { kind: 'sequencerControl', controlType: 'reverse' } },
    { colSynth: 55, dest: { kind: 'sequencerControl', controlType: 'stop' } }

    // ─────────────────────────────────────────────────────────────────────────
    // COLUMNAS RESERVADAS (65-66) - Vacías, para uso futuro configurable
    // ─────────────────────────────────────────────────────────────────────────
    // Estas columnas no están conectadas en el Synthi 100 original.
    // Se reservan para que en el futuro el usuario pueda asignarlas
    // a destinos personalizados.
  ]
};
