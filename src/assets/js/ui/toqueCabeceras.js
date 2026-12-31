/**
 * El toque en una cabecera de las matrices 5 y 6: deja encendida su fila o su columna, o todas las
 * del grupo si es su rótulo (ui/cabecerasMatriz.js), hasta que se toca otra vez (Carlos, 30 y 31-dic-2026).
 *
 * Se escucha en captura de window y sin parar nada: mover la vista, el zoom, el doble toque y el
 * menú del panel siguen igual. Solo cuenta un toque limpio: un dedo (o el botón izquierdo), que ni
 * se mueve ni se queda apoyado, y que se levanta en la misma casilla. Un doble toque amplía el panel
 * o lo devuelve, como siempre, y deja las luces como estaban antes de él.
 *
 * @module ui/toqueCabeceras
 */

import { DOUBLE_TAP_DELAY } from '../utils/constants.js';
import { TOQUE_MS, TOQUE_PX, loTocado } from '../utils/mandosAlTacto.js';
import { mismaCasilla } from './nivelesCabeceras.js';

/** Lo que puede moverse el ratón sin que sea un arrastre (px). */
const RATON_PX = 4;
/** Lo que pueden separarse los dos toques de un doble toque (viewportNavigation.js y pipManager.js). */
const DOBLE_PX = 50;
/** Los dos clics de un doble clic: el máximo de los sistemas; lo decide el `dblclick`. */
const DOBLE_CLIC_MS = 900;
/** Lo que hay por encima de una cabecera y se toca por su cuenta. */
const LO_SUYO = 'button:not(.pin-btn), a, input, select, textarea, [contenteditable="true"], .panel-note';

/**
 * @param {() => import('./cabecerasMatriz.js').CabecerasMatriz[]} matrices las montadas
 * @param {Window} [ventana]
 * @returns {() => void} para dejar de escuchar
 */
export function escucharToqueEnCabeceras(matrices, ventana = window) {
  /** El toque que aún puede serlo. */
  let toque = null;
  /** El último que valió: cuándo, dónde y qué había encendido antes. */
  let ultimo = null;

  function donde(ev) {
    let el = ev.target;
    // El panel podía no oír (escondido, o a medio descubrir): lo que hay debajo (utils/mandosAlTacto.js)
    if (ev.pointerType === 'touch' && !el?.closest?.('.panel')) el = loTocado(ev);
    if (typeof el?.closest !== 'function' || el.closest(LO_SUYO)) return null;
    const matriz = matrices().find((m) => m.panel.contains(el));
    const casilla = matriz?.casillaEn(ev.clientX, ev.clientY);
    return casilla ? { matriz, ...casilla } : null;
  }

  function abajo(ev) {
    toque = null;
    if (!ev.isPrimary || ev.button > 0) return;
    const sitio = donde(ev);
    if (sitio) toque = { ...sitio, id: ev.pointerId, x: ev.clientX, y: ev.clientY, t: ev.timeStamp };
  }

  function mover(ev) {
    if (toque?.id !== ev.pointerId) return;
    if (Math.hypot(ev.clientX - toque.x, ev.clientY - toque.y) > (ev.pointerType === 'mouse' ? RATON_PX : TOQUE_PX)) toque = null;
  }

  function arriba(ev) {
    mover(ev);
    const t = toque;
    if (!t || t.id !== ev.pointerId) return;
    toque = null;
    const raton = ev.pointerType === 'mouse';
    // Apoyado un rato es el menú del panel
    if (!raton && ev.timeStamp - t.t >= TOQUE_MS) return;
    const { matriz, cual, indice } = t;
    // Con la vista moviéndose sola por debajo, no se sabe qué se ha tocado
    const ahora = matriz.casillaEn(ev.clientX, ev.clientY);
    if (ahora?.cual !== cual || !mismaCasilla(ahora.indice, indice)) return;
    const doble = ultimo?.matriz === matriz && ultimo.raton === raton
      && ev.timeStamp - ultimo.t < (raton ? DOBLE_CLIC_MS : DOUBLE_TAP_DELAY)
      && Math.hypot(ev.clientX - ultimo.x, ev.clientY - ultimo.y) < (raton ? RATON_PX : DOBLE_PX);
    if (doble && !raton) {
      matriz.fijar(ultimo.antes);
      ultimo = null;
      return;
    }
    ultimo = { matriz, raton, t: ev.timeStamp, x: ev.clientX, y: ev.clientY, antes: doble ? ultimo.antes : { ...matriz.fijadas } };
    matriz.fijar({ [cual]: mismaCasilla(matriz.fijadas[cual], indice) ? null : indice });
  }

  function dobleClic() {
    if (ultimo?.raton) ultimo.matriz.fijar(ultimo.antes);
    ultimo = null;
  }

  const olvidar = () => { toque = null; };
  const oyentes = {
    pointerdown: abajo, pointermove: mover, pointerup: arriba, pointercancel: olvidar,
    wheel: olvidar, contextmenu: olvidar, dblclick: dobleClic
  };
  const opciones = { capture: true, passive: true };
  for (const [tipo, f] of Object.entries(oyentes)) ventana.addEventListener(tipo, f, opciones);
  return () => { for (const [tipo, f] of Object.entries(oyentes)) ventana.removeEventListener(tipo, f, opciones); };
}
