// ═══════════════════════════════════════════════════════════════════════════
// Toggle - Switch de dos estados reutilizable (imágenes PNG rasterizadas)
// ═══════════════════════════════════════════════════════════════════════════
//
// Toggle visual tipo switch para alternar entre dos modos/estados.
// Usa imágenes PNG pre-rasterizadas del toggle-switch en vez de SVG inline,
// reduciendo nodos DOM y evitando re-layout en paneles con múltiples toggles.
// Usa la clase CSS .synth-toggle para estilos.
//
// ═══════════════════════════════════════════════════════════════════════════

import { flashGlow } from './glowManager.js';
import { attachControlTooltip } from './tooltipManager.js';
import { comoBoton } from './porTeclado.js';

/** Imágenes raster del toggle en sus dos estados */
const TOGGLE_IMG_A = 'assets/knobs/toggle-a.png';
const TOGGLE_IMG_B = 'assets/knobs/toggle-b.png';

function crearPalanca(src) {
  const img = document.createElement('img');
  img.src = src;
  img.alt = '';
  img.draggable = false;
  // La que aparece ha de salir en el mismo fotograma en que se va la otra
  img.decoding = 'sync';
  img.loading = 'eager';
  img.className = 'toggle-raster-graphic';
  img.setAttribute('aria-hidden', 'true');
  return img;
}

export class Toggle {
  /**
   * @param {Object} options
   * @param {string} options.id - ID único
   * @param {string} options.labelA - Label del estado A (izquierda)
   * @param {string} options.labelB - Label del estado B (derecha)
   * @param {string} [options.initial='a'] - Estado inicial ('a' o 'b')
   * @param {Function} [options.onChange] - Callback cuando cambia el estado
   */
  constructor(options = {}) {
    this.id = options.id || `toggle-${Date.now()}`;
    this.labelA = options.labelA || 'A';
    this.labelB = options.labelB || 'B';
    this.name = options.name || '';
    /** De qué módulo es, para los lectores de pantalla */
    this.modulo = options.modulo || '';
    this.state = options.initial || 'a';
    this.onChange = options.onChange || null;
    this.element = null;
    /** Las dos palancas, a la vez en la página: @type {{ a: HTMLImageElement, b: HTMLImageElement }|null} */
    this._palancas = null;
    /** @type {{ update: (content: string) => void }|null} */
    this._tooltip = null;
  }

  /**
   * Crea el elemento DOM del toggle
   * @returns {HTMLElement}
   */
  createElement() {
    const root = document.createElement('div');
    root.className = 'synth-toggle';
    root.id = this.id;
    
    root.innerHTML = `
      <span class="synth-toggle__label synth-toggle__label-a">${this.labelA}</span>
      <div class="synth-toggle__track">
        <div class="synth-toggle__svg-container"></div>
      </div>
      <span class="synth-toggle__label synth-toggle__label-b">${this.labelB}</span>
    `;
    
    root.addEventListener('click', () => this.toggle());
    comoBoton(root, () => this.toggle());
    
    this.element = root;

    // Crear imagen raster del toggle
    const svgContainer = root.querySelector('.synth-toggle__svg-container');
    this._palancas = { a: crearPalanca(TOGGLE_IMG_A), b: crearPalanca(TOGGLE_IMG_B) };
    // La que se ve, la primera
    const { a, b } = this._palancas;
    svgContainer.replaceChildren(...(this.state === 'b' ? [b, a] : [a, b]));

    this._render();
    
    return root;
  }

  /**
   * Alterna el estado
   * @returns {string} El nuevo estado
   */
  toggle() {
    this.state = this.state === 'a' ? 'b' : 'a';
    this._render();
    if (this.onChange) {
      this.onChange(this.state, this.state === 'a' ? this.labelA : this.labelB);
    }
    flashGlow(this.element);
    // Notificar que hay cambios sin guardar
    document.dispatchEvent(new CustomEvent('synth:userInteraction'));
    return this.state;
  }

  /**
   * Establece el estado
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
   * Obtiene el estado actual
   * @returns {string}
   */
  getState() {
    return this.state;
  }

  /**
   * Obtiene el label del estado actual
   * @returns {string}
   */
  getLabel() {
    return this.state === 'a' ? this.labelA : this.labelB;
  }

  _render() {
    if (!this.element) return;
    this.element.classList.toggle('is-b', this.state === 'b');
    this.element.setAttribute('data-state', this.state);
    this._updateImage();
    const currentLabel = this.state === 'a' ? this.labelA : this.labelB;
    const tooltipText = this.name
      ? `${this.name}: ${currentLabel.trim()}`
      : currentLabel.trim();
    this.element.setAttribute('aria-label', this.modulo ? `${this.modulo}: ${tooltipText}` : tooltipText);
    if (this._tooltip) {
      this._tooltip.update(tooltipText, this.name);
    } else {
      this._tooltip = attachControlTooltip(this.element, tooltipText, this.name);
    }
  }

  /**
   * Actualiza la imagen del toggle según el estado actual.
   * Estado 'a' = palanca arriba (toggle-a.png).
   * Estado 'b' = palanca abajo (toggle-b.png).
   * Se enseña una y se esconde la otra. Cambiar el `src` de una sola hacía cargarla otra vez en
   * cada toque, y la palanca se movía bastante después que las de los demás interruptores.
   */
  _updateImage() {
    if (!this._palancas) return;
    this._palancas.a.style.display = this.state === 'b' ? 'none' : '';
    this._palancas.b.style.display = this.state === 'b' ? '' : 'none';
  }
}
