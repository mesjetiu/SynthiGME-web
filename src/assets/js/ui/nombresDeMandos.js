/**
 * El nombre de cada mando para los lectores de pantalla: el de su módulo y el
 * suyo, que en el panel están serigrafiados («Oscillator 1: Frequency»). Son los
 * mismos del menú contextual.
 *
 * @module ui/nombresDeMandos
 */

import { detectModule, detectControl } from './contextMenuManager.js';

/** @param {ParentNode} [raiz] */
export function nombrarMandos(raiz = document) {
  for (const el of raiz.querySelectorAll('.knob[role="slider"], .output-channel__slider, .panel7-joystick-pad')) {
    const modulo = detectModule(el);
    const mando = detectControl(el, modulo);
    if (!modulo) continue;
    if (!mando || mando.controlType === 'pad') el.setAttribute('aria-label', modulo.name);
    else el.setAttribute('aria-label', `${modulo.name}: ${mando.label}`);
  }
}
