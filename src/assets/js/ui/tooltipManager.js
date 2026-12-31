/**
 * Tooltip Manager
 * 
 * Gestiona la ocultación global de tooltips ante eventos comunes:
 * - Zoom/pan del viewport (gesto de navegación)
 * - Toque/click fuera del tooltip actual
 * 
 * También proporciona una API para mostrar tooltips estilizados (knob-tooltip)
 * en cualquier elemento (switches, botones, toggles) con hover.
 * 
 * @module ui/tooltipManager
 */

import { esperaDeApagado } from '../utils/mandosAlTacto.js';
import { hayRotulos, showPositionTooltip } from '../utils/tooltipUtils.js';

/** Lo que se queda un cartel tras levantar el dedo: lo mismo que el de una perilla (ui/knob.js). */
const AL_TACTO_MS = 3000;

// Lo que tiene cartel propio: tocarlo no es «tocar fuera»
const _conCartel = new WeakSet();

/** Ese elemento pone su cartel al tocarlo: que el toque en él no lo quite. */
export function tieneCartel(element) {
  _conCartel.add(element);
}

/** Cuánto se queda el cartel de un elemento tras levantar el dedo. */
export const esperaDelCartel = (element) => esperaDeApagado(element, AL_TACTO_MS);

// Conjunto de callbacks de ocultación de tooltips registrados
const _hideCallbacks = new Set();
// Quien vuelve a hacer el suyo cuando se cambia en Ajustes lo que dicen los rótulos
const _rehacer = new Set();

// Estado del gestor
let _initialized = false;

/**
 * Registra un callback que se llamará cuando se deba ocultar el tooltip.
 * @param {Function} hideCallback - Función a llamar para ocultar el tooltip
 * @param {Function} [rehacer] - Vuelve a hacer el rótulo de un mando encendido, o lo quita: ha cambiado lo que se quiere ver
 * @returns {Function} Función para desregistrar el callback
 */
export function registerTooltipHideCallback(hideCallback, rehacer) {
  _hideCallbacks.add(hideCallback);
  if (rehacer) _rehacer.add(rehacer);
  _ensureInitialized();
  
  return () => {
    _hideCallbacks.delete(hideCallback);
    _rehacer.delete(rehacer);
  };
}

/**
 * Oculta todos los tooltips registrados.
 */
export function hideAllTooltips() {
  _hideCallbacks.forEach(callback => {
    try {
      callback();
    } catch (e) {
      console.warn('[TooltipManager] Error hiding tooltip:', e);
    }
  });
}

/**
 * Oculta todos los tooltips excepto el identificado por excludeCallback.
 * Útil para que al mostrar un tooltip se oculten los demás sin afectar al propio.
 * @param {Function} excludeCallback - Callback a excluir (el del tooltip que se va a mostrar)
 */
export function hideOtherTooltips(excludeCallback) {
  _hideCallbacks.forEach(callback => {
    if (callback === excludeCallback) return;
    try {
      callback();
    } catch (e) {
      console.warn('[TooltipManager] Error hiding tooltip:', e);
    }
  });
}

/**
 * Inicializa los listeners globales una sola vez.
 */
function _ensureInitialized() {
  if (_initialized) return;
  if (typeof document === 'undefined') return; // SSR/tests safety
  _initialized = true;

  // Permitir cierres globales explícitos desde otros subsistemas (viewport, PiP, etc.)
  document.addEventListener('synth:dismissTooltips', () => {
    hideAllTooltips();
  });
  
  document.addEventListener('synth:settingChanged', (ev) => {
    if (ev.detail?.key?.startsWith('tooltip')) _rehacer.forEach(rehacer => rehacer());
  });
  
  // Ocultar tooltips cuando se inicia un gesto de navegación (zoom/pan)
  // Usamos pointerdown con múltiples touches como indicador de gesto
  document.addEventListener('pointerdown', (ev) => {
    // Si es touch y ya hay otro pointer activo, es probable un gesto de pinch
    if (ev.pointerType === 'touch' && ev.isPrimary === false) {
      hideAllTooltips();
    }
  }, { passive: true, capture: true });
  
  // También ocultar en touchmove cuando hay múltiples toques (pinch/pan)
  document.addEventListener('touchmove', (ev) => {
    if (ev.touches.length >= 2) {
      hideAllTooltips();
    }
  }, { passive: true, capture: true });
  
  // Ocultar tooltips en cualquier touchstart fuera de tooltips y controles
  document.addEventListener('touchstart', (ev) => {
    // Si el toque es en un elemento tooltip, no ocultar
    const target = ev.target;
    if (target?.closest?.('.knob-tooltip, .matrix-tooltip')) {
      return;
    }
    
    // Si el toque es en un knob, pin, slider, toggle, switch o pad de joystick, dejar que su propio handler decida
    if (target?.closest?.('.knob, .knob-inner, .pin-btn, .output-channel__slider, .panel7-joystick-pad, .synth-toggle, .rotary-switch, .output-channel__switch, .panel7-seq-switch-toggle, .panel7-seq-button, .gould-button, .gould-slider')) {
      return;
    }
    
    for (let e = target; e; e = e.parentElement) if (_conCartel.has(e)) return;
    
    // Cualquier otro toque oculta todos los tooltips
    hideAllTooltips();
  }, { passive: true, capture: true });
  
  // También ocultar en scroll del viewport
  document.addEventListener('scroll', () => {
    hideAllTooltips();
  }, { passive: true, capture: true });
  
  // Ocultar en wheel (zoom con rueda)
  document.addEventListener('wheel', () => {
    hideAllTooltips();
  }, { passive: true });
}

// ─────────────────────────────────────────────────────────────────────────────
// CONTROL TOOLTIP — tooltip estilizado para switches, toggles, botones
// ─────────────────────────────────────────────────────────────────────────────

/** Los que están encendidos, con su rótulo; o con null, si con lo puesto en Ajustes no dicen nada. */
const _controlTooltipMap = new WeakMap();

/**
 * Muestra un tooltip estilizado (knob-tooltip) sobre un elemento.
 * @param {HTMLElement} element - Elemento al que anclar el tooltip
 * @param {string|null} content - Texto del tooltip (se escapa como texto); sin él, el elemento queda encendido y sin rótulo
 */
export function showControlTooltip(element, content) {
  hideOtherTooltips(_getControlHideCallback(element));
  // Ya puesto, solo cambia lo que dice: quitarlo y poner otro parpadea
  const puesto = _controlTooltipMap.get(element);
  if (!content) {
    puesto?.remove();
    _controlTooltipMap.set(element, null);
    return;
  }
  if (puesto) {
    puesto.firstElementChild.textContent = content;
    _positionControlTooltip(element, puesto);
    return;
  }

  const tip = document.createElement('div');
  tip.className = 'knob-tooltip';
  const main = document.createElement('div');
  main.className = 'knob-tooltip__main';
  main.textContent = content;
  tip.appendChild(main);
  document.body.appendChild(tip);
  _controlTooltipMap.set(element, tip);

  _positionControlTooltip(element, tip);
  tip.offsetHeight; // reflow
  tip.classList.add('is-visible');
}

/**
 * Oculta el tooltip estilizado de un elemento.
 * @param {HTMLElement} element
 */
export function hideControlTooltip(element) {
  const tip = _controlTooltipMap.get(element);
  _controlTooltipMap.delete(element);
  if (!tip) return;
  tip.classList.remove('is-visible');
  setTimeout(() => { tip.remove(); }, 150);
}

/** Lo que se separa un rótulo de su mando, y lo que deja hasta el borde de la pantalla. */
const [AIRE, BORDE] = [8, 4];

/**
 * Dónde va un rótulo: encima del mando; si no cabe, debajo; y si tampoco (un rótulo con dibujo y el móvil tumbado), a un lado, para
 * no tapar el mando.
 * @param {DOMRect} mando
 * @param {{ width: number, height: number }} rotulo
 * @param {{ width: number, height: number }} [pantalla]
 * @returns {{ left: number, top: number }}
 */
export function sitioDelRotulo(mando, rotulo, pantalla = { width: window.innerWidth, height: window.innerHeight }) {
  const dentro = (v, mide, cabe) => Math.max(BORDE, Math.min(v, cabe - mide - BORDE));
  const left = dentro(mando.left + mando.width / 2 - rotulo.width / 2, rotulo.width, pantalla.width);
  const encima = mando.top - rotulo.height - AIRE;
  if (encima >= BORDE) return { left, top: encima };
  const debajo = mando.bottom + AIRE;
  if (debajo + rotulo.height + BORDE <= pantalla.height) return { left, top: debajo };
  const top = dentro(mando.top + mando.height / 2 - rotulo.height / 2, rotulo.height, pantalla.height);
  const izquierda = mando.left - rotulo.width - AIRE;
  if (izquierda >= BORDE) return { left: izquierda, top };
  const derecha = mando.right + AIRE;
  if (derecha + rotulo.width + BORDE <= pantalla.width) return { left: derecha, top };
  return { left, top: debajo };
}

function _positionControlTooltip(element, tip) {
  const { left, top } = sitioDelRotulo(element.getBoundingClientRect(), tip.getBoundingClientRect());
  tip.style.left = `${left}px`;
  tip.style.top = `${top}px`;
}

// Callback de hide por elemento, cacheado para que hideOtherTooltips lo pueda excluir
const _controlHideCallbackMap = new WeakMap();
function _getControlHideCallback(element) {
  let cb = _controlHideCallbackMap.get(element);
  if (!cb) {
    cb = () => hideControlTooltip(element);
    _controlHideCallbackMap.set(element, cb);
    registerTooltipHideCallback(cb);
  }
  return cb;
}

/**
 * Conecta hover tooltip estilizado a un elemento. Con el ratón está mientras se
 * está encima. Con el dedo no hay «encima»: se queda unos segundos tras levantarlo,
 * que si no, no da tiempo a leerlo; lo quitan antes tocar otra cosa o mover la vista.
 * Devuelve una función update(content) para actualizar el texto.
 * @param {HTMLElement} element - Elemento al que conectar
 * @param {string} initialContent - Texto inicial del tooltip: el nombre y la posición
 * @param {string} [initialName] - Solo el nombre: lo que queda cuando en Ajustes se quita la posición
 * @returns {{ update: (content: string, name?: string) => void }}
 */
export function attachControlTooltip(element, initialContent, initialName = '') {
  let content = initialContent;
  let name = initialName;
  const loQueDice = () => (showPositionTooltip() ? content : hayRotulos() ? name : null);
  let hovered = false;
  let quitarlo = null;
  tieneCartel(element);

  const quedarse = () => {
    clearTimeout(quitarlo);
    quitarlo = setTimeout(() => {
      quitarlo = null;
      hideControlTooltip(element);
    }, esperaDelCartel(element));
  };

  element.addEventListener('pointerenter', () => {
    clearTimeout(quitarlo);
    quitarlo = null;
    hovered = true;
    showControlTooltip(element, loQueDice());
  });
  element.addEventListener('pointerleave', (ev) => {
    hovered = false;
    // El dedo se va al levantarse, y el clic que cambia el valor llega después
    if (ev.pointerType === 'touch' && _controlTooltipMap.has(element)) quedarse();
    else hideControlTooltip(element);
  });

  registerTooltipHideCallback(_getControlHideCallback(element), () => {
    if (_controlTooltipMap.has(element)) showControlTooltip(element, loQueDice());
  });

  return {
    update(newContent, newName = name) {
      content = newContent;
      name = newName;
      if (hovered) {
        showControlTooltip(element, loQueDice());
      } else if (quitarlo && _controlTooltipMap.has(element)) {
        showControlTooltip(element, loQueDice());
        quedarse();
      }
    }
  };
}
