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

import outputChannelConfig from '../configs/modules/outputChannel.config.js';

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
// EL VCA DE LOS CANALES DE SALIDA (CEM 3330, plano D100-08 C1)
// =============================================================================
//
// El fader no lleva audio: es un mando de 10K entre 0 V (arriba) y −12 V (abajo),
// y su tensión se suma en IC9 con la de la columna de control. La ganancia la
// hace el worklet del canal; aquí, la misma curva para la cifra del rótulo y para
// el modo lineal del fader. Los números, en outputChannel.config.js.
//
// No hay corte abajo del todo: son −108 dB, y una tensión positiva por la matriz
// abre el canal con el fader abajo.

/** dB por voltio: 27 mV/V tras el divisor 36K/1K, entre los 3 mV/dB del chip. */
export const VCA_DB_PER_VOLT = outputChannelConfig.circuito.vca.dbPorVoltio;

/** Tensión del fader abajo del todo (V). */
export const VCA_FADER_MIN = -12;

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
 * La tensión del fader (V) en una posición del dial.
 * @param {number} dial - 0-10
 */
export function vcaDialToVoltage(dial) {
  return VCA_FADER_MIN * (1 - Math.max(0, Math.min(10, dial)) / 10);
}

/** La ganancia del VCA respecto al fader a tope, con una tensión de control (V). */
export function vcaVoltageToGain(voltage) {
  return 10 ** (voltage * VCA_DB_PER_VOLT / 20);
}

/** Al revés: qué tensión de fader da una ganancia. Por debajo de lo que da el fader, su tope. */
export function vcaGainToVoltage(gain) {
  if (!(gain > 0)) return VCA_FADER_MIN;
  return Math.max(VCA_FADER_MIN, Math.min(0, 20 * Math.log10(gain) / VCA_DB_PER_VOLT));
}

/**
 * La ganancia que pide el fader de la pantalla, respecto a tope.
 * @param {number} posicion - 0-10
 * @param {boolean} [lineal] - Con la respuesta lineal de Ajustes, la mitad del recorrido es la
 *   mitad de la amplitud; sin ella, la del aparato: 10,8 dB por cada unidad del dial
 */
export function faderToGain(posicion, lineal = isFaderLinearResponseEnabled()) {
  return lineal ? Math.max(0, Math.min(10, posicion)) / 10 : vcaVoltageToGain(vcaDialToVoltage(posicion));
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
