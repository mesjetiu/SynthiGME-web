/**
 * Estado de la vista general: «mueble» (el Synthi 100 entero, por defecto) o
 * «plana» (la rejilla 4 × 2 de antes), la inclinación del pupitre y el modo de
 * trabajo: «zoom» (por defecto: la vista general entera se amplía como una
 * imagen y los paneles se manejan en ella; design/zoom-general/ESTUDIO.md) o
 * «pip» (la vista general quieta y cada panel en su PiP, para quien ya sabe).
 *
 * En el modo zoom el mueble se aplana al ampliar: con todo a la vista lleva
 * su perspectiva (la inclinación y la luz de Ajustes) y, según se amplía, va
 * quedando plano (pupitre a 0°, el armario con toda la luz). Cuánto, lo dice
 * el «aplanado» (0 = perspectiva, 1 = plano), que pone la navegación según la
 * escala y no se guarda.
 *
 * Se guarda en localStorage y avisa de los cambios con eventos en document:
 *   synth:vistaChange        detail: { vista }
 *   synth:inclinacionChange  detail: { inclinacion }
 *   synth:luzArmarioChange   detail: { luz }
 *   synth:modoTrabajoChange  detail: { modo }
 *   synth:aplanadoChange     detail: { aplanado }   (solo en memoria)
 *
 * Sin dependencias de la interfaz: lo leen la vista del mueble, la navegación,
 * las PiP y los Ajustes.
 */

import { STORAGE_KEYS } from './constants.js';
import { PROPORCIONES_MUEBLE } from './muebleProporciones.js';
import { calcularMueble, normalizarInclinacion, normalizarLuzArmario, PANELES_PUPITRE } from './muebleGeometry.js';

export const VISTAS = Object.freeze(['mueble', 'plana']);
export const VISTA_POR_DEFECTO = 'mueble';
export const MODOS_TRABAJO = Object.freeze(['pip', 'zoom']);
export const MODO_TRABAJO_POR_DEFECTO = 'zoom';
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

/** Modo de trabajo guardado ('zoom' si no hay o no se reconoce). */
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

let aplanado = 0;

/** Cuánto está aplanado el mueble en el modo zoom: 0 = la perspectiva de Ajustes, 1 = plano. */
export function getAplanado() {
  return aplanado;
}

export function setAplanado(valor) {
  const v = Math.min(1, Math.max(0, Number(valor) || 0));
  if (v === aplanado) return aplanado;
  aplanado = v;
  avisar('synth:aplanadoChange', { aplanado: v });
  return v;
}

/** ¿Va plano del todo? En el modo PiP nunca; en el zoom, cuando ya se ha ampliado lo bastante. */
export function isMueblePlano() {
  return isModoZoom() && aplanado >= 1;
}

/**
 * La inclinación con la que se dibuja el pupitre: la de Ajustes, o en el modo
 * zoom la que le toca según el aplanado (la de Ajustes con todo a la vista, 0°
 * ampliado).
 */
export function getInclinacionEfectiva() {
  const g = getInclinacionPupitre();
  return isModoZoom() ? g * (1 - aplanado) : g;
}

/** La luz con la que se ve el armario: la de Ajustes, o en el modo zoom hacia el 100 % según el aplanado. */
export function getLuzEfectiva() {
  const l = getLuzArmario();
  return isModoZoom() ? l + (100 - l) * aplanado : l;
}

/**
 * La geometría del mueble tal como se ve. En el modo zoom, con la inclinación
 * de un aplanado (el de ahora si no se da) y el margen de la perspectiva de
 * Ajustes, para que el armario no se mueva mientras el pupitre se aplana;
 * `alto` es el del mueble plano, lo más que llega a ocupar.
 * @returns {{ g: ReturnType<typeof calcularMueble>, alto?: number }}
 */
export function geometriaVista({ aplanado: t = aplanado } = {}) {
  if (!isModoZoom()) return { g: calcularMueble({ inclinacion: getInclinacionEfectiva() }) };
  const g0 = getInclinacionPupitre();
  const margen = calcularMueble({ inclinacion: g0 }).margenX;
  const v = Math.min(1, Math.max(0, t));
  return {
    g: calcularMueble({ inclinacion: g0 * (1 - v), margenMinimo: margen }),
    alto: calcularMueble({ inclinacion: 0, margenMinimo: margen }).altoTotal
  };
}

/** Con qué inclinación está un panel en la vista general (0 si va de frente, la vista es plana o el modo es zoom). */
export function inclinacionDePanel(panelId) {
  if (!isVistaMueble() || !PANELES_PUPITRE.includes(panelId)) return 0;
  return getInclinacionEfectiva();
}
