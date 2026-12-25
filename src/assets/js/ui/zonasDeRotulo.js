/**
 * Los rótulos de un selector, que también se tocan: cada uno lleva a su posición. Son zonas
 * transparentes DENTRO del mando, para que el ratón, los menús, MIDI Learn y el primer toque los
 * traten como al mando mismo; van sobre lo serigrafiado en el panel, y sus medidas, en los blueprints.
 *
 * Dentro del círculo del mando manda el ángulo; fuera, el rótulo.
 */

const CLASE = 'zona-de-rotulo';

/**
 * @param {HTMLElement} el - el mando
 * @param {Object<string, number[]>|number[][]} [rotulos] - por posición, [x0, y0, x1, y1] en px del
 *   panel desde el centro del mando
 */
export function ponerRotulos(el, rotulos) {
  for (const [posicion, [x0, y0, x1, y1]] of Object.entries(rotulos || {})) {
    const zona = document.createElement('i');
    zona.className = CLASE;
    zona.dataset.posicion = posicion;
    zona.setAttribute('aria-hidden', 'true');
    zona.style.cssText = `left:calc(50% + ${x0}px);top:calc(50% + ${y0}px);width:${x1 - x0}px;height:${y1 - y0}px`;
    el.appendChild(zona);
  }
}

/**
 * La posición del rótulo en el que cae un suceso, o null.
 * @param {Event} ev
 * @returns {string|null}
 */
export const rotuloTocado = (ev) => ev.target?.closest?.(`.${CLASE}`)?.dataset.posicion ?? null;
