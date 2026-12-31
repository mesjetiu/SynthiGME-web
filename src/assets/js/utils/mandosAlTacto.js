/**
 * De quién es el dedo que toca la vista general del modo zoom: de la vista o
 * del mando (design/zoom-general/ESTUDIO.md, «Segunda vuelta en el móvil»).
 *
 * De cerca casi todo son mandos: si cada uno se quedara con el dedo, la vista no
 * se podría mover y, al intentarlo, se cambiaría un valor sin querer. Así que
 * manda la vista, y un mando solo obedece encendido, como los pines de las
 * matrices (ui/matrixTooltip.js):
 *
 * - Un toque en una perilla, un deslizador o un joystick solo lo enciende (su
 *   brillo y su cartelito). No cambia nada.
 * - Encendido, el dedo que cae en él es suyo. Cualquier otro es de la vista.
 * - Se apaga al tocar otra cosa, al mover la vista o a los ENCENDIDO_MS.
 *
 * «Encendido» lo lleva cada mando, y no depende de su cartelito: en Ajustes se
 * pueden quitar los rótulos, y se enciende igual. Lo que quita el cartelito
 * (mover la vista, encender otro, el tiempo) lo apaga.
 *
 * Solo al tacto y solo en la vista general: el ratón, el lápiz, las ventanas
 * flotantes y el modo Ventanas no pasan por aquí. Con la vista bloqueada, los
 * mandos obedecen al primer toque. Lo decide la navegación (ponerArbitro).
 *
 * El orden importa: la navegación reparte el dedo en la fase de captura de
 * #viewportOuter, antes de que el pointerdown llegue al mando.
 *
 * Un panel puede no oír (ui/vistaHibrida.js: recién acabado un zoom, o mientras se pinta por bandas):
 * el toque se queda en el panel y no llega a sus mandos. Quien lo sabe dice qué hay de verdad bajo
 * el dedo (ponerOido), y con eso se reparte: el toque que elige un mando no se pierde.
 */

import { aSuCapa } from './capaDeMando.js';

/** Cuánto sigue encendido un mando sin usarlo: lo mismo que un pin. */
export const ENCENDIDO_MS = 5000;
/** Lo que se mueve un dedo sin dejar de ser un toque (px): lo mismo que en ui/knob.js. */
export const TOQUE_PX = 10;
/** Más largo que esto ya es la pulsación del menú del panel (ui/pipManager.js). */
export const TOQUE_MS = 500;

/**
 * Los mandos que hay que encender antes de mover, por su elemento.
 * @type {WeakMap<Element, {encendido: () => boolean, encender: () => void, apagar: () => void}>}
 */
const mandos = new WeakMap();
/** Los dedos que son de la vista. */
const deLaVista = new Map();
let arbitro = () => false;
let ultimoEncendido = null;
/** Qué hay de verdad bajo un dedo que ha caído donde no se oye; null si es lo que dice el suceso. */
let oido = () => null;
/** A quién se avisa cuando un toque enciende un mando, con su elemento. */
let alEncender = () => {};

/** La navegación dice cuándo manda la vista (modo zoom, un dedo desplaza, sin bloquear). */
export function ponerArbitro(mandaAhora) {
  arbitro = mandaAhora;
}

/**
 * La vista híbrida dice qué hay bajo un dedo cuando su panel no oye.
 * @param {(ev: PointerEvent) => Element|null} f
 */
export function ponerOido(f) {
  oido = f || (() => null);
}

/** Avisa cada vez que un toque enciende un mando: quien lo pinta puede ir preparándolo. */
export function avisarAlEncender(f) {
  alEncender = f || (() => {});
}

/** Lo que toca ese dedo: lo que dice el suceso, o lo que hay debajo si su panel no oía. */
export const loTocado = (ev) => oido(ev) || ev.target;

export function registrarMando(el, mando) {
  mandos.set(el, mando);
}

/** El elemento del mando en el que cae un punto (la perilla, el deslizador, el joystick), o null. */
export function elementoDeMando(el) {
  for (let e = el; e; e = e.parentElement) if (mandos.has(e)) return e;
  return null;
}

/** El mando en el que cae un punto, o null. */
export function mandoDe(el) {
  const e = elementoDeMando(el);
  return e ? mandos.get(e) : null;
}

/** ¿Hay un mando encendido con el dedo? Quien lo encendió va a usarlo. */
export const hayMandoEncendido = () => !!ultimoEncendido?.encendido();

/**
 * ¿Se queda el mando con ese puntero? El ratón y el lápiz, siempre; un dedo, si no manda la vista
 * (bloqueada, o fuera de la vista general) o si el mando ya está encendido.
 * @param {PointerEvent} ev
 * @param {Element} el el elemento del mando (elementoDeMando)
 */
export const esDelMando = (ev, el) => ev.pointerType !== 'touch' || !mandaLaVista(el) || !!mandos.get(el)?.encendido();

/** ¿Manda la vista al tacto sobre este elemento? Fuera de #viewportInner (una ventana flotante), nunca. */
export function mandaLaVista(el) {
  return !!el?.closest?.('#viewportInner') && arbitro();
}

/** Cuánto tarda en apagarse solo el cartelito de un mando. */
export function esperaDeApagado(el, deSiempre) {
  return mandaLaVista(el) ? ENCENDIDO_MS : deSiempre;
}

/** ¿Es de la vista este dedo? Vale hasta que se apoya otro: también en su pointerup. */
export const esDedoDeLaVista = (pointerId) => deLaVista.has(pointerId);

/** Lo que tocó al apoyarse un dedo de la vista (no siempre es el `target`: su panel podía no oír). */
export const tocadoPor = (pointerId) => deLaVista.get(pointerId)?.tocado || null;

/**
 * Se apoya un dedo en cualquier sitio de la página: lo que se supiera de él, o de los
 * de antes si es el primero, ya no vale. Hay navegadores que repiten los números, y un
 * dedo en una ventana flotante no pasa por repartirDedo.
 */
export function olvidarDedo(ev) {
  if (ev.isPrimary) deLaVista.clear();
  else deLaVista.delete(ev.pointerId);
}

/**
 * Un dedo se apoya: ¿de quién es? Apaga el mando encendido si el dedo cae en otra cosa.
 * @param {PointerEvent} ev un pointerdown táctil, antes de que llegue al mando
 * @returns {boolean} true si es de la vista
 */
export function repartirDedo(ev) {
  if (!mandaLaVista(ev.target)) return false;
  const tocado = loTocado(ev);
  // Las notas pegadas en un panel se mueven y se escriben como siempre
  if (tocado.closest('.panel-note')) return false;
  const mando = mandoDe(tocado);
  if (ultimoEncendido && ultimoEncendido !== mando) {
    ultimoEncendido.apagar();
    ultimoEncendido = null;
  }
  if (mando?.encendido()) return false;
  // Con dos dedos es un gesto: ninguno de los dos es un toque
  if (!ev.isPrimary) for (const d of deLaVista.values()) d.quieto = false;
  deLaVista.set(ev.pointerId, { x: ev.clientX, y: ev.clientY, t: ev.timeStamp, mando, tocado, quieto: ev.isPrimary });
  return true;
}

/**
 * El dedo se mueve.
 * @returns {{x: number, y: number}|null} desde dónde se cuenta el arrastre, justo cuando
 *   deja de ser un toque (pasados TOQUE_PX); null antes y después
 */
export function dejaDeSerToque(ev) {
  const d = deLaVista.get(ev.pointerId);
  if (!d?.quieto) return null;
  const dx = ev.clientX - d.x;
  const dy = ev.clientY - d.y;
  const lejos = Math.hypot(dx, dy);
  if (lejos <= TOQUE_PX) return null;
  d.quieto = false;
  // Sin el salto de los 10 px, y sin perder lo que se ha movido de más
  return { x: d.x + (dx * TOQUE_PX) / lejos, y: d.y + (dy * TOQUE_PX) / lejos };
}

/** El dedo se levanta: si fue un toque en un mando, lo enciende. */
export function levantarDedo(ev) {
  const d = deLaVista.get(ev.pointerId);
  if (!d?.quieto) return false;
  // El dedo cayó con el zoom acabando y su panel aún no oía: ahora puede que sí
  const tocado = d.mando ? d.tocado : loTocado(ev);
  const mando = d.mando || mandoDe(tocado);
  if (!mando) return false;
  d.quieto = false;
  if (ev.timeStamp - d.t >= TOQUE_MS) return false;
  mando.encender();
  ultimoEncendido = mando;
  aSuCapa(elementoDeMando(tocado));
  alEncender(elementoDeMando(tocado));
  return true;
}
