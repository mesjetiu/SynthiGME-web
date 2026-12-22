/**
 * La perilla de un módulo a la que apunta el menú contextual o un mando MIDI.
 *
 * Casi todos los mandos se nombran por su clave (`data-knob`); los que van en
 * lista (amplificadores de entrada, banco de octavas) o los mapeos guardados
 * de antes, por su posición.
 *
 * @param {{knobs?: Object<string, Object>|Object[]}} ui
 * @param {string|null} [controlKey]
 * @param {number} [knobIndex]
 * @returns {Object|null}
 */
export function perillaDe(ui, controlKey, knobIndex) {
  const knobs = ui?.knobs;
  if (!knobs || typeof knobs !== 'object') return null;
  if (controlKey && Object.hasOwn(knobs, controlKey)) return knobs[controlKey];
  return Object.values(knobs)[knobIndex] ?? null;
}
