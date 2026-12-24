/**
 * El mando que se va a mover, en su propia capa de la tarjeta gráfica: así girarlo, o llevarlo de un
 * sitio a otro, no vuelve a pintar el panel que tiene debajo.
 *
 * Si algo que se pinta después lo pisa, el navegador se lleva también a una capa nueva todo lo que viene
 * detrás, y eso es volver a pintar casi todo el panel: agarrar una perilla costaba medio segundo en un
 * móvil, y soltarla, otro medio. Lo pisaban la tapa de color de la propia perilla y la perilla de al
 * lado, que girada ocupa un cuadrado mayor que ella. Por eso va el mando entero y no solo la pieza que
 * gira, y se pinta el último del panel: él y lo que lo contiene, por encima de sus vecinos. No se nota,
 * porque de verdad no se pisan, y solo se repinta su sitio.
 *
 * Y cuanto antes: al tacto, en cuanto un toque lo enciende (utils/mandosAlTacto.js). Cuando se agarra ya
 * está hecho, y sigue así hasta que se apaga: agarrar y soltar no pintan nada.
 *
 * Al apagarse deja su capa, pero no el sitio en el orden: ponerlo donde estaba le parece al navegador que
 * se han movido todos los de detrás, y repinta el panel. Pasar al último, en cambio, solo repinta lo que
 * pasa. Medido en design/zoom-general/ESTUDIO.md, «El mando, en su capa».
 */

/** Lo que lleva en la hoja de estilos (main.css). No es un cambio del panel (ui/instantaneasPaneles.js). */
export const EN_SU_CAPA = 'en-su-capa';

/** @type {WeakMap<Element, {el: Element, orden: number}>} en cada contexto de apilado, lo que se pinta lo último */
const ultimos = new WeakMap();
/** Por encima de los que ponga la hoja de estilos dentro de un panel. */
const PRIMER_ORDEN = 10;

/**
 * ¿Lleva dentro su propio orden? Los que no, no se tocan: levantarlos no hace falta, y una caja que no
 * pinta nada podría ponerse delante de un mando de al lado y quedarse con sus toques.
 */
function apilaAparte(el) {
  const { transform, zIndex } = getComputedStyle(el);
  return (!!transform && transform !== 'none') || (!!zIndex && zIndex !== 'auto');
}

function alFinal(el, contexto) {
  const ultimo = ultimos.get(contexto);
  if (ultimo?.el === el) return;
  const orden = (ultimo?.orden ?? PRIMER_ORDEN - 1) + 1;
  ultimos.set(contexto, { el, orden });
  el.style.zIndex = String(orden);
}

/** @param {Element|null} el el mando: la perilla, el deslizador o el joystick */
export function aSuCapa(el) {
  if (!el || el.classList.contains(EN_SU_CAPA)) return;
  if (el.closest('.panel')) {
    // El mando, y lo que lo contiene hasta la lámina del panel, que ya va por encima del fondo
    let sube = el;
    for (let e = el.parentElement; e; e = e.parentElement) {
      const lamina = e.parentElement?.classList.contains('panel') || e.classList.contains('panel');
      if (!lamina && !apilaAparte(e)) continue;
      alFinal(sube, e);
      if (lamina) break;
      sube = e;
    }
  }
  el.classList.add(EN_SU_CAPA);
}

/** De vuelta a la del panel. */
export function deSuCapa(el) {
  if (el?.classList.contains(EN_SU_CAPA)) el.classList.remove(EN_SU_CAPA);
}

const sinOrden = (estilo) => (estilo || '').replace(/(^|;)\s*z-index:[^;]*/g, '').replace(/[;\s]+/g, '');
/** ¿Es solo el orden lo que ha cambiado? No es un cambio del panel. */
export const esSoloOrden = (m) => m.type === 'attributes' && m.attributeName === 'style'
  && sinOrden(m.oldValue) === sinOrden(m.target.getAttribute('style'));
