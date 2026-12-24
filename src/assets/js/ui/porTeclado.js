/**
 * Los mandos con el teclado. El nombre para los lectores de pantalla se lo pone
 * ui/nombresDeMandos.js.
 *
 * Con Tab se llega y con las flechas se mueven; los interruptores, con Enter o
 * espacio. Solo se quedan con las teclas si el foco llegó con el teclado: tras
 * un clic en un mando, las flechas siguen moviendo la vista.
 *
 * @module ui/porTeclado
 */

const SENTIDO = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1 };

/**
 * @param {HTMLElement} el
 * @param {(ev: KeyboardEvent) => boolean} tecla - Atiende la tecla; false si no es suya
 * @param {() => void} [acabar] - Al soltarla: es entonces cuando hay algo que deshacer
 */
export function conTeclas(el, tecla, acabar) {
  let mio = false;
  let pendiente = false;
  const fin = () => {
    if (!pendiente) return;
    pendiente = false;
    acabar?.();
  };
  el.addEventListener('focus', () => { mio = el.matches(':focus-visible'); });
  el.addEventListener('blur', () => { mio = false; fin(); });
  el.addEventListener('keyup', fin);
  el.addEventListener('keydown', (ev) => {
    if (!mio || ev.ctrlKey || ev.metaKey || ev.altKey || !tecla(ev)) return;
    ev.preventDefault();
    ev.stopPropagation(); // la vista también anda con las flechas
    pendiente = true;
  });
}

/**
 * Dónde deja una tecla un mando que recorre de min a max: las flechas, una
 * centésima del recorrido (con mayúsculas, una milésima); Re Pág y Av Pág, una
 * décima; Inicio y Fin, los topes.
 * @returns {number|null} null si la tecla no lo mueve
 */
export function valorTrasTecla(ev, { value, min, max, steps = 0 }) {
  if (ev.key === 'Home') return min;
  if (ev.key === 'End') return max;
  const recorrido = max - min;
  const sentido = SENTIDO[ev.key];
  let paso;
  if (sentido) paso = sentido * recorrido * (ev.shiftKey ? 0.001 : 0.01);
  else if (ev.key === 'PageUp') paso = recorrido / 10;
  else if (ev.key === 'PageDown') paso = -recorrido / 10;
  else return null;
  if (steps > 1) paso = Math.sign(paso) * recorrido / (steps - 1);
  return Math.min(max, Math.max(min, value + paso));
}

/** Lo que no es un <button> y se comporta como tal: Enter o espacio lo pulsan. */
export function comoBoton(el, pulsar) {
  el.setAttribute('role', 'button');
  el.tabIndex = 0;
  conTeclas(el, (ev) => {
    if (ev.key !== 'Enter' && ev.key !== ' ') return false;
    if (!ev.repeat) pulsar();
    return true;
  });
}
