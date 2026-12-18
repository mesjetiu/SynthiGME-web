// Utilidades para manejo de input (touch, pointer, etc.)

import { esDedoDeLaVista } from './mandosAlTacto.js';

/**
 * Determina si una interacción de pointer debe ser bloqueada.
 * 
 * Bloquea eventos touch cuando hay un gesto de navegación activo
 * (pan/zoom del viewport) para evitar conflictos entre la navegación
 * y los controles interactivos (knobs, faders, joystick). También si el dedo
 * es de la vista porque el mando no está encendido (utils/mandosAlTacto.js).
 * 
 * @param {PointerEvent} ev - Evento de pointer a evaluar
 * @returns {boolean} true si la interacción debe ser ignorada
 * 
 * @example
 * element.addEventListener('pointerdown', (ev) => {
 *   if (shouldBlockInteraction(ev)) return;
 *   // ... manejar interacción normal
 * });
 */
export function shouldBlockInteraction(ev) {
  return ev.pointerType === 'touch'
    && !!(window.__synthNavGestureActive || window.__synthPipGestureActive || esDedoDeLaVista(ev.pointerId));
}

/**
 * Determina si hay un gesto de navegación activo.
 * Útil para bloquear interacciones que no tienen PointerEvent disponible.
 * Incluye gestos tanto del viewport principal como de ventanas PiP.
 * 
 * @returns {boolean} true si hay navegación en progreso
 */
export function isNavGestureActive() {
  return !!(window.__synthNavGestureActive || window.__synthPipGestureActive);
}
