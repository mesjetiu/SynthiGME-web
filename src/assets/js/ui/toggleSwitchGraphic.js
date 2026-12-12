/**
 * Dibujo del interruptor de palanca (tuerca hexagonal + palanca), como dos
 * imágenes.
 *
 * Antes se insertaba `toggle-switch.svg` en línea, con dos filtros de sombra
 * vivos por interruptor. Firefox vuelve a evaluar esos filtros en cada
 * fotograma cuando están bajo la perspectiva 3D del pupitre (vista de
 * mueble), y eso costaba ~5 fps al mover una PiP encima. Como <img>, cada
 * pieza se rasteriza una vez con su sombra dentro, igual que los mandos.
 *
 * Las piezas salen de design/knobs/toggle-switch.svg con
 * scripts/tools/split-toggle-svg.mjs. La palanca está dibujada arriba; abajo
 * se voltea en vertical alrededor del centro de la imagen (y = 100 en el
 * viewBox), que equivale al `translate(0,200) scale(1,-1)` que llevaba el
 * grupo en línea, sombra incluida.
 *
 * Lo usan los canales de salida, los osciladores (rango) y los interruptores
 * del secuenciador (panel 7).
 *
 * @module ui/toggleSwitchGraphic
 */

export const TOGGLE_SWITCH_BASE_SRC = 'assets/knobs/toggle-switch-base.svg';
export const TOGGLE_SWITCH_LEVER_SRC = 'assets/knobs/toggle-switch-lever.svg';

/** Clase de la palanca cuando está abajo (volteada). */
export const LEVER_DOWN_CLASS = 'is-down';

function createPieceImage(src, className) {
  const img = document.createElement('img');
  img.src = src;
  img.alt = '';
  img.draggable = false;
  img.decoding = 'async';
  img.loading = 'eager';
  img.className = className;
  img.setAttribute('aria-hidden', 'true');
  return img;
}

/**
 * Pone el dibujo del interruptor en `container` (lo que hubiera dentro se
 * sustituye) y devuelve cómo mover la palanca.
 *
 * @param {HTMLElement} container - El `.toggle-svg-container` del botón
 * @param {Object} [options]
 * @param {boolean} [options.up=true] - Palanca arriba al empezar
 * @returns {{ base: HTMLImageElement, lever: HTMLImageElement, setLeverUp: (up: boolean) => void }}
 */
export function createToggleSwitchGraphic(container, { up = true } = {}) {
  const base = createPieceImage(TOGGLE_SWITCH_BASE_SRC, 'toggle-switch__base');
  const lever = createPieceImage(TOGGLE_SWITCH_LEVER_SRC, 'toggle-switch__lever');
  container.replaceChildren(base, lever);

  const setLeverUp = (isUp) => {
    lever.classList.toggle(LEVER_DOWN_CLASS, !isUp);
  };
  setLeverUp(up);

  // Mismo aviso que da loadSvgInline: la vista previa de una PiP abierta se
  // rehace para incluir el control nuevo.
  if (typeof container.dispatchEvent === 'function' && typeof CustomEvent === 'function') {
    container.dispatchEvent(new CustomEvent('synth:svgInlineLoaded', {
      bubbles: true,
      detail: { src: TOGGLE_SWITCH_BASE_SRC, prefix: '', svg: null, img: base, container }
    }));
  }

  return { base, lever, setLeverUp };
}
