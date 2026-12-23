/**
 * Lo que un tutorial deja escrito en este aparato: la copia de lo que había en el Synthi antes de empezar
 * (hasta que se devuelve) y, de cada tutorial, por dónde se va.
 *
 * La copia tiene su propia clave, aparte del autoguardado: así cerrar la página a mitad no la pierde ni
 * la pisa.
 *
 * @module tutoriales/memoria
 */

import { STORAGE_KEYS } from '../utils/constants.js';
import { createLogger } from '../utils/logger.js';

const log = createLogger('Tutoriales');

function leer(clave) {
  try {
    const v = JSON.parse(localStorage.getItem(clave));
    return v && typeof v === 'object' ? v : null;
  } catch (e) {
    log.warn(`No se entiende ${clave}:`, e);
    return null;
  }
}

/** @returns {boolean} false si no ha cabido */
function escribir(clave, valor) {
  try {
    localStorage.setItem(clave, JSON.stringify(valor));
    return true;
  } catch (e) {
    log.error(`No se ha podido guardar ${clave}:`, e);
    return false;
  }
}

/** @returns {{tutorial:string, estado:object, sucio:boolean, fecha:number}|null} */
export function leerCopia() {
  const copia = leer(STORAGE_KEYS.TUTORIAL_COPIA);
  return copia?.estado?.modules ? copia : null;
}
export const guardarCopia = (copia) => escribir(STORAGE_KEYS.TUTORIAL_COPIA, copia);
export const borrarCopia = () => localStorage.removeItem(STORAGE_KEYS.TUTORIAL_COPIA);

/**
 * Por dónde se va en un tutorial. `hecho`: cuándo se acabó por última vez. Sin `paso`, no hay nada a medias.
 * @returns {{hecho?:number, paso?:string, version?:number, foto?:object, fecha?:number}}
 */
export const progresoDe = (id) => leer(STORAGE_KEYS.TUTORIAL_PROGRESO)?.[id] ?? {};

export function guardarProgreso(id, progreso) {
  const todo = leer(STORAGE_KEYS.TUTORIAL_PROGRESO) ?? {};
  return escribir(STORAGE_KEYS.TUTORIAL_PROGRESO, { ...todo, [id]: progreso });
}

/** Olvida por dónde se iba en todos. */
export const borrarProgreso = () => localStorage.removeItem(STORAGE_KEYS.TUTORIAL_PROGRESO);
