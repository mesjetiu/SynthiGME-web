/**
 * Utilidades compartidas para tooltips de controles (knobs, sliders, etc.)
 * 
 * Proporciona:
 * - Helpers para verificar preferencias de tooltips
 * - Conversión de ganancia a dB
 * - Formateo consistente de valores técnicos
 * 
 * @module utils/tooltipUtils
 */

import { hercios, tensionesDeKey } from './aleatorioD100.js';
import { STORAGE_KEYS } from './constants.js';
import { leerSiNo } from './almacen.js';
import { clamp } from './math.js';
import { t } from '../i18n/index.js';
import pitchToVoltageConverterConfig from '../configs/modules/pitchToVoltageConverter.config.js';
import sequencerConfig from '../configs/modules/sequencer.config.js';
import { dialToLogGain } from './audioConversions.js';
import { vcaGainToVoltage } from './voltageConstants.js';
import {
  picoDeEnvolvente, tiempoDeAttack, tiempoDeCaida, tiempoDeDelay, voltiosDeDelay, voltiosDeMando, voltiosDeSustain
} from './envolventeD100.js';
import { gananciasDeMezcla, voltiosDeMix } from './reverbD100.js';
import { haciaLaOscilacion, polo, voltiosDeFrecuencia } from './filtroD100.js';

// ─────────────────────────────────────────────────────────────────────────────
// HELPERS DE PREFERENCIAS
// ─────────────────────────────────────────────────────────────────────────────

const K = STORAGE_KEYS;
/** Los que hacen falta ahora mismo aunque estén quitados. Solo aquí: lo guardado en Ajustes no se toca. */
const prestados = new Set();
const conRotulos = (clave, deFabrica = true) => prestados.has(clave) || (leerSiNo(K.TOOLTIPS, true) && leerSiNo(clave, deFabrica));

/** Lo que se dice en `synth:settingChanged` al tocar cada interruptor de Ajustes, y qué préstamos acaba: el general, todos. */
const AL_TOCAR = {
  tooltips: [K.TOOLTIP_SHOW_POSITION, K.TOOLTIP_SHOW_VOLTAGE, K.TOOLTIP_SHOW_AUDIO_VALUES, K.TOOLTIP_DRAWINGS, K.TOOLTIP_CABLES],
  tooltipShowPosition: [K.TOOLTIP_SHOW_POSITION],
  tooltipShowVoltage: [K.TOOLTIP_SHOW_VOLTAGE],
  tooltipShowAudioValues: [K.TOOLTIP_SHOW_AUDIO_VALUES],
  tooltipDrawings: [K.TOOLTIP_DRAWINGS],
  tooltipCables: [K.TOOLTIP_CABLES]
};
const alTocarAjustes = (e) => AL_TOCAR[e.detail?.key]?.forEach(clave => prestados.delete(clave));
const rehacerRotulos = () => document.dispatchEvent(new CustomEvent('synth:settingChanged', { detail: { key: 'tooltipsPrestados' } }));

/**
 * Enciende unos rótulos mientras hacen falta (un tutorial), por encima de lo que haya en Ajustes. Si entretanto se toca allí
 * su interruptor, manda lo que se toque.
 * @param {string[]} claves de STORAGE_KEYS
 * @returns {() => void} para dejarlos como estén en Ajustes
 */
export function prestarRotulos(claves) {
  claves.forEach(clave => prestados.add(clave));
  // En captura: antes que quien rehace los rótulos que están a la vista
  window.addEventListener('synth:settingChanged', alTocarAjustes, true);
  rehacerRotulos();
  return () => {
    window.removeEventListener('synth:settingChanged', alTocarAjustes, true);
    prestados.clear();
    rehacerRotulos();
  };
}

/** ¿Se enseña lo que marca el mando (la cifra de 0 a 10, o la posición)? */
export const showPositionTooltip = () => conRotulos(K.TOOLTIP_SHOW_POSITION);

/** ¿Se enseña el dibujo de lo que hace? */
export const showDrawingTooltip = () => conRotulos(K.TOOLTIP_DRAWINGS);

/** ¿Se enseña lo que hacen los cables? Va en el dibujo y en las cifras: solo, no enseña nada. Apagado de fábrica: en un móvil no está claro que no corte el sonido. */
export const showCablesTooltip = () => conRotulos(K.TOOLTIP_CABLES, false);

/** ¿Hay algo que enseñar? El nombre del mando va con cualquiera de los otros cuatro. */
export const hayRotulos = () => showPositionTooltip() || showVoltageTooltip() || showAudioTooltip() || showDrawingTooltip();

/**
 * Lo que dice un rótulo con lo que hay puesto en Ajustes.
 * @param {string|null} nombre del mando, si el rótulo lo lleva
 * @param {string} marca su posición
 * @param {string|null} [info] voltios, hercios…, ya elegidos por quien los da
 * @returns {{ principal: string, info: string }|null} null si no queda nada que decir
 */
export function lineasDelRotulo(nombre, marca, info = null) {
  if (!hayRotulos()) return null;
  const principal = (showPositionTooltip() ? (nombre ? `${nombre}: ${marca}` : marca) : nombre) || '';
  return principal || info ? { principal, info: info || '' } : null;
}

/** Esas líneas, para el `innerHTML` de un `.knob-tooltip`. */
export function htmlDelRotulo(lineas) {
  if (!lineas) return '';
  const { principal, info } = lineas;
  if (!info) return principal;
  return (principal ? `<div class="knob-tooltip__main">${principal}</div>` : '') + `<div class="knob-tooltip__info">${info}</div>`;
}

/**
 * Verifica si se deben mostrar valores eléctricos (V, Vp-p, Ω) en tooltips.
 * Se lee en cada llamada para reflejar cambios en tiempo real.
 * @returns {boolean}
 */
export function showVoltageTooltip() {
  return conRotulos(K.TOOLTIP_SHOW_VOLTAGE);
}

/**
 * Verifica si se deben mostrar valores de audio (frecuencia, ganancia, dB) en tooltips.
 * Se lee en cada llamada para reflejar cambios en tiempo real.
 * @returns {boolean}
 */
export function showAudioTooltip() {
  return conRotulos(K.TOOLTIP_SHOW_AUDIO_VALUES);
}

// ─────────────────────────────────────────────────────────────────────────────
// CONVERSIONES DE GANANCIA
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Convierte ganancia lineal a decibelios (dB).
 * 
 * @param {number} gain - Ganancia lineal (0 = silencio, 1 = 0dB)
 * @returns {string} Valor formateado con unidad, "-∞ dB" para ganancia ≤ 0
 * 
 * @example
 * gainToDb(1.0)    // "0.0 dB"
 * gainToDb(0.5)    // "-6.0 dB"
 * gainToDb(0.1)    // "-20.0 dB"
 * gainToDb(0)      // "-∞ dB"
 */
export function gainToDb(gain) {
  if (gain <= 0) {
    return '-∞ dB';
  }
  const dB = 20 * Math.log10(gain);
  return `${dB.toFixed(1)} dB`;
}

/**
 * Formatea ganancia lineal para display.
 * 
 * @param {number} gain - Ganancia lineal
 * @returns {string} Valor formateado (ej: "×0.50")
 */
export function formatGain(gain) {
  return `×${gain.toFixed(2)}`;
}

/**
 * Formatea voltaje para display.
 * 
 * @param {number} voltage - Voltaje en voltios
 * @param {number} [decimals=1] - Número de decimales
 * @returns {string} Valor formateado con unidad (ej: "-6.0 V")
 */
export function formatVoltage(voltage, decimals = 1) {
  return `${voltage.toFixed(decimals)} V`;
}

export function formatFrequencyHz(hz) {
  if (hz >= 1000) {
    const scaled = hz >= 10000 ? (hz / 1000).toFixed(1) : (hz / 1000).toFixed(2);
    return `${Number(scaled)} kHz`;
  }
  return `${Math.round(hz)} Hz`;
}

// ─────────────────────────────────────────────────────────────────────────────
// GENERADORES DE TOOLTIPS
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Genera la información técnica para tooltips de niveles de señal.
 * Muestra Vp-p (si showVoltage), ganancia y dB (si showAudio).
 * 
 * @param {number} maxVpp - Voltaje pico a pico máximo de la señal
 * @returns {function(number, number): string|null} Función getTooltipInfo
 * 
 * @example
 * const getInfo = getLevelTooltipInfo(8.0);
 * getInfo(0.5, 5.0);  // "4.00 Vp-p · ×0.50 · -6.0 dB"
 */
export function getLevelTooltipInfo(maxVpp) {
  return (value, scaleValue) => {
    const parts = [];
    
    if (showVoltageTooltip()) {
      const vpp = (value * maxVpp).toFixed(2);
      parts.push(`${vpp} Vp-p`);
    }
    
    if (showAudioTooltip()) {
      parts.push(formatGain(value));
      parts.push(gainToDb(value));
    }
    
    return parts.length > 0 ? parts.join(' · ') : null;
  };
}

/**
 * Rótulo de Frequency de un filtro: la frecuencia de sus polos y los voltios del mando.
 * @param {Object} banco - filterConfig.lowPass o filterConfig.highPass
 * @returns {function(number): string|null}
 */
export function getFilterFrequencyTooltipInfo(banco) {
  return (dialValue) => {
    const dial = clamp(dialValue, 0, 10);
    const parts = [];
    if (showAudioTooltip()) parts.push(`fc ≈ ${formatFrequencyHz(polo(banco, dial))}`);
    if (showVoltageTooltip()) parts.push(formatVoltage(voltiosDeFrecuencia(dial), 1));
    return parts.length > 0 ? parts.join(' · ') : null;
  };
}

/**
 * Rótulo de Response de un filtro: cuánto le falta para oscilar (100 %), y desde ahí, que ya oscila.
 * @param {Object} banco - filterConfig.lowPass o filterConfig.highPass
 * @returns {function(number): string|null}
 */
export function getFilterResponseTooltipInfo(banco) {
  return (dialValue) => {
    if (!showAudioTooltip()) return null;
    const cuanto = haciaLaOscilacion(banco, clamp(dialValue, 0, 10));
    return cuanto < 1 ? `Q ${Math.round(cuanto * 100)} %` : 'self-osc';
  };
}

/**
 * Rótulo de Level de un filtro (10K LOG): la ganancia en la banda de paso, sin resonancia.
 */
export const getFilterLevelTooltipInfo = getEnvelopeShaperSignalLevelTooltipInfo;

/**
 * Lo que dice el rótulo de los faders de salida: la tensión que mandan, la ganancia y los dB.
 *
 * @param {function(number): number} faderToGain - De la posición (0-10) a la ganancia, según el modo
 * @returns {function(number): string|null}
 */
export function getFaderTooltipInfo(faderToGain) {
  return (posicion) => {
    const gain = faderToGain(posicion);
    const parts = [];
    if (showVoltageTooltip()) parts.push(formatVoltage(vcaGainToVoltage(gain)));
    if (showAudioTooltip()) parts.push(formatGain(gain), gainToDb(gain));
    return parts.length > 0 ? parts.join(' · ') : null;
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// TOOLTIPS PARA NOISE GENERATOR
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Tooltip del mando COLOUR de los ruidos: la misma red que el filtro de los canales de salida, de
 * paso bajo (−3 dB hacia 700 Hz) a paso alto (−3 dB hacia 1 kHz).
 *
 * @returns {function(number, number): string|null} Función getTooltipInfo
 */
export function getNoiseColourTooltipInfo() {
  return (dialValue) => {
    if (!showAudioTooltip()) return null;
    const giro = dialValue / 5 - 1;
    if (Math.abs(giro) < 0.02) return 'White noise';
    return `${giro < 0 ? 'LP' : 'HP'} ${Math.round(Math.abs(giro) * 100)}%`;
  };
}

/**
 * Genera información para tooltip del knob LEVEL del noise generator.
 * Muestra Vp-p, ganancia LOG y dB.
 * 
 * La ganancia se calcula con la curva LOG del pot real:
 *   gain = (B^(dial/max) - 1) / (B - 1)
 * 
 * @param {number} maxVpp - Voltaje pico a pico (±3σ) con el mando a tope
 * @param {number} logBase - Base de la curva logarítmica (100 para audio taper)
 * @returns {function(number, number): string|null} Función getTooltipInfo
 */
export function getNoiseLevelTooltipInfo(maxVpp, logBase) {
  return (dialValue, scaleValue) => {
    const parts = [];
    
    // Calcular ganancia LOG
    let gain;
    if (dialValue <= 0) {
      gain = 0;
    } else {
      const normalized = dialValue / 10;
      gain = (Math.pow(logBase, normalized) - 1) / (logBase - 1);
    }
    
    if (showVoltageTooltip()) {
      const vpp = (gain * maxVpp).toFixed(2);
      parts.push(`${vpp} Vp-p`);
    }
    
    if (showAudioTooltip()) {
      parts.push(formatGain(gain));
      parts.push(gainToDb(gain));
    }
    
    return parts.length > 0 ? parts.join(' · ') : null;
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// RANDOM CONTROL VOLTAGE GENERATOR
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Tooltip del mando MEAN: disparos por segundo, lo que dura cada uno y la tensión del cursor.
 *
 * @param {Object} reloj - randomVoltageConfig.circuito.reloj
 * @returns {function(number, number): string|null} Función getTooltipInfo
 */
export function getRandomCVMeanTooltipInfo(reloj) {
  return (dialValue) => {
    const parts = [];
    if (showAudioTooltip()) {
      const freq = hercios(reloj, dialValue);
      const period = 1 / freq;
      parts.push(`${freq.toFixed(1)} Hz`);
      parts.push(period >= 1 ? `${period.toFixed(1)} s` : `${(period * 1000).toFixed(0)} ms`);
    }
    if (showVoltageTooltip()) {
      const voltage = dialValue * 2.4;
      parts.push(`${voltage >= 0 ? '+' : ''}${voltage.toFixed(1)}V`);
    }
    return parts.length > 0 ? parts.join(' · ') : null;
  };
}

/**
 * Genera información para tooltip del knob VARIANCE del Random CV Generator.
 * Muestra el porcentaje de varianza y una descripción textual.
 *
 * Mapeo lineal: dial -5 → 0% (constante), dial +5 → 100% (máxima irregularidad)
 *
 * @returns {function(number, number): string|null} Función getTooltipInfo
 */
export function getRandomCVVarianceTooltipInfo() {
  return (dialValue) => {
    if (!showAudioTooltip()) return null;
    
    const pct = ((dialValue + 5) / 10) * 100;
    
    if (pct <= 0) {
      return t('knob.tooltip.constant');
    } else if (pct < 25) {
      return `${pct.toFixed(0)}% · ${t('knob.tooltip.stable')}`;
    } else if (pct < 75) {
      return `${pct.toFixed(0)}% · ${t('knob.tooltip.moderate')}`;
    } else {
      return `${pct.toFixed(0)}% · ${t('knob.tooltip.maximum')}`;
    }
  };
}

/**
 * Genera información para tooltip de los knobs VOLTAGE 1 / VOLTAGE 2 del Random CV.
 * Muestra voltaje pico (±V), ganancia y dB.
 *
 * Usa curva LOG idéntica a la del potenciómetro 10K logarítmico (D100-21 W1).
 * Voltaje máximo de salida: ±2.5V (5V pico a pico).
 *
 * @param {number} [maxVoltage=2.5] - Voltaje pico máximo (±V)
 * @param {number} [logBase=100] - Base de la curva logarítmica
 * @returns {function(number, number): string|null} Función getTooltipInfo
 */
export function getRandomCVVoltageLevelTooltipInfo(maxVoltage = 2.5, logBase = 100) {
  return (dialValue) => {
    const parts = [];
    
    // Calcular ganancia LOG (misma curva que noise level)
    let gain;
    if (dialValue <= 0) {
      gain = 0;
    } else {
      const normalized = dialValue / 10;
      gain = (Math.pow(logBase, normalized) - 1) / (logBase - 1);
    }
    
    if (showVoltageTooltip()) {
      const vpeak = (gain * maxVoltage).toFixed(2);
      parts.push(`±${vpeak}V`);
    }
    
    if (showAudioTooltip()) {
      parts.push(formatGain(gain));
      parts.push(gainToDb(gain));
    }
    
    return parts.length > 0 ? parts.join(' · ') : null;
  };
}

/**
 * Tooltip del mando KEY: de la tensión en reposo a la punta del pulso, y lo que dura.
 *
 * @param {Object} key - randomVoltageConfig.circuito.key
 * @returns {function(number, number): string|null} Función getTooltipInfo
 */
export function getRandomCVKeyTooltipInfo(key) {
  return (dialValue) => {
    if (!showVoltageTooltip() && !showAudioTooltip()) return null;
    if (Math.abs(dialValue) < 0.05) return t('knob.tooltip.noPulse');
    const conSigno = (v) => `${v > 0 ? '+' : ''}${v.toFixed(1)}V`;
    const { reposo, pulso } = tensionesDeKey(key, dialValue);
    return `${conSigno(reposo)} → ${conSigno(pulso)} · ${(key.dura * 1000).toFixed(1)} ms`;
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// KEYBOARD TOOLTIPS
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Tooltip para el knob Pitch Spread del teclado.
 *
 * Muestra:
 * - V/Oct a la posición actual del dial (a spread=9 → 1.00 V/Oct)
 * - Span total sobre 5 octavas (a spread=9 → 5.00V)
 *
 * @param {number} [spreadUnity=9] - Valor del dial que da 1V/Oct
 * @param {number} [octaves=5] - Número de octavas del teclado
 * @returns {function(number, number): string|null}
 */
export function getKeyboardPitchSpreadTooltipInfo(spreadUnity = 9, octaves = 5) {
  return (_value, scaleValue) => {
    const parts = [];

    // V/Oct
    const vPerOct = spreadUnity > 0 ? scaleValue / spreadUnity : 0;

    if (showVoltageTooltip()) {
      parts.push(`${vPerOct.toFixed(3)} V/Oct`);
      const span = vPerOct * octaves;
      parts.push(`${span.toFixed(2)}V span`);
    }

    if (showAudioTooltip()) {
      const centsPerSemitone = (vPerOct * 1200) / 12;
      parts.push(`${centsPerSemitone.toFixed(0)} cents/st`);
    }

    return parts.length > 0 ? parts.join(' · ') : null;
  };
}

/**
 * Tooltip para el knob Key Velocity del teclado.
 *
 * Muestra los dos extremos, de la tecla más lenta a la más rápida: la
 * pulsación es bipolar (manual técnico de 1982, plano D100-07 C1).
 * A dial=0 muestra "Sin efecto".
 *
 * @returns {function(number, number): string|null}
 */
export function getKeyboardVelocityTooltipInfo() {
  return (_value, scaleValue) => {
    if (!showVoltageTooltip() && !showAudioTooltip()) return null;

    if (Math.abs(scaleValue) < 0.05) {
      return t('knob.tooltip.noEffect');
    }

    const parts = [];

    if (showVoltageTooltip()) {
      const conSigno = (v) => `${v > 0 ? '+' : '−'}${Math.abs(v).toFixed(1)}`;
      parts.push(`${conSigno(-scaleValue)}…${conSigno(scaleValue)}V`);
    }

    if (showAudioTooltip()) {
      const digital = Math.abs(scaleValue) / 4; // DIGITAL_TO_VOLTAGE
      parts.push(`±${digital.toFixed(2)} dig`);
    }

    return parts.length > 0 ? parts.join(' · ') : null;
  };
}

/**
 * Tooltip para el knob Env. Control (gate level) del teclado.
 *
 * Muestra el voltaje del pulso gate: directo del dial.
 * A dial=0 muestra "Sin gate".
 *
 * @returns {function(number, number): string|null}
 */
export function getKeyboardGateTooltipInfo() {
  return (_value, scaleValue) => {
    if (!showVoltageTooltip() && !showAudioTooltip()) return null;

    if (Math.abs(scaleValue) < 0.05) {
      return t('knob.tooltip.noGate');
    }

    const parts = [];

    if (showVoltageTooltip()) {
      const sign = scaleValue > 0 ? '+' : '';
      parts.push(`Gate ${sign}${scaleValue.toFixed(1)}V`);
    }

    if (showAudioTooltip()) {
      const digital = scaleValue / 4; // DIGITAL_TO_VOLTAGE
      parts.push(`${digital.toFixed(2)} dig`);
    }

    return parts.length > 0 ? parts.join(' · ') : null;
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// REVERB TOOLTIPS
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Rótulo de Mix de la reverb: cuánto abre la directa y cuánto los muelles, y los voltios del cursor.
 * @returns {function(number): string|null}
 */
export function getReverbMixTooltipInfo() {
  const plena = gananciasDeMezcla(voltiosDeMix(0)).directa;
  const db = (ganancia) => (ganancia > 0 ? `${(20 * Math.log10(ganancia / plena)).toFixed(0)} dB` : 'off');
  return (dialValue) => {
    const voltios = voltiosDeMix(clamp(dialValue, 0, 10));
    const parts = [];
    if (showAudioTooltip()) {
      const { directa, muelle } = gananciasDeMezcla(voltios);
      parts.push(`dry ${db(directa)} · wet ${db(muelle)}`);
    }
    if (showVoltageTooltip()) parts.push(conSigno(voltios));
    return parts.length > 0 ? parts.join(' · ') : null;
  };
}

/** Rótulo de Level de la reverb (10K LOG): la ganancia de la directa, plena, de la matriz a la salida. */
export const getReverbLevelTooltipInfo = getEnvelopeShaperSignalLevelTooltipInfo;

// ─────────────────────────────────────────────────────────────────────────────
// ECHO A.D.L. TOOLTIPS
// ─────────────────────────────────────────────────────────────────────────────
//
// Las cuentas son las del plano D100-09 (ver configs/modules/echo.config.js);
// el worklet hace las mismas y un test comprueba que coinciden.

const ECHO_PLANO = {
  stages: 4096,
  vcoMinHz: 3589,
  vcoSpanHz: 80749,
  supplyV: 12,
  diodeV: 0.6,
  opampSwingV: 11,
  feedbackMaxGain: 100 / 82,
  potLogBase: 100,
  // OTA 3080 del Mix
  otaDivider: 1 / 34,
  otaLoadOhm: 50200,
  otaFeedbackDivider: 1 / 101,
  otaAbcOhm: 820000,
  otaAbcOffsetV: 11.4,
  thermalV: 0.02585,
  mixOpampMinV: -11.9,
  mixOpampMaxV: 10.5
};

function echoLogTaper(dial) {
  if (dial <= 0) return 0;
  const n = clamp(dial, 0, 10) / 10;
  return (Math.pow(ECHO_PLANO.potLogBase, n) - 1) / (ECHO_PLANO.potLogBase - 1);
}

/**
 * Reloj del BBD (Hz) y retardo (s) para un dial de Delay, sin CV.
 * @param {number} dial - 0 a 10
 * @returns {{clockHz: number, delayS: number}}
 */
export function echoDelayForDial(dial) {
  const p = ECHO_PLANO;
  const ic10 = Math.min(p.opampSwingV, p.supplyV * (1 - clamp(dial, 0, 10) / 10));
  const vin = Math.max(0, ic10 - p.diodeV);
  const clockHz = p.vcoMinHz + p.vcoSpanHz * vin / p.supplyV;
  return { clockHz, delayS: p.stages / (2 * clockHz) };
}

/**
 * Ganancia del eco frente a la directa para un dial de Mix, sin CV.
 * @param {number} dial - 0 a 10
 * @returns {number}
 */
export function echoMixGainForDial(dial) {
  const p = ECHO_PLANO;
  const ic5 = clamp(-12 + 24 * echoLogTaper(dial), p.mixOpampMinV, p.mixOpampMaxV);
  const iabc = Math.max(0, ic5 + p.otaAbcOffsetV) / p.otaAbcOhm;
  const a = iabc / (2 * p.thermalV) * p.otaLoadOhm;
  return p.otaDivider * a / (1 + a * p.otaFeedbackDivider);
}

/**
 * Tooltip del Delay del eco: retardo y ancho de banda del BBD (la mitad del
 * reloj, y nunca más de los ~5,5 kHz de sus filtros).
 * @returns {function(number): string|null}
 */
export function getEchoDelayTooltipInfo() {
  return (dialValue) => {
    const parts = [];
    const { clockHz, delayS } = echoDelayForDial(dialValue);
    if (showAudioTooltip()) {
      parts.push(`${(delayS * 1000).toFixed(0)} ms`);
      const bandHz = Math.min(clockHz / 2, 5500);
      parts.push(`BW ${(bandHz / 1000).toFixed(1)} kHz`);
    }
    if (showVoltageTooltip()) {
      parts.push(`clock ${(clockHz / 1000).toFixed(1)} kHz`);
    }
    return parts.length > 0 ? parts.join(' · ') : null;
  };
}

/**
 * Tooltip del Mix del eco: nivel del eco frente a la directa (la directa no
 * se atenúa nunca).
 * @returns {function(number): string|null}
 */
export function getEchoMixTooltipInfo() {
  return (dialValue) => {
    const parts = [];
    const gain = echoMixGainForDial(dialValue);
    if (showAudioTooltip()) {
      parts.push(`echo ${gainToDb(gain)}`);
    }
    if (showVoltageTooltip()) {
      const wiper = 12 - 24 * echoLogTaper(dialValue);
      parts.push(`${wiper >= 0 ? '+' : ''}${wiper.toFixed(1)} V`);
    }
    return parts.length > 0 ? parts.join(' · ') : null;
  };
}

/**
 * Tooltip del Feedback del eco: ganancia del lazo en la banda de paso. Con el
 * pico de los dos filtros (+0,55 dB cada uno), pasa de 1 un poco antes.
 * @returns {function(number): string|null}
 */
export function getEchoFeedbackTooltipInfo() {
  return (dialValue) => {
    if (!showAudioTooltip()) return null;
    const loop = echoLogTaper(dialValue) * ECHO_PLANO.feedbackMaxGain;
    return `loop ×${loop.toFixed(2)}`;
  };
}

/** Rótulo de Level del eco (10K LOG): la ganancia de la directa, de la matriz a la salida. */
export const getEchoLevelTooltipInfo = getEnvelopeShaperSignalLevelTooltipInfo;

/**
 * Rótulo del LEVEL de una entrada, un envío o un retorno (panel 2): el 10K LOG con el amplificador de detrás.
 * @param {number} ganancia - La de ese amplificador
 * @returns {function(number): string|null}
 */
export function getTreatmentLevelTooltipInfo(ganancia) {
  return (dialValue) => {
    if (!showAudioTooltip()) return null;
    const gain = dialToLogGain(clamp(dialValue, 0, 10), 100) * ganancia;
    return `${formatGain(gain)} · ${gainToDb(gain)}`;
  };
}

/**
 * Tooltip de FUNCTION del frecuencímetro: la unidad en que se lee.
 * @param {() => string} noInputB - aviso traducido para RATIO y TIME INTERVAL
 * @returns {function(number): string|null}
 */
export function getFrequencyMeterFunctionTooltipInfo(noInputB) {
  const info = ['kHz', 'µs', null, null, null, '10 MHz · kHz'];
  return (value) => {
    const fn = Math.round(value);
    if (fn === 2) return `A/B · ${noInputB()}`;
    if (fn === 3) return `A→B · µs · ${noInputB()}`;
    return info[fn] ?? null;
  };
}

/**
 * Tooltip de RANGE del frecuencímetro: cuánto vale la última cifra (±1 cuenta)
 * y, donde RANGE son ciclos, cuántos se miden.
 * @param {() => number} getFunction - posición actual de FUNCTION
 * @returns {function(number): string|null}
 */
export function getFrequencyMeterRangeTooltipInfo(getFunction) {
  const hz = ['100 Hz', '10 Hz', '1 Hz', '0.1 Hz'];
  const ns = ['100 ns', '10 ns', '1 ns', '0.1 ns'];
  const cycles = [1, 10, 100, 1000];
  return (value) => {
    const range = Math.round(value);
    switch (getFunction()) {
      case 0:
      case 5:
        return `± ${hz[range]}`;
      case 1:
      case 3:
        return `${cycles[range]} T · ± ${ns[range]}`;
      case 2:
        return `${cycles[range]} T`;
      default:
        return null; // UNIT COUNTER no usa RANGE
    }
  };
}

/** Rótulo de Level de un modulador de anillo (10K LOG): la ganancia detrás del multiplicador, que da A · B / 10. */
export const getRingModLevelTooltipInfo = getEnvelopeShaperSignalLevelTooltipInfo;

// ─────────────────────────────────────────────────────────────────────────────
// TOOLTIPS PARA ENVELOPE SHAPERS
// ─────────────────────────────────────────────────────────────────────────────

/** Un tiempo, en milisegundos o en segundos, con las cifras que dicen algo. */
export const enSegundos = (s) => (s >= 1 ? `${s.toFixed(s >= 10 ? 1 : 2)} s` : `${(s * 1000).toFixed(s >= 0.1 ? 0 : 1)} ms`);
const conSigno = (v, cifras = 1) => `${v >= 0 ? '+' : '−'}${Math.abs(v).toFixed(cifras)} V`;

/**
 * Rótulo de Delay, Attack, Decay o Release: los voltios del mando y lo que dura la fase.
 * @param {'delay'|'attack'|'decay'|'release'} fase
 * @returns {function(number): string|null}
 */
export function getEnvelopeShaperTimeTooltipInfo(fase) {
  const voltios = fase === 'delay' ? voltiosDeDelay : voltiosDeMando;
  const tiempo = { delay: tiempoDeDelay, attack: tiempoDeAttack }[fase] ?? tiempoDeCaida;
  return (dialValue) => {
    const dial = clamp(dialValue, 0, 10);
    const parts = [];
    if (showVoltageTooltip()) parts.push(conSigno(voltios(dial)));
    if (showAudioTooltip()) parts.push(enSegundos(tiempo(dial)));
    return parts.length > 0 ? parts.join(' · ') : null;
  };
}

/**
 * Rótulo de Sustain: los voltios de la envolvente mientras la puerta sigue abierta, y cuánto es del pico.
 * @returns {function(number): string|null}
 */
export function getEnvelopeShaperSustainTooltipInfo() {
  return (dialValue) => {
    const v = voltiosDeSustain(clamp(dialValue, 0, 10));
    const parts = [];
    if (showVoltageTooltip()) parts.push(conSigno(v));
    if (showAudioTooltip()) parts.push(`${(100 * v / voltiosDeSustain(10)).toFixed(0)} %`);
    return parts.length > 0 ? parts.join(' · ') : null;
  };
}

/**
 * Rótulo de Envelope Level: el pico de la envolvente que sale a la matriz.
 * @returns {function(number): string|null}
 */
export function getEnvelopeShaperEnvLevelTooltipInfo() {
  return (dialValue) => {
    const parts = [];
    if (showVoltageTooltip()) parts.push(conSigno(picoDeEnvolvente(dialValue)));
    if (showAudioTooltip()) {
      parts.push(Math.abs(dialValue) < 0.01 ? 'off' : (dialValue > 0 ? 'normal' : 'inverted'));
    }
    return parts.length > 0 ? parts.join(' · ') : null;
  };
}

/**
 * Rótulo de Signal Level (10K LOG): la ganancia de la señal con la envolvente en su pico.
 * @param {number} gananciaMaxima - con el mando a tope
 * @param {number} logBase - Base de la curva logarítmica
 * @returns {function(number): string|null}
 */
export function getEnvelopeShaperSignalLevelTooltipInfo(gananciaMaxima, logBase) {
  return (dialValue) => {
    const dial = clamp(dialValue, 0, 10);
    const gain = gananciaMaxima * (Math.pow(logBase, dial / 10) - 1) / (logBase - 1);
    const parts = [];
    if (showVoltageTooltip()) parts.push(formatGain(gain));
    if (showAudioTooltip()) parts.push(gainToDb(gain));
    return parts.length > 0 ? parts.join(' · ') : null;
  };
}

/**
 * Genera tooltip para el selector de modo del Envelope Shaper.
 *
 * @param {string[]} modeNames - Array con los nombres de los 5 modos
 * @returns {function(number): string|null}
 */
export function getEnvelopeShaperModeTooltipInfo(modeNames) {
  return (dialValue) => {
    const index = clamp(Math.round(dialValue), 0, modeNames.length - 1);
    return modeNames[index];
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// DIGITAL SEQUENCER 1000
// ─────────────────────────────────────────────────────────────────────────────

const { clockMinFreq: SEQ_CLOCK_MIN_FREQ, clockMaxFreq: SEQ_CLOCK_MAX_FREQ } = sequencerConfig.audio;
const SEQ_CLOCK_FREQ_RATIO = SEQ_CLOCK_MAX_FREQ / SEQ_CLOCK_MIN_FREQ;

/**
 * Genera tooltip para el knob Clock Rate del secuenciador.
 * Muestra frecuencia Hz y período (para frecuencias bajas).
 *
 * Curva exponencial: f = 0.1 × 500^(dial/10)
 *
 * @returns {function(number): string|null}
 */
export function getSequencerClockRateTooltipInfo() {
  return (_rawValue, scaleValue) => {
    const parts = [];
    const dial = scaleValue ?? (_rawValue * 10);
    const normalized = clamp(dial, 0, 10) / 10;
    const freq = SEQ_CLOCK_MIN_FREQ * Math.pow(SEQ_CLOCK_FREQ_RATIO, normalized);

    if (showAudioTooltip()) {
      if (freq < 10) {
        parts.push(`${freq.toFixed(1)} Hz`);
      } else {
        parts.push(`${freq.toFixed(0)} Hz`);
      }

      // Período para frecuencias bajas (< 10 Hz)
      if (freq < 10) {
        const period = 1 / freq;
        if (period >= 1) {
          parts.push(`${period.toFixed(1)} s`);
        } else {
          parts.push(`${(period * 1000).toFixed(0)} ms`);
        }
      }
    }

    if (showVoltageTooltip()) {
      // Lo que da por la fila 110 del panel 6
      parts.push(`${(sequencerConfig.audio.clockRateKnobVoltage * normalized).toFixed(1)} V`);
    }

    return parts.length > 0 ? parts.join(' · ') : null;
  };
}

/**
 * Genera tooltip para los knobs de Voltage A-F del secuenciador.
 * Escala lineal: a 9 sale lo mismo que se grabó (0-7 V), y a 10 un poco más.
 *
 * @returns {function(number): string|null}
 */
export function getSequencerVoltageLevelTooltipInfo() {
  return (_rawValue, scaleValue) => {
    const parts = [];
    const dial = scaleValue ?? (_rawValue * 10);
    const { analogVoltageRange, outputUnityDial } = sequencerConfig.audio;
    const gain = clamp(dial, 0, 10) / outputUnityDial;

    if (showVoltageTooltip()) {
      parts.push(`${(gain * analogVoltageRange).toFixed(1)} V max`);
    }

    if (showAudioTooltip()) {
      const pct = (gain * 100).toFixed(0);
      parts.push(`${pct}%`);
    }

    return parts.length > 0 ? parts.join(' · ') : null;
  };
}

/**
 * Genera tooltip para los knobs de Key 1-4 del secuenciador.
 * Rango bipolar -5V a +5V (offset del nivel de key digital).
 *
 * @returns {function(number): string|null}
 */
export function getSequencerKeyLevelTooltipInfo() {
  return (_rawValue, scaleValue) => {
    const parts = [];
    const dial = scaleValue ?? ((_rawValue - 0.5) * 10);

    if (showVoltageTooltip()) {
      const voltage = clamp(dial, -5, 5);
      parts.push(`${voltage >= 0 ? '+' : ''}${voltage.toFixed(1)} V`);
    }

    if (showAudioTooltip()) {
      const normalized = (clamp(dial, -5, 5) + 5) / 10;
      const pct = (normalized * 100).toFixed(0);
      parts.push(`${pct}%`);
    }

    return parts.length > 0 ? parts.join(' · ') : null;
  };
}

/**
 * Rótulo de Pitch Spread, el mando del convertidor de altura a tensión (10K LIN entre su salida y 0 V):
 * cuánto sube la tensión por cada octava que sube la nota.
 * @returns {function(number, number): string|null}
 */
export function getPVCRangeTooltipInfo() {
  return (_rawValue, dial) => {
    const parts = [];
    if (showAudioTooltip()) parts.push(`${(dial / 10).toFixed(2)} oct/oct`);
    if (showVoltageTooltip()) parts.push(`${(dial / 10 * pitchToVoltageConverterConfig.circuito.voltiosPorOctava).toFixed(2)} V/oct`);
    return parts.length > 0 ? parts.join(' · ') : null;
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// SLEW LIMITER (plano D100-06; cuentas de slewLimiter.worklet.js)
// ─────────────────────────────────────────────────────────────────────────────

const SLEW_PLANO = {
  potV: 12,               // mando entre 0 V y +12 V
  abcOhm: 1.2e6,          // R7
  abcOffsetV: 11.4,       // pata 5 del 3080 a un diodo sobre −12 V
  integratorF: 1e-7,      // C2 0,1 µF
  otaInputDivider: 1 / 101,
  thermalV: 0.02585,
  opampMinV: -11.9,
  opampMaxV: 10.5
};

/**
 * Pendiente de subida (V/s) del slew limiter para un dial, sin CV.
 * @param {number} dial - 0 a 10
 * @returns {number}
 */
export function slewRateForDial(dial) {
  const p = SLEW_PLANO;
  const wiper = p.potV * clamp(dial, 0, 10) / 10;
  const ic5 = clamp(-wiper, p.opampMinV, p.opampMaxV);
  const iabc = Math.max(0, ic5 + p.abcOffsetV) / p.abcOhm;
  const k = Math.tanh(p.opampMaxV * p.otaInputDivider / (2 * p.thermalV));
  return iabc * k / p.integratorF;
}

/**
 * Tooltip del Slew Rate: pendiente máxima y lo que tarda en subir 1 V; pasado
 * ~9,5 el OTA no da corriente y la salida se queda donde estaba.
 * @returns {function(number, number): string|null}
 */
export function getSlewRateTooltipInfo() {
  return (_value, scaleValue) => {
    const parts = [];
    const rate = slewRateForDial(scaleValue);
    if (showAudioTooltip()) {
      if (rate <= 0) {
        parts.push('hold');
      } else {
        parts.push(`${rate >= 10 ? rate.toFixed(0) : rate.toFixed(1)} V/s`);
        const ms = 1000 / rate;
        parts.push(`1 V: ${ms >= 100 ? (ms / 1000).toFixed(2) + ' s' : ms.toFixed(0) + ' ms'}`);
      }
    }
    if (showVoltageTooltip()) {
      const wiper = SLEW_PLANO.potV * clamp(scaleValue, 0, 10) / 10;
      parts.push(`+${wiper.toFixed(1)} V`);
    }
    return parts.length > 0 ? parts.join(' · ') : null;
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// ENVELOPE FOLLOWER (plano D100-14)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Factor del mando Range: el cursor reparte entre la salida de A2 y su
 * inversa, así que va de −1 (a 0) a +1 (a 10) pasando por 0 en el centro.
 * @param {number} dial - 0 a 10
 * @returns {number}
 */
export function envelopeFollowerFactorForDial(dial) {
  return 2 * clamp(dial, 0, 10) / 10 - 1;
}

/**
 * Tooltip del Range del envelope follower: factor de la salida.
 * @returns {function(number, number): string|null}
 */
export function getEnvelopeFollowerRangeTooltipInfo() {
  return (_value, scaleValue) => {
    if (!showVoltageTooltip() && !showAudioTooltip()) return null;
    const f = envelopeFollowerFactorForDial(scaleValue);
    if (Math.abs(f) < 0.005) return '×0';
    return `×${f > 0 ? '+' : '−'}${Math.abs(f).toFixed(2)}`;
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// INVERTOR/BUFFER (planos D100-15 W1/2 y C1/2; cuentas de modules/invertorBuffer.js)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Tooltip del Gain: por cuánto multiplica, y con qué signo.
 * @param {function(number): number} ganancia - del dial, −5 a 5
 */
export function getInvertorGainTooltipInfo(ganancia) {
  return (_value, scaleValue) => {
    if (!showVoltageTooltip() && !showAudioTooltip()) return null;
    const g = ganancia(scaleValue);
    return Math.abs(g) < 0.005 ? '×0' : `×${g > 0 ? '+' : '−'}${Math.abs(g).toFixed(2)}`;
  };
}

/**
 * Tooltip del Offset: los voltios que suma a la entrada.
 * @param {function(number): number} voltios - del dial, −5 a 5
 */
export function getInvertorOffsetTooltipInfo(voltios) {
  return (_value, scaleValue) => {
    if (!showVoltageTooltip()) return null;
    const v = voltios(scaleValue);
    return Math.abs(v) < 0.005 ? '0 V' : `${v > 0 ? '+' : '−'}${Math.abs(v).toFixed(2)} V`;
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// OCTAVE FILTER BANK
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Genera tooltip para una banda del Octave Filter Bank.
 * Muestra: frecuencia central y ganancia en ella (dB).
 *
 * @param {number[]} centerFrequencies - Frecuencias centrales por banda
 * @param {number} logBase - Base logarítmica de la curva del potenciómetro
 * @param {number} gananciaMaxima - En el centro de la banda, con el mando a tope
 * @returns {function(number, number, number): string|null} (bandIndex, value, scaleValue) => info
 */
export function getOFBBandTooltipInfo(centerFrequencies, logBase, gananciaMaxima) {
  return (bandIndex, value, scaleValue) => {
    const parts = [];
    const freq = centerFrequencies[bandIndex];

    const normalised = clamp(scaleValue, 0, 10) / 10;
    const gain = gananciaMaxima * (Math.pow(logBase, normalised) - 1) / (logBase - 1);

    if (showAudioTooltip()) {
      parts.push(formatFrequencyHz(freq));
      parts.push(gainToDb(gain));
    }

    return parts.length > 0 ? parts.join(' · ') : null;
  };
}