/**
 * GlowManager — Sistema centralizado de halo brillante pulsante
 * 
 * Gestiona el efecto glow/pulse en todos los controles interactivos
 * (knobs, sliders, pads, pines de matriz) cuando cambian de valor,
 * tanto por interacción del usuario como programáticamente (patch, OSC, reset).
 * 
 * Características:
 * - Glow más intenso y visible que la versión anterior
 * - Se activa en CUALQUIER cambio de valor (no solo hover/drag)
 * - Presets configurables: para el público, en escenario, normal, sutil, apagado
 * - De lejos lo lleva una luz aparte, encima de la vista (ui/luzEscenario.js), que se entera por alBrillar()
 * - Intensidad, duración y color ajustables por preset
 * - Persistencia en localStorage
 * 
 * Uso pensado para performances en directo: el público ve qué controles
 * están variando en tiempo real.
 * 
 * @module ui/glowManager
 */

import { guardarAjuste } from '../utils/almacen.js';
import { STORAGE_KEYS } from '../utils/constants.js';

// ─────────────────────────────────────────────────────────────────────────────
// PRESETS DE GLOW
// ─────────────────────────────────────────────────────────────────────────────

/**
 * @typedef {Object} GlowPreset
 * @property {string} id - Identificador del preset
 * @property {number} intensity - Multiplicador de intensidad del glow (0-3)
 * @property {number} spread - Radio de difusión en px
 * @property {number} duration - Duración del flash en ms (para cambios programáticos)
 * @property {number[]} color - Color base del glow [R, G, B] (0-255)
 * @property {number} opacity - Opacidad máxima del glow (0-1)
 * @property {boolean} pulseOnChange - Activar pulso cuando el valor cambia programáticamente
 * @property {{lado: number, dura: number, siempre?: boolean}|null} luz - La luz de lejos (ui/luzEscenario.js): lo menos que
 *   mide, en partes del alto de la ventana; lo que tarda en apagarse (ms); y si se pone también de cerca
 */

/** Presets disponibles */
export const GLOW_PRESETS = {
  /** Para el público: el Synthi entero en una pantalla grande, que se mira desde el fondo de la sala */
  audience: {
    id: 'audience',
    intensity: 2.5,
    spread: 18,
    duration: 600,
    color: [255, 215, 128],
    opacity: 0.95,
    pulseOnChange: true,
    luz: { lado: 0.075, dura: 2000, siempre: true }
  },
  /** Performance: máxima visibilidad para shows en directo */
  performance: {
    id: 'performance',
    intensity: 2.5,
    spread: 18,
    duration: 600,
    color: [255, 215, 128],  // Ámbar dorado
    opacity: 0.95,
    pulseOnChange: true,
    luz: { lado: 0.055, dura: 1700 }
  },
  /** Estándar: efecto visible pero no excesivo */
  standard: {
    id: 'standard',
    intensity: 1.6,
    spread: 14,
    duration: 500,
    color: [255, 215, 128],  // Ámbar cálido
    opacity: 0.8,
    pulseOnChange: true,
    luz: { lado: 0.045, dura: 1500 }
  },
  /** Sutil: apenas visible, para uso personal */
  subtle: {
    id: 'subtle',
    intensity: 0.8,
    spread: 8,
    duration: 400,
    color: [255, 215, 128],  // Ámbar cálido
    opacity: 0.55,
    pulseOnChange: true,
    luz: { lado: 0.028, dura: 900 }
  },
  /** Apagado: sin efecto glow */
  off: {
    id: 'off',
    intensity: 0,
    spread: 0,
    duration: 0,
    color: [255, 215, 128],
    opacity: 0,
    pulseOnChange: false,
    luz: null
  }
};

/** Preset por defecto */
const DEFAULT_PRESET = 'standard';

// ─────────────────────────────────────────────────────────────────────────────
// ESTADO GLOBAL
// ─────────────────────────────────────────────────────────────────────────────

/** @type {GlowPreset} */
let _currentPreset = GLOW_PRESETS[DEFAULT_PRESET];

/** @type {string} */
let _currentPresetId = DEFAULT_PRESET;

/** Timers activos de flash (para limpiar en batch) */
const _activeFlashTimers = new WeakMap();

/** Quien quiere saber qué se toca. @type {Set<(el: Element, que: 'mueve'|'pone'|'quita') => void>} */
const _oyentes = new Set();
/** Quien pone el destello de un pin en una pieza aparte (ui/destelloPin.js). @type {((pin: Element, conClase: () => void) => boolean)|null} */
let _destello = null;
const _contar = (el, que) => { for (const f of _oyentes) f(el, que); };

// ─────────────────────────────────────────────────────────────────────────────
// API PÚBLICA
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Inicializa el GlowManager: carga preset desde localStorage y aplica CSS vars.
 */
export function initGlowManager() {
  const saved = localStorage.getItem(STORAGE_KEYS.GLOW_PRESET);
  if (saved && Object.hasOwn(GLOW_PRESETS, saved)) {
    _currentPresetId = saved;
    _currentPreset = GLOW_PRESETS[saved];
  }
  _applyCSSVariables();
}

/**
 * Obtiene el preset actual.
 * @returns {string} ID del preset activo
 */
export function getGlowPreset() {
  return _currentPresetId;
}

/**
 * Cambia el preset de glow y persiste la preferencia.
 * @param {string} presetId - ID del preset ('audience' | 'performance' | 'standard' | 'subtle' | 'off')
 */
export function setGlowPreset(presetId) {
  if (!GLOW_PRESETS[presetId]) return;
  _currentPresetId = presetId;
  _currentPreset = GLOW_PRESETS[presetId];
  guardarAjuste(STORAGE_KEYS.GLOW_PRESET, presetId);
  _applyCSSVariables();
  
  // Notificar cambio para que la UI de settings se actualice
  document.dispatchEvent(new CustomEvent('synth:settingChanged', {
    detail: { key: 'glowPreset', value: presetId }
  }));
}

/**
 * Se entera de cada mando que cambia de valor, lo mueva quien lo mueva, y de cada pin que se pone o se quita.
 * @param {(el: Element, que: 'mueve'|'pone'|'quita') => void} f
 * @returns {() => void} para dejar de oír
 */
export function alBrillar(f) {
  _oyentes.add(f);
  return () => _oyentes.delete(f);
}

/** La luz de lejos de la intensidad puesta, con lo que ya sale el brillo del mando (px de su panel); null si no lleva. */
export const getLuz = () => _currentPreset.luz && { ..._currentPreset.luz, propio: _currentPreset.spread * _currentPreset.intensity };

/**
 * Ofrece cada destello de un pin antes de ponerle la clase.
 * @param {((pin: Element, conClase: () => void) => boolean)|null} f devuelve si se encarga; si luego no puede, llama a conClase
 */
export function alDestellarPin(f) { _destello = f; }

/** Lo que sale y lo que se difumina la sombra del destello (px del mando), y lo que dura (ms). */
export function getDestello() {
  const sale = Math.round(_currentPreset.spread * _currentPreset.intensity * 1.2);
  return { sale, difumina: Math.round(sale * 0.9), dura: _currentPreset.duration };
}

/** Un mando que se está moviendo con la mano: ya lleva su brillo de encendido, así que no destella, pero se cuenta. */
export function seMueve(element) {
  if (element) _contar(element, 'mueve');
}

/**
 * Obtiene todos los IDs de presets disponibles.
 * @returns {string[]}
 */
export function getGlowPresetIds() {
  return Object.keys(GLOW_PRESETS);
}

/**
 * Dispara un flash de glow en un elemento cuando su valor cambia
 * programáticamente (patch load, OSC, reset, etc).
 * 
 * No interfiere con el glow de hover/drag que ya existe.
 * Añade la clase .glow-flash que se auto-quita tras la duración.
 * 
 * @param {HTMLElement} element - El elemento DOM del control (knob, slider-wrap, pad, pin)
 */
export function flashGlow(element) {
  if (!element || !_currentPreset.pulseOnChange) return;
  if (_currentPreset.intensity === 0) return;
  _contar(element, 'mueve');
  
  // Si ya tiene el glow de hover/tooltip activo, no sobreponer
  if (element.classList.contains('is-tooltip-active')) return;
  
  // Cancelar flash previo si existe
  const prevTimer = _activeFlashTimers.get(element);
  if (prevTimer) {
    clearTimeout(prevTimer);
    element.classList.remove('glow-flash');
    // Forzar reflow para reiniciar animación
    void element.offsetWidth;
  }
  
  element.classList.add('glow-flash');
  
  const timer = setTimeout(() => {
    element.classList.remove('glow-flash');
    _activeFlashTimers.delete(element);
  }, _currentPreset.duration);
  
  _activeFlashTimers.set(element, timer);
}

/**
 * Dispara un flash de glow en un pin de matriz.
 * Usa clase diferente porque los pines tienen su propia animación (solo sombra: ver main.css).
 * 
 * @param {HTMLElement} pinBtn - El botón del pin (.pin-btn)
 */
export function flashPinGlow(pinBtn) {
  if (!pinBtn || !_currentPreset.pulseOnChange) return;
  if (_currentPreset.intensity === 0) return;
  _contar(pinBtn, pinBtn.classList.contains('active') ? 'pone' : 'quita');
  
  // Si ya tiene tooltip target activo, no sobreponer
  if (pinBtn.classList.contains('is-tooltip-target')) return;
  
  if (!_destello?.(pinBtn, () => _destellarConClase(pinBtn))) { _destellarConClase(pinBtn); return; }
  // Si aún llevaba la clase de un destello anterior, no van los dos
  clearTimeout(_activeFlashTimers.get(pinBtn));
  _activeFlashTimers.delete(pinBtn);
  pinBtn.classList.remove('glow-flash-pin');
}

function _destellarConClase(pinBtn) {
  const prevTimer = _activeFlashTimers.get(pinBtn);
  if (prevTimer) {
    clearTimeout(prevTimer);
    pinBtn.classList.remove('glow-flash-pin');
    void pinBtn.offsetWidth;
  }
  
  pinBtn.classList.add('glow-flash-pin');
  
  const timer = setTimeout(() => {
    pinBtn.classList.remove('glow-flash-pin');
    _activeFlashTimers.delete(pinBtn);
  }, _currentPreset.duration);
  
  _activeFlashTimers.set(pinBtn, timer);
}

/**
 * Verifica si el glow está habilitado (preset no es 'off').
 * @returns {boolean}
 */
export function isGlowEnabled() {
  return _currentPresetId !== 'off';
}

// ─────────────────────────────────────────────────────────────────────────────
// APLICAR VARIABLES CSS
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Aplica las variables CSS del preset actual al documento.
 * Las animaciones CSS leen estas variables para ajustar el efecto.
 */
function _applyCSSVariables() {
  const root = document.documentElement;
  const p = _currentPreset;
  const [r, g, b] = p.color;
  
  /** Genera cadena rgba con la opacidad indicada */
  const rgba = (alpha) => `rgba(${r}, ${g}, ${b}, ${alpha})`;
  
  // Propiedades básicas
  root.style.setProperty('--glow-intensity', p.intensity);
  root.style.setProperty('--glow-spread', `${p.spread}px`);
  root.style.setProperty('--glow-opacity', p.opacity);
  root.style.setProperty('--glow-duration', `${p.duration}ms`);
  
  // Knob glow
  const kSpread = Math.round(p.spread * p.intensity);
  const kBlur = Math.round(kSpread * 0.8);
  root.style.setProperty('--glow-knob-shadow',
    `0 0 ${kBlur}px ${kSpread}px ${rgba(p.opacity)}`);
  root.style.setProperty('--glow-knob-shadow-idle',
    `0 0 ${Math.round(kBlur * 0.4)}px ${Math.round(kSpread * 0.3)}px ${rgba(p.opacity * 0.4)}`);
  
  // Slider glow
  const sSpread = Math.round(p.spread * p.intensity * 0.85);
  const sBlur = Math.round(sSpread * 0.7);
  root.style.setProperty('--glow-slider-shadow',
    `0 0 ${sBlur}px ${sSpread}px ${rgba(p.opacity * 0.85)}`);
  root.style.setProperty('--glow-slider-shadow-idle',
    `0 0 0 0 ${rgba(p.opacity * 0.4)}`);
  
  // Joystick pad glow
  const jSpread = Math.round(p.spread * p.intensity * 0.9);
  const jBlur = Math.round(jSpread * 0.85);
  root.style.setProperty('--glow-pad-shadow',
    `inset 0 0 10px rgba(0,0,0,0.6), 0 0 ${jBlur}px ${jSpread}px ${rgba(p.opacity * 0.85)}`);
  root.style.setProperty('--glow-pad-shadow-idle',
    `inset 0 0 10px rgba(0,0,0,0.6), 0 0 0 0 ${rgba(p.opacity * 0.3)}`);
  
  // Pin pulse glow
  const pSpread = Math.round(p.spread * p.intensity * 0.7);
  const pBlur = Math.round(pSpread * 0.6);
  root.style.setProperty('--glow-pin-shadow',
    `0 0 ${pBlur}px ${pSpread}px ${rgba(p.opacity * 0.9)}`);
  root.style.setProperty('--glow-pin-shadow-idle',
    `0 0 0 0 ${rgba(p.opacity * 0.5)}`);
  
  // Flash (cambio programático) — animación más rápida y directa
  const { sale: fSpread, difumina: fBlur } = getDestello();
  root.style.setProperty('--glow-flash-shadow',
    `0 0 ${fBlur}px ${fSpread}px ${rgba(p.opacity)}`);
  
  // Si está apagado, desactivar animaciones
  root.classList.toggle('glow-disabled', p.intensity === 0);
}
