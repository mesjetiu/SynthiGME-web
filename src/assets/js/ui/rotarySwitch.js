// ═══════════════════════════════════════════════════════════════════════════
// RotarySwitch - Selector rotativo de 2 posiciones (imágenes PNG)
// ═══════════════════════════════════════════════════════════════════════════
//
// El selector Retrigger de los teclados (panel 4). En el Synthi 100 de Cuenca el
// interruptor está en el propio teclado, por detrás, y su sitio en el panel lo
// tapa un botón ciego: eso dice «ON KBD» a los lados. Aquí se deja en el panel,
// a la vista, y apunta a la leyenda que manda, como los dos triángulos:
//
// Estado 'a' → apunta abajo — rotary-a.png
// Estado 'b' → apunta arriba — rotary-b.png
//
// ═══════════════════════════════════════════════════════════════════════════

import { flashGlow } from './glowManager.js';
import { attachControlTooltip } from './tooltipManager.js';
import { comoBoton } from './porTeclado.js';
import { ponerRotulos, rotuloTocado } from './zonasDeRotulo.js';

/** Imágenes raster del selector en sus dos estados */
const ROTARY_IMG_A = 'assets/knobs/rotary-a.png';
const ROTARY_IMG_B = 'assets/knobs/rotary-b.png';

export class RotarySwitch {
  /**
   * @param {Object} options
   * @param {string} options.id - ID único
   * @param {string} options.labelA - Label del estado A (abajo)
   * @param {string} options.labelB - Label del estado B (arriba)
   * @param {string} [options.initial='a'] - Estado inicial ('a' o 'b')
   * @param {{a: number[], b: number[]}} [options.rotulos] - Dónde está el rótulo de cada estado (ui/zonasDeRotulo.js)
   * @param {Function} [options.onChange] - Callback cuando cambia el estado
   */
  constructor(options = {}) {
    this.id = options.id || `rotary-switch-${Date.now()}`;
    this.labelA = options.labelA || 'A';
    this.labelB = options.labelB || 'B';
    this.name = options.name || '';
    /** De qué módulo es, para los lectores de pantalla */
    this.modulo = options.modulo || '';
    this.state = options.initial || 'a';
    this.rotulos = options.rotulos || null;
    this.onChange = options.onChange || null;
    this.element = null;
    /** @type {HTMLImageElement|null} @private */
    this._switchImg = null;
    /** @type {{ update: (content: string) => void }|null} @private */
    this._tooltip = null;
  }

  /**
   * Crea el elemento DOM del selector rotativo.
   * @returns {HTMLElement}
   */
  createElement() {
    const root = document.createElement('div');
    root.className = 'rotary-switch';
    root.id = this.id;

    root.innerHTML = `
      <span class="rotary-switch__label rotary-switch__label-a">${this.labelA}</span>
      <div class="rotary-switch__body">
        <div class="rotary-switch__svg-container"></div>
      </div>
      <span class="rotary-switch__label rotary-switch__label-b">${this.labelB}</span>
    `;

    ponerRotulos(root, this.rotulos);
    // En un rótulo, a su posición; en el mando, a la otra
    root.addEventListener('click', (ev) => {
      if (rotuloTocado(ev) !== this.state) this.toggle();
    });
    comoBoton(root, () => this.toggle());

    this.element = root;

    // Crear imagen raster del selector rotativo
    const svgContainer = root.querySelector('.rotary-switch__svg-container');
    const img = document.createElement('img');
    img.src = this.state === 'b' ? ROTARY_IMG_B : ROTARY_IMG_A;
    img.alt = '';
    img.draggable = false;
    img.decoding = 'async';
    img.loading = 'eager';
    img.className = 'rotary-raster-graphic';
    img.setAttribute('aria-hidden', 'true');
    svgContainer.replaceChildren(img);
    this._switchImg = img;

    this._render();

    return root;
  }

  /**
   * Alterna el estado.
   * @returns {string} El nuevo estado
   */
  toggle() {
    this.state = this.state === 'a' ? 'b' : 'a';
    this._render();
    if (this.onChange) {
      this.onChange(this.state, this.state === 'a' ? this.labelA : this.labelB);
    }
    flashGlow(this.element);
    document.dispatchEvent(new CustomEvent('synth:userInteraction'));
    return this.state;
  }

  /**
   * Establece el estado.
   * @param {string} state - 'a' o 'b'
   */
  setState(state) {
    if ((state === 'a' || state === 'b') && state !== this.state) {
      this.state = state;
      this._render();
      flashGlow(this.element);
    }
  }

  /**
   * Obtiene el estado actual.
   * @returns {string}
   */
  getState() {
    return this.state;
  }

  /**
   * Obtiene el label del estado actual.
   * @returns {string}
   */
  getLabel() {
    return this.state === 'a' ? this.labelA : this.labelB;
  }

  /** @private */
  _render() {
    if (!this.element) return;
    this.element.classList.toggle('is-b', this.state === 'b');
    this.element.setAttribute('data-state', this.state);
    this._updateImage();
    const currentLabel = this.state === 'a' ? this.labelA : this.labelB;
    const tooltipText = this.name
      ? `${this.name}: ${currentLabel}`
      : currentLabel;
    this.element.setAttribute('aria-label', this.modulo ? `${this.modulo}: ${tooltipText}` : tooltipText);
    if (this._tooltip) {
      this._tooltip.update(tooltipText, this.name);
    } else {
      this._tooltip = attachControlTooltip(this.element, tooltipText, this.name);
    }
  }

  /**
   * Actualiza la imagen del selector rotativo según el estado.
   * @private
   */
  _updateImage() {
    if (!this._switchImg) return;
    this._switchImg.src = this.state === 'b' ? ROTARY_IMG_B : ROTARY_IMG_A;
  }
}
