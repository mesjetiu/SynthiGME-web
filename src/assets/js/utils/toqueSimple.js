/**
 * Toque simple: un dedo (o un clic) que baja y sube casi en el mismo sitio y
 * enseguida, sin pasar por un mando.
 *
 * Es la regla de la vista de mueble (module_research/mueble/estudio.md,
 * «Decidido», punto 5): un toque simple sobre un panel desplegado lo vuelve a
 * guardar en el mueble, pero tocar un mando o un pin, arrastrar la ventana o
 * hacer zoom no lo cierra nunca. Y el mismo detector abre un panel al tocarlo
 * en el mueble.
 *
 * Sin DOM: recibe objetos con la forma de un PointerEvent (pointerId,
 * clientX, clientY, timeStamp, button, target) y una función que dice si el
 * target es un control. Así se prueba en Node.
 */

export const TOQUE_MAX_MOVIMIENTO_PX = 8;
export const TOQUE_MAX_DURACION_MS = 450;

/**
 * @param {Object} [opciones]
 * @param {(target: any) => boolean} [opciones.esControl] true si el target es un mando, pin, botón…
 * @param {number} [opciones.maxMovimiento]
 * @param {number} [opciones.maxDuracion]
 */
export function crearDetectorToque({
  esControl = () => false,
  maxMovimiento = TOQUE_MAX_MOVIMIENTO_PX,
  maxDuracion = TOQUE_MAX_DURACION_MS
} = {}) {
  /** pointerId → { x, y, t } de los punteros que están abajo */
  const abajo = new Map();
  let candidato = null;   // { id, x, y, t } mientras puede ser un toque
  let anulado = false;    // algo del gesto lo descarta (segundo dedo, movimiento, mando…)

  function reiniciarSiNoHayNadie() {
    if (abajo.size === 0) {
      candidato = null;
      anulado = false;
    }
  }

  return {
    /** Puntero abajo. */
    down(e) {
      abajo.set(e.pointerId, { x: e.clientX, y: e.clientY, t: e.timeStamp });
      if (abajo.size > 1) {
        // Dos dedos: pinza o gesto, nunca un toque
        anulado = true;
        candidato = null;
        return;
      }
      anulado = false;
      const botonPrincipal = e.button === undefined || e.button === 0;
      if (!botonPrincipal || esControl(e.target)) {
        anulado = true;
        candidato = null;
        return;
      }
      candidato = { id: e.pointerId, x: e.clientX, y: e.clientY, t: e.timeStamp };
    },
    /** Puntero que se mueve: si se aleja, ya es arrastre. */
    move(e) {
      if (!candidato || e.pointerId !== candidato.id) return;
      if (Math.hypot(e.clientX - candidato.x, e.clientY - candidato.y) > maxMovimiento) {
        anulado = true;
        candidato = null;
      }
    },
    /** Puntero arriba: devuelve true si ha sido un toque simple. */
    up(e) {
      const estaba = abajo.delete(e.pointerId);
      let toque = false;
      if (estaba && candidato && !anulado && e.pointerId === candidato.id && abajo.size === 0) {
        const movido = Math.hypot(e.clientX - candidato.x, e.clientY - candidato.y);
        const dura = e.timeStamp - candidato.t;
        toque = movido <= maxMovimiento && dura >= 0 && dura <= maxDuracion;
      }
      if (e.pointerId === candidato?.id) candidato = null;
      reiniciarSiNoHayNadie();
      return toque;
    },
    /** Gesto cancelado (pointercancel, zoom con la rueda, arrastre empezado por otro lado…). */
    cancel(e) {
      if (e) abajo.delete(e.pointerId);
      anulado = true;
      candidato = null;
      reiniciarSiNoHayNadie();
    },
    /** Olvida todo (al cerrar la ventana). */
    reset() {
      abajo.clear();
      candidato = null;
      anulado = false;
    },
    get activo() { return candidato !== null && !anulado; }
  };
}
