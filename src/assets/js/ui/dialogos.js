/**
 * Diálogos que tapan la pantalla, apilados: el de encima manda.
 *
 * - Escape cierra solo el de encima, no todos a la vez.
 * - El tabulador da la vuelta dentro del diálogo, sin salir a lo que hay debajo.
 * - Al cerrar, el foco vuelve a donde estaba.
 *
 * @module ui/dialogos
 */

const pila = [];

const ENFOCABLES = 'a[href], button, input, select, textarea, [tabindex]';

function enfocables(elemento) {
  return [...elemento.querySelectorAll(ENFOCABLES)].filter(el =>
    !el.disabled && el.tabIndex >= 0 && el.getClientRects().length > 0);
}

function alPulsar(e) {
  const dialogo = pila.at(-1);
  if (!dialogo) return;

  if (e.key === 'Escape') {
    e.preventDefault();
    e.stopImmediatePropagation();
    dialogo.alEscape();
  } else if (e.key === 'Tab') {
    const lista = enfocables(dialogo.elemento);
    if (!lista.length) return;
    const actual = lista.indexOf(document.activeElement);
    const salta = actual < 0 || (e.shiftKey ? actual === 0 : actual === lista.length - 1);
    if (!salta) return;
    e.preventDefault();
    lista.at(e.shiftKey ? -1 : 0).focus();
  }
}

/**
 * Pone un diálogo encima de todo.
 * @param {string} nombre - Para saber desde fuera cuál está en pantalla
 * @param {HTMLElement} elemento
 * @param {() => void} alEscape
 */
export function abrirDialogo(nombre, elemento, alEscape) {
  if (pila.some(d => d.elemento === elemento)) return;
  // En captura: antes que los demás oyentes de Escape, que están en el documento
  if (!pila.length) document.addEventListener('keydown', alPulsar, true);
  pila.push({ nombre, elemento, alEscape, volverA: document.activeElement });
}

/**
 * Quita un diálogo y devuelve el foco a donde estaba al abrirlo.
 * @param {HTMLElement} elemento
 */
export function cerrarDialogo(elemento) {
  const i = pila.findIndex(d => d.elemento === elemento);
  if (i < 0) return;
  const [{ volverA }] = pila.splice(i, 1);
  if (!pila.length) document.removeEventListener('keydown', alPulsar, true);

  const foco = document.activeElement;
  if (foco && foco !== document.body && !elemento.contains(foco)) return;
  foco?.blur?.();
  if (volverA?.isConnected && volverA !== document.body) volverA.focus?.({ preventScroll: true });
}

/**
 * Lo mismo que Escape: cierra el diálogo de encima.
 * @returns {boolean} false si no había ninguno
 */
export function cerrarElDeEncima() {
  const dialogo = pila.at(-1);
  dialogo?.alEscape();
  return Boolean(dialogo);
}

/** Lo que se abre sin tapar la pantalla (ventanas, menús pequeños, tutoriales), en el orden en que se abrió. */
const abiertos = [];

/**
 * Apunta algo recién abierto que «atrás» ha de cerrar. No hay que avisar al cerrarlo: se le pregunta.
 * @param {object} quien - Siempre el mismo para lo mismo: al volver a abrirse pasa a ser lo último
 * @param {() => boolean} sigue - Si aún está abierto
 * @param {() => void} cerrar
 */
export function apuntarAbierto(quien, sigue, cerrar) {
  const i = abiertos.findIndex(a => a.quien === quien);
  if (i >= 0) abiertos.splice(i, 1);
  abiertos.push({ quien, sigue, cerrar });
}

/**
 * Lo que hace «atrás» en Android: el diálogo de encima y, si no lo hay, lo último que se abrió. Los teclados y los
 * paneles sueltos no cuentan: son parte de cómo tiene puesto el Synthi quien lo toca, y se quedan entre una vez y otra.
 * @returns {boolean} false si no había nada
 */
export function cerrarLoAbierto() {
  if (cerrarElDeEncima()) return true;
  while (abiertos.length && !abiertos.at(-1).sigue()) abiertos.pop();
  const ultimo = abiertos.at(-1);
  ultimo?.cerrar();
  return Boolean(ultimo);
}

/** @returns {string|null} Nombre del diálogo de encima, si hay alguno */
export function dialogoEnPantalla() {
  return pila.at(-1)?.nombre ?? null;
}
