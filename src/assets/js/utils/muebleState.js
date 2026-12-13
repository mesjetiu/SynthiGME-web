/**
 * Estado de la vista general: «mueble» (el Synthi 100 entero, por defecto) o
 * «plana» (la rejilla 4 × 2 de antes), la inclinación del pupitre y el modo de
 * trabajo: «pip» (la vista general quieta y cada panel en su PiP, por defecto)
 * o «zoom» (la vista general entera se amplía como una imagen y los paneles se
 * manejan en ella; design/zoom-general/ESTUDIO.md). En el modo zoom no hay
 * perspectiva: el pupitre va plano (0°) y el armario con toda la luz.
 *
 * Se guarda en localStorage y avisa de los cambios con eventos en document:
 *   synth:vistaChange        detail: { vista }
 *   synth:inclinacionChange  detail: { inclinacion }
 *   synth:luzArmarioChange   detail: { luz }
 *   synth:modoTrabajoChange  detail: { modo }
 *
 * Sin dependencias de la interfaz: lo leen la vista del mueble, la navegación,
 * las PiP y los Ajustes.
 */

import { STORAGE_KEYS } from './constants.js';
import { PROPORCIONES_MUEBLE } from './muebleProporciones.js';
import { normalizarInclinacion, normalizarLuzArmario, PANELES_PUPITRE } from './muebleGeometry.js';

export const VISTAS = Object.freeze(['mueble', 'plana']);
export const VISTA_POR_DEFECTO = 'mueble';
export const MODOS_TRABAJO = Object.freeze(['pip', 'zoom']);
export const MODO_TRABAJO_POR_DEFECTO = 'pip';
export const INCLINACION_POR_DEFECTO = PROPORCIONES_MUEBLE.inclinacion.porDefecto;
export const LUZ_ARMARIO_POR_DEFECTO = PROPORCIONES_MUEBLE.luzArmario.porDefecto;

function leer(clave) {
  try { return globalThis.localStorage?.getItem(clave) ?? null; } catch { return null; }
}

function escribir(clave, valor) {
  try { globalThis.localStorage?.setItem(clave, String(valor)); } catch { /* sin almacenamiento */ }
}

function avisar(nombre, detail) {
  try {
    globalThis.document?.dispatchEvent(new CustomEvent(nombre, { detail }));
  } catch { /* sin document */ }
}

/** Vista guardada ('mueble' si no hay o no se reconoce). */
export function getVistaGeneral() {
  const v = leer(STORAGE_KEYS.VISTA_GENERAL);
  return VISTAS.includes(v) ? v : VISTA_POR_DEFECTO;
}

export function isVistaMueble() {
  return getVistaGeneral() === 'mueble';
}

export function setVistaGeneral(vista) {
  if (!VISTAS.includes(vista)) return false;
  const antes = getVistaGeneral();
  escribir(STORAGE_KEYS.VISTA_GENERAL, vista);
  if (antes !== vista) avisar('synth:vistaChange', { vista });
  return true;
}

/** Inclinación guardada, en grados, dentro de los límites. */
export function getInclinacionPupitre() {
  const v = leer(STORAGE_KEYS.INCLINACION_PUPITRE);
  return v === null ? INCLINACION_POR_DEFECTO : normalizarInclinacion(v);
}

export function setInclinacionPupitre(grados) {
  const g = normalizarInclinacion(grados);
  const antes = getInclinacionPupitre();
  escribir(STORAGE_KEYS.INCLINACION_PUPITRE, g);
  if (antes !== g) avisar('synth:inclinacionChange', { inclinacion: g });
  return g;
}

/** Luz de la cara del armario frente a la del pupitre, en %, dentro de los límites. */
export function getLuzArmario() {
  const v = leer(STORAGE_KEYS.LUZ_ARMARIO);
  return v === null ? LUZ_ARMARIO_POR_DEFECTO : normalizarLuzArmario(v);
}

export function setLuzArmario(luz) {
  const l = normalizarLuzArmario(luz);
  const antes = getLuzArmario();
  escribir(STORAGE_KEYS.LUZ_ARMARIO, l);
  if (antes !== l) avisar('synth:luzArmarioChange', { luz: l });
  return l;
}

/** Modo de trabajo guardado ('pip' si no hay o no se reconoce). */
export function getModoTrabajo() {
  const m = leer(STORAGE_KEYS.MODO_TRABAJO);
  return MODOS_TRABAJO.includes(m) ? m : MODO_TRABAJO_POR_DEFECTO;
}

export function isModoZoom() {
  return getModoTrabajo() === 'zoom';
}

export function setModoTrabajo(modo) {
  if (!MODOS_TRABAJO.includes(modo)) return false;
  const antes = getModoTrabajo();
  escribir(STORAGE_KEYS.MODO_TRABAJO, modo);
  if (antes !== modo) avisar('synth:modoTrabajoChange', { modo });
  return true;
}

/** La inclinación con la que se dibuja el pupitre: la de Ajustes, o 0 en el modo zoom. */
export function getInclinacionEfectiva() {
  return isModoZoom() ? 0 : getInclinacionPupitre();
}

/** La luz con la que se ve el armario: la de Ajustes, o el 100 % en el modo zoom. */
export function getLuzEfectiva() {
  return isModoZoom() ? 100 : getLuzArmario();
}

/** Con qué inclinación está un panel en la vista general (0 si va de frente, la vista es plana o el modo es zoom). */
export function inclinacionDePanel(panelId) {
  if (!isVistaMueble() || !PANELES_PUPITRE.includes(panelId)) return 0;
  return getInclinacionEfectiva();
}
