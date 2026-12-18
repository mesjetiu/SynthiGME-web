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
 * «Encendido» no es un estado aparte: es tener el cartelito puesto. Todo lo que
 * lo quita (mover la vista, otro cartelito, el tiempo) lo apaga.
 *
 * Solo al tacto y solo en la vista general: el ratón, el lápiz, las ventanas
 * flotantes y el modo Ventanas no pasan por aquí. Con la vista bloqueada, los
 * mandos obedecen al primer toque. Lo decide la navegación (ponerArbitro).
 *
 * El orden importa: la navegación reparte el dedo en la fase de captura de
 * #viewportOuter, antes de que el pointerdown llegue al mando.
 */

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

/** La navegación dice cuándo manda la vista (modo zoom, un dedo desplaza, sin bloquear). */
export function ponerArbitro(mandaAhora) {
  arbitro = mandaAhora;
}

export function registrarMando(el, mando) {
  mandos.set(el, mando);
}

/** El mando en el que cae un punto, o null. */
export function mandoDe(el) {
  for (let e = el; e; e = e.parentElement) if (mandos.has(e)) return mandos.get(e);
  return null;
}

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
  // Las notas pegadas en un panel se mueven y se escriben como siempre
  if (ev.target.closest('.panel-note')) return false;
  const mando = mandoDe(ev.target);
  if (ultimoEncendido && ultimoEncendido !== mando) {
    ultimoEncendido.apagar();
    ultimoEncendido = null;
  }
  if (mando?.encendido()) return false;
  // Con dos dedos es un gesto: ninguno de los dos es un toque
  if (!ev.isPrimary) for (const d of deLaVista.values()) d.quieto = false;
  deLaVista.set(ev.pointerId, { x: ev.clientX, y: ev.clientY, t: ev.timeStamp, mando, quieto: ev.isPrimary });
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
  if (!d?.quieto || !d.mando) return false;
  d.quieto = false;
  if (ev.timeStamp - d.t >= TOQUE_MS) return false;
  d.mando.encender();
  ultimoEncendido = d.mando;
  return true;
}
