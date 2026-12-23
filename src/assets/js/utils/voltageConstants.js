/**
 * @fileoverview Constantes y utilidades para emulación de voltajes del Synthi 100.
 *
 * Este módulo implementa el modelo eléctrico de la versión Cuenca/Datanomics (1982)
 * del Synthi 100, basado en el sistema de suma por tierra virtual (virtual-earth summing).
 *
 * Referencias técnicas:
 * - Manual Técnico Datanomics 1982 (D100-02 C1)
 * - Manual de Radio Belgrado (Paul Pignon)
 *
 * Conceptos clave:
 * - Las señales digitales (-1 a +1) se mapean a voltajes reales (±4V = 8V p-p)
 * - La matriz usa pines con resistencias que determinan la ganancia de mezcla
 * - Cada módulo tiene una Rf (resistencia de realimentación) que define su sensibilidad
 * - Fórmula de mezcla: V_destino = Σ(V_fuente / R_pin) × Rf
 *
 * @module utils/voltageConstants
 */

// =============================================================================
// CONSTANTES GLOBALES DEL SISTEMA
// =============================================================================

/**
 * Factor de conversión digital a voltaje.
 * 1.0 digital = 4V (por tanto, rango -1 a +1 = -4V a +4V = 8V p-p)
 * Basado en la calibración de amplitud total del manual Datanomics.
 * @constant {number}
 */
export const DIGITAL_TO_VOLTAGE = 4.0;

/**
 * Voltaje pico a pico máximo del sistema (8V p-p = ±4V).
 * Este es el estándar de "amplitud total" para señales de audio.
 * @constant {number}
 */
export const MAX_VOLTAGE_PP = 8.0;

/**
 * Rango de voltaje de los potenciómetros lineales.
 * Los diales del Synthi 100 recorren de 0 a 10 (equivalente a 0-10V).
 * Usado para convertir valores normalizados (0-1) a voltaje del pot.
 * @constant {number}
 */
export const KNOB_POT_MAX_VOLTAGE = 10;

/**
 * Voltaje de alimentación del sistema analógico.
 * @constant {number}
 */
export const SUPPLY_VOLTAGE = 12.0;

// =============================================================================
// CONSTANTES DEL VCA CEM 3330 (Output Channels - Versión Cuenca 1982)
// =============================================================================
//
// En el Synthi 100 versión Cuenca/Datanomics 1982, los canales de salida utilizan
// el chip VCA CEM 3330 para control de ganancia por voltaje.
//
// El fader NO procesa audio directamente. Genera un voltaje de control (CV) que
// se suma con CV externos de la matriz antes de alimentar el VCA.
//
// Especificaciones del hardware:
// - Fader: potenciómetro lineal 10kΩ, genera 0V (posición 10) a -12V (posición 0)
// - VCA: respuesta logarítmica de 10 dB por cada voltio aplicado
// - CV externo: se suma algebraicamente (entrada desde matriz columnas 42-49)
// - Corte total: en posición 0, el fader desconecta mecánicamente (ignora CV)
// - Raíles: ±12V (saturación suave con CV > 0V, hard clip en ±12V)
//
// Referencias: Manual Técnico Datanomics 1982, plano D100-08W1
// =============================================================================

/**
 * Sensibilidad del VCA CEM 3330 en dB por Voltio.
 * El manual especifica: "una pendiente de control de 10 dB por cada 1V"
 * @constant {number}
 */
export const VCA_DB_PER_VOLT = 10;

/**
 * Voltaje del slider en posición máxima (dial = 10).
 * En esta posición, el VCA tiene ganancia unidad (0 dB).
 * @constant {number}
 */
export const VCA_SLIDER_VOLTAGE_AT_MAX = 0;  // 0V

/**
 * Voltaje del slider en posición mínima (dial = 0).
 * Teóricamente -120 dB, pero el fader desconecta mecánicamente.
 * @constant {number}
 */
export const VCA_SLIDER_VOLTAGE_AT_MIN = -12;  // -12V

/**
 * Umbral de dB donde consideramos silencio absoluto.
 * 12V × 10 dB/V = 120 dB de atenuación máxima teórica.
 * En la práctica, el fader desconecta antes de llegar a este nivel.
 * @constant {number}
 */
export const VCA_CUTOFF_DB = -120;

/**
 * Umbral de voltaje para corte total (silencio absoluto).
 * Corresponde al extremo del recorrido del fader donde desconecta.
 * @constant {number}
 */
export const VCA_CUTOFF_VOLTAGE = -12;  // -12V → silencio total

/**
 * Estándar de control de voltaje: 1 Voltio por Octava.
 * @constant {number}
 */
export const VOLTS_PER_OCTAVE = 1.0;

/**
 * Voltaje de la nota más aguda del teclado (el do de la quinta octava, MIDI 96)
 * con el Pitch a 9. La más grave (MIDI 36) da 0 V.
 * @constant {number}
 */
export const KEYBOARD_MAX_VOLTAGE = 5.0;

// =============================================================================
// EL PIN (Interconexión de Matriz)
// =============================================================================
//
// Un pin es una resistencia, y nada más. Todas las columnas (menos las dos del
// osciloscopio) acaban en la entrada inversora de un operacional: una tierra
// virtual, a 0 V pase lo que pase. Con la barra a tensión fija, la capacidad del
// cableado no se carga ni se descarga y no forma ningún paso bajo con el pin.
// Lo único que limita ahí es el condensador de realimentación, 10 pF con 100 kΩ
// en los de audio: 159 kHz.
//
// La «integración» de los transitorios que cuenta el Handbook (p. 77) es sólo la
// del osciloscopio, que es de alta impedancia, y por eso su pin es el rojo.
// module_research/matrices/comprobacion_2026-12.md

/**
 * Configuración de los diferentes tipos de pines de la matriz.
 * Cada pin contiene una resistencia que determina cuánta corriente
 * aporta a los nodos de suma de tierra virtual.
 * 
 * Basado en manuales Datanomics 1982 y Paul Pignon (Belgrado).
 * 
 * Categorías:
 * - ESTÁNDAR (Cuenca 1982): WHITE, GREY, GREEN, RED
 * - ESPECIALES (mezcla personalizada): BLUE, YELLOW, CYAN, PURPLE
 * - PROHIBIDO: ORANGE (cortocircuito - daña el equipo)
 *
 * @constant {Object}
 */
export const PIN_RESISTANCES = {
  // ─────────────────────────────────────────────────────────────────────────
  // PINES ESTÁNDAR (Cuenca/Datanomics 1982)
  // ─────────────────────────────────────────────────────────────────────────

  /**
   * Pin blanco (estándar): 100kΩ con tolerancia ±10%.
   * Uso: Parches de audio generales en matriz de señal.
   * Ganancia: 1× (unitaria con Rf=100k)
   */
  WHITE: {
    value: 100000,      // 100k Ω
    tolerance: 0.10,    // ±10%
    description: 'Standard audio patching',
    category: 'standard'
  },

  /**
   * Pin gris (precisión): 100kΩ con tolerancia ±0.5%.
   * Uso: Control de voltaje donde se requiere precisión (acordes, intervalos).
   * Ganancia: 1× (unitaria con Rf=100k)
   */
  GREY: {
    value: 100000,      // 100k Ω
    tolerance: 0.005,   // ±0.5%
    description: 'Precision CV patching (tuned intervals)',
    category: 'standard'
  },

  /**
   * Pin verde: 68kΩ.
   * Uso: dar algo más de peso a una fuente en la mezcla.
   * Ganancia: ~1.47× (100k/68k)
   */
  GREEN: {
    value: 68000,       // 68k Ω
    tolerance: 0.10,    // ±10%
    description: 'Slight boost in the mix',
    category: 'standard'
  },

  /**
   * Pin rojo (baja impedancia): 2.7kΩ.
   * Uso: Conexiones al osciloscopio para señal fuerte y nítida.
   * Ganancia: ~37× (100k/2.7k)
   */
  RED: {
    value: 2700,        // 2.7k Ω (2k7)
    tolerance: 0.10,    // ±10%
    description: 'Oscilloscope connections (strong signal)',
    category: 'standard'
  },

  // ─────────────────────────────────────────────────────────────────────────
  // PINES ESPECIALES (Mezcla personalizada - Manual técnico)
  // ─────────────────────────────────────────────────────────────────────────

  /**
   * Pin azul (Belgrado): 10kΩ.
   * Uso: alta ganancia, según Paul Pignon. El manual de 1982 no pasa de 22kΩ
   * hacia abajo en los pines de mezcla especiales.
   * Ganancia: 10× (100k/10k)
   */
  BLUE: {
    value: 10000,       // 10k Ω
    tolerance: 0.10,    // ±10%
    description: 'High gain (Belgrado legacy)',
    category: 'special'
  },

  /**
   * Pin amarillo (jumper): 22kΩ.
   * Uso: Conexiones entre matrices, boost de señal.
   * Ganancia: ~4.5× (100k/22k)
   */
  YELLOW: {
    value: 22000,       // 22k Ω
    tolerance: 0.10,    // ±10%
    description: 'Jumper connections / signal boost',
    category: 'special'
  },

  /**
   * Pin cian (muy atenuado): 250kΩ.
   * Uso: Señales muy atenuadas para mezclas sutiles.
   * Ganancia: 0.4× (100k/250k)
   */
  CYAN: {
    value: 250000,      // 250k Ω
    tolerance: 0.10,    // ±10%
    description: 'Very attenuated mixing',
    category: 'special'
  },

  /**
   * Pin púrpura (influencia mínima): 1MΩ.
   * Uso: Cuando solo se requiere influencia mínima de la fuente.
   * Ganancia: 0.1× (100k/1M)
   */
  PURPLE: {
    value: 1000000,     // 1M Ω (1 Megaohmio)
    tolerance: 0.10,    // ±10%
    description: 'Minimal influence mixing',
    category: 'special'
  },

  // ─────────────────────────────────────────────────────────────────────────
  // PIN PROHIBIDO
  // ─────────────────────────────────────────────────────────────────────────

  /**
   * Pin naranja (cortocircuito): 0Ω.
   * ⚠️ NO USAR en la versión Cuenca/Datanomics 1982.
   * Conectar 0Ω al nodo de suma de tierra virtual causa distorsión severa
   * y posibles daños físicos permanentes a los circuitos de entrada.
   */
  ORANGE: {
    value: 0,           // 0 Ω (cortocircuito)
    tolerance: 0,
    description: 'Short circuit - DO NOT USE in Cuenca version',
    category: 'forbidden',
    dangerous: true
  }
};

// =============================================================================
// RESISTENCIAS DE REALIMENTACIÓN (Rf) POR MÓDULO
// =============================================================================

/**
 * Resistencia de realimentación estándar (Rf).
 * Rf determina la ganancia en los nodos de suma de tierra virtual.
 * Con Rf = 100k y pin blanco (100k), la ganancia es unitaria (1:1).
 *
 * Valores específicos por módulo se definen en sus respectivos configs:
 * - Osciladores: panel3.config.js (100k seno/sierra, 300k pulso/triángulo)
 * - VCA dual: cuando se implemente
 *
 * @constant {number}
 */
export const STANDARD_FEEDBACK_RESISTANCE = 100000;  // 100k Ω

// =============================================================================
// LÍMITES DE VOLTAJE DE ENTRADA (Soft Clipping)
// =============================================================================

/**
 * Límite de voltaje de entrada por defecto.
 * Superar este límite causa saturación (soft clipping).
 *
 * Límites específicos por módulo se definen en sus respectivos configs:
 * - Osciladores: panel3.config.js
 * - Filtros, Ring Mod, Reverb: cuando se implementen
 *
 * Referencia de límites del hardware (para futura implementación):
 * - Input Amplifier: 20V (±10V DC)
 * - Ring Modulator: 8V p-p
 * - VCF / Octave Filter: 8V p-p
 * - Reverb: 2V p-p
 * - Envelope VCA: 3V p-p
 *
 * @constant {number}
 */
export const DEFAULT_INPUT_VOLTAGE_LIMIT = 8.0;  // 8V p-p

// =============================================================================
// NIVELES DE SALIDA POR DEFECTO
// =============================================================================

/**
 * Nivel de salida por defecto para módulos sin configuración específica.
 * Los niveles específicos de cada módulo se definen en sus respectivos
 * archivos de configuración (ej: panel3.config.js para osciladores).
 *
 * @constant {number}
 */
export const DEFAULT_OUTPUT_LEVEL = 8.0;  // 8V p-p (amplitud total)



// =============================================================================
// FUNCIONES DE CONVERSIÓN
// =============================================================================

/**
 * Convierte un valor digital normalizado (-1 a +1) a voltaje.
 *
 * @param {number} digitalValue - Valor en rango -1 a +1
 * @returns {number} Voltaje equivalente (±4V para entrada ±1)
 *
 * @example
 * digitalToVoltage(1.0)   // → 4.0V
 * digitalToVoltage(-1.0)  // → -4.0V
 * digitalToVoltage(0.5)   // → 2.0V
 */
export function digitalToVoltage(digitalValue) {
  return digitalValue * DIGITAL_TO_VOLTAGE;
}

/**
 * Convierte un voltaje a valor digital normalizado.
 *
 * @param {number} voltage - Voltaje en V
 * @returns {number} Valor normalizado (-1 a +1 para ±4V)
 *
 * @example
 * voltageToDigital(4.0)   // → 1.0
 * voltageToDigital(-4.0)  // → -1.0
 * voltageToDigital(2.0)   // → 0.5
 */
export function voltageToDigital(voltage) {
  return voltage / DIGITAL_TO_VOLTAGE;
}

/**
 * Calcula la ganancia de un pin según la fórmula de tierra virtual.
 * Ganancia = Rf / R_pin
 *
 * @param {number} rfOhms - Resistencia de realimentación del módulo destino
 * @param {number} rPinOhms - Resistencia del pin
 * @returns {number} Factor de ganancia
 *
 * @example
 * // Pin blanco (100k) con Rf estándar (100k) → ganancia 1.0
 * calculatePinGain(100000, 100000)  // → 1.0
 *
 * // Pin rojo (2.7k) con Rf estándar → ganancia ~37
 * calculatePinGain(100000, 2700)    // → 37.037
 */
export function calculatePinGain(rfOhms, rPinOhms) {
  if (rPinOhms === 0) {
    console.warn('Pin con resistencia 0 (cortocircuito) - esto puede causar problemas');
    return Infinity;
  }
  return rfOhms / rPinOhms;
}

/** Entero de 32 bits bien revuelto (final de MurmurHash3): cruces vecinos, azares sin parecido. */
function revolver(n) {
  let h = n | 0;
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
}

/**
 * Valor real de una resistencia de una tolerancia dada: siempre el mismo para la
 * misma semilla. Las de una partida se agrupan alrededor del nominal, así que el
 * reparto es normal, con la tolerancia a tres desviaciones y nada fuera de ella.
 *
 * @param {number} nominalValue - Valor nominal de la resistencia en Ω
 * @param {number} tolerance - Tolerancia como decimal (ej: 0.10 para ±10%)
 * @param {number} seed - Semilla (ej: el cruce de la matriz)
 * @returns {number} Valor de resistencia con error aplicado
 */
export function applyResistanceTolerance(nominalValue, tolerance, seed) {
  const a = revolver(seed + 0x9e3779b9);
  const u = (a + 1) / 4294967297;             // (0, 1)
  const v = revolver(a) / 4294967296;         // [0, 1)
  const normal = Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  const error = Math.max(-1, Math.min(1, normal / 3)) * tolerance;
  return nominalValue * (1 + error);
}

/**
 * Semilla del pin puesto en un cruce. Cada cruce de cada matriz tiene su pin, y
 * uno de otro color es otra resistencia: sin esto, un teclado llevado a tres
 * osciladores con tres pines se desafinaría igual en los tres.
 *
 * @param {'audio'|'control'} matriz
 * @param {number} rowSynth - Fila, con la numeración del panel
 * @param {number} colSynth - Columna, con la numeración del panel
 * @param {string} pinType - Color del pin
 * @returns {number}
 */
export function semillaDePin(matriz, rowSynth, colSynth, pinType) {
  const color = Object.keys(PIN_RESISTANCES).indexOf(pinType) + 1;
  return (((matriz === 'control' ? 1 : 0) * 16 + color) * 256 + rowSynth) * 256 + colSynth;
}

/**
 * Aplica soft clipping (saturación suave) usando función tanh.
 * Emula el comportamiento de saturación de los amplificadores operacionales.
 *
 * @param {number} voltage - Voltaje de entrada
 * @param {number} maxVoltage - Límite de voltaje donde comienza la saturación
 * @param {number} [softness=1.0] - Suavidad de la curva (1.0 = estándar)
 * @returns {number} Voltaje saturado
 *
 * @example
 * applySoftClip(4.0, 8.0)   // → ~4.0 (dentro del límite, sin cambio notable)
 * applySoftClip(10.0, 8.0)  // → ~7.6 (saturado suavemente)
 * applySoftClip(20.0, 8.0)  // → ~8.0 (casi límite)
 */
export function applySoftClip(voltage, maxVoltage, softness = 1.0) {
  // Normalizar al rango del límite
  const halfMax = maxVoltage / 2;
  const normalized = voltage / halfMax;

  // Aplicar tanh para saturación suave
  const clipped = Math.tanh(normalized * softness);

  // Escalar de vuelta al rango de voltaje
  return clipped * halfMax;
}

/**
 * Calcula el voltaje resultante en un nodo de suma de tierra virtual.
 * Implementa la fórmula: V_dest = Σ(V_fuente / R_pin) × Rf
 *
 * @param {Array<{voltage: number, resistance: number}>} sources - Fuentes conectadas
 * @param {number} rf - Resistencia de realimentación del módulo destino
 * @param {number} [inputLimit] - Límite de voltaje de entrada (aplica soft clip)
 * @returns {number} Voltaje resultante en el nodo
 *
 * @example
 * // Dos osciladores (4V cada uno) con pines blancos (100k) a módulo con Rf=100k
 * calculateVirtualEarthSum(
 *   [{voltage: 4, resistance: 100000}, {voltage: 4, resistance: 100000}],
 *   100000
 * )  // → 8V (suma lineal)
 */
export function calculateVirtualEarthSum(sources, rf, inputLimit = null) {
  // Sumar corrientes: I = V/R para cada fuente
  let totalCurrent = 0;
  for (const source of sources) {
    if (source.resistance > 0) {
      totalCurrent += source.voltage / source.resistance;
    }
  }

  // Convertir corriente a voltaje: V = I × Rf
  let resultVoltage = totalCurrent * rf;

  // Aplicar soft clipping si hay límite definido
  if (inputLimit !== null && Math.abs(resultVoltage) > inputLimit / 2) {
    resultVoltage = applySoftClip(resultVoltage, inputLimit);
  }

  return resultVoltage;
}

// =============================================================================
// EXPORTACIÓN DE CONFIGURACIÓN POR DEFECTO
// =============================================================================

/**
 * Lee un valor de emulación de voltajes desde localStorage.
 * Retorna el valor por defecto si no está configurado.
 * 
 * @param {string} key - Clave de localStorage (sin prefijo)
 * @param {boolean} defaultValue - Valor por defecto
 * @returns {boolean}
 * @private
 */
function _readVoltageSetting(key, defaultValue) {
  if (typeof localStorage === 'undefined') return defaultValue;
  const stored = localStorage.getItem(`synthigme-${key}`);
  return stored === null ? defaultValue : stored === 'true';
}

/**
 * Configuración por defecto para el sistema de voltajes.
 * Los valores se leen desde Settings (localStorage) si están disponibles.
 *
 * @constant {Object}
 */
export const VOLTAGE_DEFAULTS = {
  /** Aplicar error de tolerancia en pines (lee de Settings) */
  get applyPinTolerance() {
    return _readVoltageSetting('voltage-pin-tolerance-enabled', true);
  },

  /** Soft clipping habilitado (lee de Settings) */
  get softClipEnabled() {
    return _readVoltageSetting('voltage-soft-clip-enabled', true);
  }
};

// =============================================================================
// UTILIDADES PARA WEB AUDIO
// =============================================================================

/**
 * Calcula la ganancia completa de un pin de matriz.
 * Combina tipo de pin, tolerancia opcional y Rf del destino.
 * 
 * Esta función implementa la fórmula de tierra virtual:
 *   Ganancia = Rf / R_pin
 * 
 * Con opción de aplicar tolerancia del componente para realismo analógico.
 * 
 * @param {string} pinType - Tipo de pin ('GREY', 'WHITE', 'RED', 'GREEN')
 * @param {number} [rf=100000] - Resistencia de realimentación del destino (Ω)
 * @param {Object} [options] - Opciones adicionales
 * @param {boolean} [options.applyTolerance=false] - Aplicar tolerancia del componente
 * @param {number} [options.seed=0] - Seed para reproducibilidad de la tolerancia
 * @returns {number} Factor de ganancia para el GainNode de la conexión
 * 
 * @example
 * // Pin gris estándar (100k) a módulo con Rf=100k → ganancia 1.0
 * calculateMatrixPinGain('GREY')  // → 1.0
 * 
 * // Pin rojo (2.7k) a módulo con Rf=100k → ganancia ~37
 * calculateMatrixPinGain('RED')  // → 37.037
 * 
 * // Pin blanco con tolerancia
 * calculateMatrixPinGain('WHITE', 100000, { applyTolerance: true, seed: 42 })
 */
export function calculateMatrixPinGain(pinType, rf = STANDARD_FEEDBACK_RESISTANCE, options = {}) {
  const { applyTolerance = false, seed = 0 } = options;
  
  const pinConfig = PIN_RESISTANCES[pinType] || PIN_RESISTANCES.GREY;
  
  if (pinConfig.dangerous) {
    console.warn(`Pin tipo ${pinType} marcado como peligroso - no usar`);
    return 1.0; // Fallback seguro
  }
  
  let resistance = pinConfig.value;
  
  if (applyTolerance && pinConfig.tolerance > 0) {
    resistance = applyResistanceTolerance(resistance, pinConfig.tolerance, seed);
  }
  
  return calculatePinGain(rf, resistance);
}

/**
 * Crea una curva de saturación tanh para WaveShaperNode.
 * 
 * Emula el comportamiento de soft clipping de los amplificadores operacionales
 * del Synthi 100 cuando la señal supera los límites de entrada.
 * 
 * La curva mapea entrada [-1, +1] a salida saturada, donde valores cercanos
 * a ±inputLimit se comprimen suavemente hacia el límite.
 * 
 * @param {number} [samples=256] - Número de muestras de la curva (potencia de 2 recomendado)
 * @param {number} [inputLimit=1.0] - Límite de entrada normalizado
 *        (1.0 = señal ±1 se satura a ±1, 2.0 = señal ±2 se satura a ±2)
 * @param {number} [softness=1.0] - Factor de suavidad (menor = más agresivo)
 * @returns {Float32Array} Curva de saturación para WaveShaperNode.curve
 * 
 * @example
 * // Crear curva para limitar CV a ±2 unidades digitales (8V)
 * const curve = createSoftClipCurve(256, 2.0, 1.0);
 * waveShaperNode.curve = curve;
 */
export function createSoftClipCurve(samples = 256, inputLimit = 1.0, softness = 1.0) {
  const curve = new Float32Array(samples);
  const halfSamples = samples / 2;
  
  for (let i = 0; i < samples; i++) {
    // Mapear índice a rango -1 a +1
    const x = (i - halfSamples) / halfSamples;
    
    // Normalizar por límite de entrada y aplicar tanh
    const normalized = x / (inputLimit * softness);
    curve[i] = Math.tanh(normalized) * inputLimit;
  }
  
  return curve;
}

/**
 * Crea una curva de saturación híbrida para WaveShaperNode.
 * 
 * Emula el comportamiento de los raíles de alimentación ±12V del Synthi 100
 * (Datanomics/Cuenca 1982) con tres zonas de operación:
 * 
 * 1. ZONA LINEAL (≤ linearThreshold): Ganancia 1:1, sin distorsión
 * 2. ZONA SOFT (linearThreshold < x < softThreshold): Saturación tanh
 *    "la señal debe alterar su forma ligeramente" (Manual Datanomics)
 * 3. ZONA HARD (≥ hardLimit): Clipping duro en los raíles de alimentación
 *    "y luego recortar" (Manual Datanomics)
 * 
 * @param {number} [samples=1024] - Número de muestras (potencia de 2 recomendado)
 * @param {number} [linearThreshold=2.25] - Umbral lineal en unidades digitales (9V / 4)
 * @param {number} [softThreshold=2.875] - Umbral soft en unidades digitales (11.5V / 4)
 * @param {number} [hardLimit=3.0] - Límite duro en unidades digitales (12V / 4)
 * @param {number} [softness=2.0] - Factor de suavidad de la zona soft
 * @returns {Float32Array} Curva para WaveShaperNode.curve
 * 
 * @example
 * // Usar valores por defecto del Synthi 100
 * const curve = createHybridClipCurve(1024);
 * waveShaperNode.curve = curve;
 * 
 * @example
 * // Valores personalizados
 * const curve = createHybridClipCurve(1024, 2.25, 2.875, 3.0, 2.0);
 */
export function createHybridClipCurve(
  samples = 1024,
  linearThreshold = 2.25,   // 9V / 4 = 2.25 digital
  softThreshold = 2.875,    // 11.5V / 4 = 2.875 digital (no usado, para compatibilidad)
  hardLimit = 3.0,          // 12V / 4 = 3.0 digital
  softness = 2.0
) {
  const curve = new Float32Array(samples);
  
  // ─────────────────────────────────────────────────────────────────────────
  // WaveShaperNode mapea entrada [-1, +1] a índices [0, samples-1]
  // 
  // Para emular saturación de raíles ±12V con señales en rango Web Audio [-1,+1]:
  // - Las señales del Synthi van de -3 a +3 en unidades digitales (±12V / 4)
  // - Web Audio normaliza a [-1, +1]
  // - Por tanto, ±1 en Web Audio = ±4V en el Synthi (1/3 del rango)
  // - La zona lineal del Synthi es hasta ±9V = ±2.25 digital = ±0.75 en Web Audio
  // 
  // Pero para evitar coloración no deseada en señales normales,
  // hacemos la curva LINEAL para casi todo el rango, saturando solo muy cerca de ±1.
  // ─────────────────────────────────────────────────────────────────────────
  
  // Umbral de saturación: 95% del rango máximo
  const saturationThreshold = 0.95;
  
  for (let i = 0; i < samples; i++) {
    const t = i / (samples - 1);  // 0 a 1
    const x = 2 * t - 1;          // -1 a +1
    
    const absX = Math.abs(x);
    const sign = x >= 0 ? 1 : -1;
    
    let y;
    
    if (absX <= saturationThreshold) {
      // ─────────────────────────────────────────────────────────────────────
      // ZONA LINEAL: y = x (ganancia exactamente 1:1)
      // ─────────────────────────────────────────────────────────────────────
      y = x;
      
    } else {
      // ─────────────────────────────────────────────────────────────────────
      // ZONA SOFT: Saturación suave hacia ±1 usando tanh
      // ─────────────────────────────────────────────────────────────────────
      const excess = absX - saturationThreshold;
      const remainingRange = 1.0 - saturationThreshold;  // 0.05
      const normalizedExcess = excess / remainingRange;
      
      // tanh comprime el exceso
      const compressed = Math.tanh(softness * normalizedExcess) * remainingRange;
      
      y = sign * (saturationThreshold + compressed);
    }
    
    curve[i] = y;
  }
  
  return curve;
}

// =============================================================================
// FUNCIONES DEL VCA CEM 3330 (Output Channels)
// =============================================================================

/**
 * Convierte la posición del dial (0-10) a voltaje de control del slider.
 * 
 * El fader del Synthi 100 es un potenciómetro lineal de 10kΩ conectado
 * entre 0V y -12V. La relación es estrictamente lineal.
 * 
 * @param {number} dialPosition - Posición del dial (0 a 10)
 * @param {Object} [config] - Configuración de voltajes (desde outputChannel.config.js)
 * @param {number} [config.voltageAtMax=0] - Voltaje en posición 10
 * @param {number} [config.voltageAtMin=-12] - Voltaje en posición 0
 * @returns {number} Voltaje de control en voltios
 * 
 * @example
 * vcaDialToVoltage(10)  // → 0V (ganancia unidad)
 * vcaDialToVoltage(5)   // → -6V (-60 dB)
 * vcaDialToVoltage(0)   // → -12V (corte total)
 */
export function vcaDialToVoltage(dialPosition, config = {}) {
  const voltageAtMax = config.voltageAtMax ?? VCA_SLIDER_VOLTAGE_AT_MAX;
  const voltageAtMin = config.voltageAtMin ?? VCA_SLIDER_VOLTAGE_AT_MIN;
  
  // Clampear posición al rango válido 0-10
  const clampedPosition = Math.max(0, Math.min(10, dialPosition));
  
  // Interpolación lineal: pos=0 → voltageAtMin, pos=10 → voltageAtMax
  // voltage = voltageAtMin + (voltageAtMax - voltageAtMin) * (position / 10)
  const t = clampedPosition / 10;
  return voltageAtMin + (voltageAtMax - voltageAtMin) * t;
}

/**
 * Convierte voltaje de control sumado a ganancia lineal del VCA.
 * 
 * El VCA CEM 3330 tiene respuesta logarítmica: 10 dB por cada voltio.
 * - 0V → 0 dB (ganancia 1.0)
 * - CV negativo → atenuación
 * - CV positivo → amplificación (con saturación)
 * 
 * Comportamiento especial:
 * - ≤ -12V: Corte total (ganancia = 0), emulando el corte mecánico del fader
 * - > 0V: Saturación suave tipo tanh, emulando los raíles de alimentación
 * 
 * @param {number} voltage - Voltaje sumado (slider + CV externo) en voltios
 * @param {Object} [config] - Configuración del VCA (desde outputChannel.config.js)
 * @param {number} [config.dbPerVolt=10] - Sensibilidad del VCA
 * @param {number} [config.cutoffVoltage=-12] - Voltaje de corte total
 * @param {Object} [config.saturation] - Parámetros de saturación para CV positivo
 * @param {number} [config.saturation.linearThreshold=0] - Inicio de zona lineal (V)
 * @param {number} [config.saturation.hardLimit=3] - Límite duro (V)
 * @param {number} [config.saturation.softness=2] - Factor de suavidad de saturación
 * @returns {number} Ganancia lineal (0 a ~3 con saturación)
 * 
 * @example
 * vcaVoltageToGain(0)     // → 1.0 (0 dB, ganancia unidad)
 * vcaVoltageToGain(-6)    // → ~0.001 (-60 dB)
 * vcaVoltageToGain(-12)   // → 0 (corte total)
 * vcaVoltageToGain(2)     // → ~1.5 (amplificación saturada)
 */
export function vcaVoltageToGain(voltage, config = {}) {
  const dbPerVolt = config.dbPerVolt ?? VCA_DB_PER_VOLT;
  const cutoffVoltage = config.cutoffVoltage ?? VCA_CUTOFF_VOLTAGE;
  
  // Parámetros de saturación con defaults
  const saturation = config.saturation ?? {};
  const linearThreshold = saturation.linearThreshold ?? 0;    // 0V: empieza zona positiva
  const hardLimit = saturation.hardLimit ?? 3.0;              // +3V: hard clip
  const softness = saturation.softness ?? 2.0;
  
  // ─────────────────────────────────────────────────────────────────────────
  // ZONA DE CORTE: voltage ≤ cutoffVoltage → silencio absoluto
  // Emula el interruptor mecánico del fader en posición 0
  // ─────────────────────────────────────────────────────────────────────────
  if (voltage <= cutoffVoltage) {
    return 0;
  }
  
  // ─────────────────────────────────────────────────────────────────────────
  // ZONA NORMAL: cutoffVoltage < voltage ≤ linearThreshold
  // Conversión logarítmica estándar: ganancia = 10^(voltage × dbPerVolt / 20)
  // ─────────────────────────────────────────────────────────────────────────
  if (voltage <= linearThreshold) {
    // dB = voltage × dbPerVolt
    // ganancia = 10^(dB / 20)
    const dB = voltage * dbPerVolt;
    return Math.pow(10, dB / 20);
  }
  
  // ─────────────────────────────────────────────────────────────────────────
  // ZONA DE SATURACIÓN: voltage > linearThreshold
  // El manual advierte que a niveles altos de control positivo,
  // "la intermodulación se vuelve notable y generalmente indeseable"
  // 
  // La saturación emula dos efectos:
  // 1. Los raíles de alimentación ±12V que limitan el voltaje de control
  // 2. La distorsión de intermodulación que aparece con ganancias altas
  //
  // Aplicamos compresión progresiva: cuanto más lejos esté el voltaje de
  // linearThreshold, más se comprime hacia hardLimit.
  //
  // Usamos una fórmula que GARANTIZA compresión: el voltaje saturado siempre
  // es menor que el voltaje original para todo voltage > linearThreshold.
  // ─────────────────────────────────────────────────────────────────────────
  
  // Exceso de voltaje sobre el umbral lineal
  const excessVoltage = voltage - linearThreshold;
  
  // Ancho de la zona de saturación (máximo exceso permitido)
  const softZoneWidth = hardLimit - linearThreshold;
  
  // Ratio de compresión: qué fracción del rango soft estamos usando
  // Si voltage = hardLimit, ratio = 1
  // Si voltage → ∞, ratio → ∞
  const ratio = excessVoltage / softZoneWidth;
  
  // Aplicar compresión usando la fórmula: compressed = range × ratio / (1 + ratio × softness)
  // Esta fórmula garantiza:
  // - compressed < excessVoltage para todo ratio > 0 (siempre comprime)
  // - compressed → softZoneWidth cuando ratio → ∞ (límite asintótico)
  // - compressed ≈ excessVoltage cuando ratio es pequeño y softness ≈ 1
  //
  // Con softness = 2:
  // - ratio = 0.5: compressed = range × 0.5 / (1 + 1) = range × 0.25
  // - ratio = 1.0: compressed = range × 1 / (1 + 2) = range × 0.33
  // - ratio = 2.0: compressed = range × 2 / (1 + 4) = range × 0.4
  const compressedExcess = softZoneWidth * ratio / (1 + ratio * softness);
  
  // El voltaje saturado nunca supera hardLimit
  const saturatedVoltage = linearThreshold + compressedExcess;
  
  // Convertir voltaje saturado a ganancia
  const dB = saturatedVoltage * dbPerVolt;
  return Math.pow(10, dB / 20);
}

/**
 * Calcula la ganancia final del VCA combinando posición del dial y CV externo.
 * 
 * Esta es la función de alto nivel que combina:
 * 1. Conversión dial → voltaje del slider
 * 2. Suma con CV externo
 * 3. Conversión voltaje sumado → ganancia
 * 4. Lógica especial de corte total en posición 0
 * 
 * @param {number} dialPosition - Posición del dial (0-10)
 * @param {number} [externalCV=0] - CV externo en voltios (desde matriz)
 * @param {Object} [config] - Configuración completa del VCA
 * @returns {number} Ganancia lineal final
 * 
 * @example
 * // Solo fader, sin CV externo
 * vcaCalculateGain(10)    // → 1.0 (ganancia unidad)
 * vcaCalculateGain(5)     // → ~0.001 (-60 dB)
 * vcaCalculateGain(0)     // → 0 (corte total)
 * 
 * // Fader a mitad + CV externo de +3V (boost)
 * vcaCalculateGain(5, 3)  // → ~0.03 (-30 dB en vez de -60 dB)
 * 
 * // Fader a 0 + CV externo positivo → sigue siendo 0 (corte mecánico)
 * vcaCalculateGain(0, 5)  // → 0 (el corte mecánico ignora CV)
 */
export function vcaCalculateGain(dialPosition, externalCV = 0, config = {}) {
  // ─────────────────────────────────────────────────────────────────────────
  // CASO ESPECIAL: Posición 0 = corte mecánico total
  // El fader físicamente desconecta la señal, ignorando cualquier CV externo
  // ─────────────────────────────────────────────────────────────────────────
  if (dialPosition <= 0) {
    return 0;
  }
  
  // Convertir posición del dial a voltaje del slider
  const sliderVoltage = vcaDialToVoltage(dialPosition, config);
  
  // Sumar CV externo (ya debe venir en voltios desde la matriz)
  const totalVoltage = sliderVoltage + externalCV;
  
  // Convertir voltaje sumado a ganancia
  return vcaVoltageToGain(totalVoltage, config);
}

// =============================================================================
// FUNCIONES DE RESPUESTA LINEAL DE FADERS (UI)
// =============================================================================

/**
 * Convierte la posición del slider UI a dial equivalente para respuesta lineal.
 * 
 * En modo lineal, queremos que el slider controle la ganancia de forma directa:
 * - Slider 50% (valor 5) → ganancia 50% → requiere dial ~9.5
 * - Slider 10% (valor 1) → ganancia 10% → requiere dial ~8.3
 * 
 * Esta función calcula el dial que produciría la ganancia deseada SIN CV externo.
 * El CV externo se sigue aplicando después con la curva logarítmica normal.
 * 
 * Matemática inversa:
 * - Ganancia deseada = slider/10
 * - ganancia = 10^(voltage × 10 / 20) = 10^(voltage / 2)
 * - voltage = 2 × log10(ganancia)
 * - dial = (voltage - (-12)) / 1.2 = (voltage + 12) / 1.2
 * 
 * @param {number} sliderValue - Posición del slider UI (0-10)
 * @returns {number} Dial equivalente (0-10) que produciría esa ganancia
 * 
 * @example
 * sliderToDialLinear(10)  // → 10 (ganancia 1.0)
 * sliderToDialLinear(5)   // → ~9.5 (ganancia 0.5)
 * sliderToDialLinear(1)   // → ~8.3 (ganancia 0.1)
 * sliderToDialLinear(0)   // → 0 (corte)
 */
export function sliderToDialLinear(sliderValue) {
  // Caso especial: corte total
  if (sliderValue <= 0) return 0;
  // Caso especial: máximo
  if (sliderValue >= 10) return 10;
  
  // Ganancia deseada: slider/10
  const gainDesired = sliderValue / 10;
  
  // Inversa de la curva 10 dB/V:
  // voltage = 2 × log10(ganancia)
  const voltage = 2 * Math.log10(gainDesired);
  
  // Convertir voltage a dial: dial = (voltage + 12) / 1.2
  const dial = (voltage + 12) / 1.2;
  
  // Clampear a rango válido
  return Math.max(0, Math.min(10, dial));
}

/**
 * Calcula la ganancia del VCA con respuesta lineal del slider UI.
 * 
 * Esta función es un wrapper que:
 * 1. Convierte el slider UI a un dial equivalente (para respuesta lineal)
 * 2. Aplica vcaCalculateGain() normalmente con ese dial
 * 
 * El CV externo sigue funcionando exactamente igual que en modo logarítmico,
 * con la curva 10 dB/V del VCA CEM 3330. Solo cambia cómo el slider UI
 * se traduce a posición del dial.
 * 
 * @param {number} sliderValue - Posición del slider UI (0-10)
 * @param {number} [externalCV=0] - CV externo en voltios (desde matriz)
 * @param {Object} [config] - Configuración del VCA
 * @returns {number} Ganancia lineal final
 * 
 * @example
 * vcaCalculateGainLinear(10)   // → 1.0
 * vcaCalculateGainLinear(5)    // → ~0.5 (en vez de ~0.001 del modo logarítmico)
 * vcaCalculateGainLinear(0)    // → 0 (corte total)
 * vcaCalculateGainLinear(5, 3) // → ~1.0 (CV aplica boost sobre ganancia 0.5)
 */
export function vcaCalculateGainLinear(sliderValue, externalCV = 0, config = {}) {
  // Convertir slider UI a dial equivalente
  const dialEquivalent = sliderToDialLinear(sliderValue);
  
  // Usar vcaCalculateGain normal con el dial equivalente
  // Esto mantiene el CV funcionando exactamente igual
  return vcaCalculateGain(dialEquivalent, externalCV, config);
}

/**
 * Verifica si la respuesta lineal de faders está activada.
 * Lee directamente de localStorage.
 * 
 * @returns {boolean} true si está en modo lineal, false si logarítmico
 */
export function isFaderLinearResponseEnabled() {
  if (typeof localStorage === 'undefined') return true; // Default: lineal
  const saved = localStorage.getItem('synthigme-fader-linear-response');
  return saved === null ? true : saved === 'true';
}
