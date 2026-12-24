/**
 * Lo que un tutorial señala está en un panel o en el teclado doble, que no lo es: va delante del mueble y tiene su
 * propia ventana (ui/keyboardWindow.js). Aquí, lo que cambia de uno a otro.
 *
 * @module tutoriales/aparte
 */

import { isPipped, focusPip, openPip, closePip } from '../ui/pipManager.js';
import { isKeyboardOpen, openKeyboard, closeKeyboard } from '../ui/keyboardWindow.js';
import { ID_TECLADO, tecladoVivo } from '../ui/tecladoEnMueble.js';
import { isModoZoom, isVistaMueble } from '../utils/muebleState.js';
import { TECLADO, cajaDeTecla } from '../utils/volumenTeclado.js';
import { LADO } from './sitio.js';

export { ID_TECLADO };

const esTeclado = (panel) => panel === ID_TECLADO;

/** ¿Está en su propia ventana? */
export const suelto = (panel) => (esTeclado(panel) ? isKeyboardOpen() : isPipped(panel));

/** ¿Hay que sacarlo a su ventana para tocarlo? En el modo Ventanas, siempre; el teclado, también si no está en el mueble. */
export const porSacar = (panel) => !suelto(panel) && (!isModoZoom() || (esTeclado(panel) && !isVistaMueble()));

export const sacar = (panel) => (esTeclado(panel) ? openKeyboard() : openPip(panel));
export const guardar = (panel) => (esTeclado(panel) ? closeKeyboard() : closePip(panel));
/** Su ventana, por delante de las demás. */
export const traer = (panel) => { if (!esTeclado(panel)) focusPip(panel); };

/** Lo que mide de ancho en sus px: los de su dibujo. */
export const anchoDe = (panel) => (esTeclado(panel) ? TECLADO.ancho : LADO);

/** La caja en la ventana del que está suelto (o de un panel en la vista plana). */
export const cajaSuelta = (panel) => (esTeclado(panel) ? document.querySelector('#keyboardWindow > svg') : document.getElementById(panel))?.getBoundingClientRect();

/** ¿Suenan sus teclas si se tocan ahora? */
export const sePuedeTocar = (panel) => !esTeclado(panel) || isKeyboardOpen() || tecladoVivo();

/** De una tecla, la parte de atrás, donde suena flojo, y la de delante, donde suena fuerte (keyboardWindow.fuerzaEn). */
const PARTES = { floja: [0, 0.17], fuerte: [0.74, 1] };
/** Las teclas que se señalan cuando vale cualquiera, y cuando importa dónde se tocan: la octava de en medio. */
const TODAS = [36, 96];
const DE_EN_MEDIO = [60, 72];

/**
 * Dónde están las teclas que pide una meta, en px del dibujo.
 * @param {'upper'|'lower'} lado
 * @param {number|null} nota null: cualquiera
 * @param {'floja'|'fuerte'} [parte]
 */
export function zonaDeTeclas(lado, nota, parte) {
  const [desde, hasta] = nota ? [nota, nota] : parte ? DE_EN_MEDIO : TODAS;
  const [a, b] = [cajaDeTecla(lado, desde), cajaDeTecla(lado, hasta)];
  const [p0, p1] = PARTES[parte] ?? [0, 1];
  return { x: a.x, y: a.y + a.h * p0, w: b.x + b.w - a.x, h: a.h * (p1 - p0) };
}
