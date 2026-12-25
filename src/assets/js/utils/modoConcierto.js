/**
 * El «modo concierto»: con el desplazamiento bloqueado —el candado de la vista general, o el de la
 * ventana de un panel— el dedo ya no puede ser de la vista, así que todo obedece al primer toque
 * (Carlos, 25-dic-2026: «tienes un panel abierto o un medio panel y lo que quieres es que reaccione
 * inmediatamente»). Los mandos lo hacen porque manda el árbitro (utils/mandosAlTacto.js); aquí, lo
 * que lo necesita saber aparte:
 *
 * - Los pines se ponen con un toque (ui/matrixTooltip.js).
 * - La pulsación larga no abre ningún menú, que taparía el panel en plena obra, ni el doble toque
 *   cierra una ventana.
 * - Dos dedos solo son un pellizco si ninguno cae en un mando (`esMando`).
 * - Cada dedo tiene su clic, aunque haya otros puestos o se haya quedado un rato (`darSuClic`).
 *
 * Con el ratón no cambia nada: el botón derecho sigue abriendo sus menús.
 *
 * En el modo Ventanas la vista general está quieta por el modo, no por nadie: no cuenta.
 */

import { isModoZoom } from './muebleState.js';
import { loTocado } from './mandosAlTacto.js';

/** La clase de una ventana de panel con el desplazamiento bloqueado (ui/pipManager.js). */
export const SIN_DESPLAZAR = 'pip-container--sin-desplazar';

/** Lo que responde a un dedo. Una matriz entera: sus pines se ponen según se tocan. */
const MANDOS = [
  '.knob', '.joystick-pad', '.panel7-joystick-pad', '.output-fader', '.slider', '.fader', '.switch', '.toggle',
  '.synth-toggle', '.rotary-switch', '.output-channel__switch', '.output-channel__slider-wrap', '.gould-slider',
  '.matrix', '.matrix-pines', '#keyboard-upper', '#keyboard-lower', 'button', '[role="button"]', 'input', '[data-prevent-pan="true"]'
].join(', ');

/** ¿Hay ahí algo que se toca? @param {Element|null} [el] */
export const esMando = (el) => !!el?.closest?.(MANDOS);

/** ¿Está en modo concierto lo que hay en ese sitio? Solo el instrumento: los menús y los diálogos, no. @param {Element|null} [el] */
export function enConcierto(el) {
  const ventana = el?.closest?.('.pip-container');
  if (ventana) return ventana.classList.contains(SIN_DESPLAZAR);
  return !!el?.closest?.('#viewportInner, #keyboardWindow') && isModoZoom() && !!globalThis.window?.__synthNavLocks?.panLocked;
}

let ultimoPuntero = '';

/**
 * ¿Es este suceso (el menú de un dedo quieto, un doble toque) de un dedo, y en concierto no toca? Hay
 * navegadores que no dicen de quién es: vale lo último que se apoyó.
 * @param {MouseEvent} ev
 */
export const calladoEnConcierto = (ev) => (ev.pointerType || ultimoPuntero) === 'touch' && enConcierto(ev.target);

// ── Cada dedo, su clic ──
// El navegador solo da `click` al dedo que toca solo y poco rato: con otro puesto (una tecla, un
// deslizador) o tras medio segundo, no da ninguno, y de él viven los pines, los conmutadores, los
// pulsadores y el Retrigger. En concierto se le da aquí, y si el del navegador llega, se tira.

/** Lo que se mueve un dedo sin dejar de ser un toque (px): lo que admite Chromium. */
const TOQUE_PX = 15;
/** A partir de aquí el navegador puede tomarlo por una pulsación larga, y no dar el clic (ms). */
const LENTO_MS = 350;
/** Hasta cuándo puede llegar el del navegador (ms). */
const REPETIDO_MS = 700;

/** Los dedos puestos, en concierto o no. */
const dedos = new Map();
/** Los clics dados aquí, por si llega el del navegador. */
let dados = [];
const nuestros = new WeakSet();
const cerca = (a, ev) => Math.hypot(ev.clientX - a.x, ev.clientY - a.y) <= TOQUE_PX;

function apoyar(ev) {
  ultimoPuntero = ev.pointerType;
  if (ev.pointerType !== 'touch') return;
  if (ev.isPrimary) dedos.clear();     // lo que quedara de otros se perdió
  dados = dados.filter(d => !cerca(d, ev));
  for (const d of dedos.values()) d.acompañado = true;
  dedos.set(ev.pointerId, { el: loTocado(ev), x: ev.clientX, y: ev.clientY, t: ev.timeStamp, acompañado: dedos.size > 0 });
}

function levantar(ev) {
  const d = dedos.get(ev.pointerId);
  dedos.delete(ev.pointerId);
  if (!d || !(d.acompañado || ev.timeStamp - d.t >= LENTO_MS) || !cerca(d, ev) || !enConcierto(d.el)) return;
  dados.push({ x: d.x, y: d.y, hasta: ev.timeStamp + REPETIDO_MS });
  const { pointerId } = ev;
  // Detrás del pointerup, como el del navegador; y donde cayó el dedo, que en una matriz dice el pin
  setTimeout(() => {
    if (d.el.isConnected) darSuClic(d, pointerId);
  }, 0);
}

function darSuClic({ el, x, y }, pointerId) {
  const Clic = window.PointerEvent || window.MouseEvent;
  const clic = new Clic('click', { bubbles: true, cancelable: true, composed: true, view: window, detail: 1, clientX: x, clientY: y, pointerId, pointerType: 'touch' });
  nuestros.add(clic);
  el.dispatchEvent(clic);
}

function tirarElRepetido(ev) {
  if (!dados.length || nuestros.has(ev) || ev.pointerType === 'mouse') return;
  dados = dados.filter(d => ev.timeStamp <= d.hasta);
  const i = dados.findIndex(d => cerca(d, ev));
  if (i < 0) return;
  dados.splice(i, 1);
  ev.preventDefault();
  ev.stopImmediatePropagation();
}

// Al cargar, para ir por delante de quien reparte los clics (ui/vistaHibrida.js)
if (globalThis.window?.addEventListener) {
  window.addEventListener('pointerdown', apoyar, { capture: true, passive: true });
  window.addEventListener('pointerup', levantar, { capture: true, passive: true });
  window.addEventListener('pointercancel', (ev) => dedos.delete(ev.pointerId), { capture: true, passive: true });
  window.addEventListener('click', tirarElRepetido, true);
}
