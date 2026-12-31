/**
 * Botones y conmutadores deslizantes del osciloscopio Gould OS300 (panel 2).
 * Sus perillas son las de siempre (ui/knob.js), con su dibujo.
 *
 * Los dos hablan como una perilla (min, max, setValue, getValue,
 * resetToDefault) para que patches, OSC y MIDI no distingan unos de otros.
 */

import { flashGlow } from './glowManager.js';
import { attachControlTooltip } from './tooltipManager.js';
import { clamp } from '../utils/math.js';

class GouldControl {
  /**
   * @param {Object} options
   * @param {string} options.key - mando (configs/modules/oscilloscope.config.js)
   * @param {string} options.label - nombre, para el cartelito
   * @param {string[]} options.labels - el de cada posición
   * @param {number} options.initial
   * @param {(value: number) => void} [options.onChange]
   */
  constructor({ key, label, labels, initial, onChange = null }) {
    this.min = 0;
    this.max = labels.length - 1;
    this.label = label;
    this.labels = labels;
    this.initialValue = initial;
    this.value = initial;
    this.onChange = onChange;
    this.element = document.createElement('button');
    this.element.type = 'button';
    this.element.dataset.switchName = key;
    this.rootEl = this.element; // para MIDI learn, como una perilla
    this._tooltip = attachControlTooltip(this.element, '', label);
  }

  get text() {
    return `${this.label}: ${this.labels[this.value]}`;
  }

  getValue() {
    return this.value;
  }

  setValue(value) {
    const next = clamp(Math.round(Number(value)), this.min, this.max);
    if (!Number.isFinite(next) || next === this.value) return;
    this.value = next;
    this._render();
    flashGlow(this.element);
    this.onChange?.(next);
  }

  resetToDefault() {
    this.setValue(this.initialValue);
  }

  /** Lo que hace una mano: además, avisa de que se ha tocado algo. */
  _press(value) {
    window._synthApp?.ensureAudio?.();
    this.setValue(value);
    document.dispatchEvent(new CustomEvent('synth:userInteraction'));
  }

  _render() {
    this.element.setAttribute('aria-label', this.text);
    this._tooltip.update(this.text);
  }
}

/** Botón que se queda metido: 1 = dentro. */
export class GouldButton extends GouldControl {
  constructor(options) {
    super(options);
    this.element.className = 'gould-button';
    this.element.addEventListener('click', () => this._press(1 - this.value));
    this._render();
  }

  /** Como los interruptores: 'b' = encendido, metido (lo usa MIDI learn). */
  setState(state) {
    this.setValue(state === 'b' ? 1 : 0);
  }

  _render() {
    super._render();
    this.element.classList.toggle('is-in', this.value === 1);
    this.element.setAttribute('aria-pressed', String(this.value === 1));
  }
}

/** Deslizante de tres posiciones: se toca la que se quiere (o ← y →). */
export class GouldSlider extends GouldControl {
  constructor(options) {
    super(options);
    this.element.className = 'gould-slider';
    this.cursor = document.createElement('span');
    this.cursor.className = 'gould-slider__cursor';
    this.element.appendChild(this.cursor);

    // Con el clic, como los demás interruptores: en la vista general del móvil
    // el dedo que arrastra es de la vista (utils/mandosAlTacto.js)
    this.element.addEventListener('click', (ev) => {
      if (ev.detail > 0) this._press(this._valueAt(ev.clientX));
    });
    this.element.addEventListener('keydown', (ev) => {
      const step = { ArrowLeft: -1, ArrowRight: 1 }[ev.key];
      if (!step) return;
      ev.preventDefault();
      this._press(this.value + step);
    });
    this._render();
  }

  _valueAt(clientX) {
    const { left, width } = this.element.getBoundingClientRect();
    if (!width) return this.value;
    return clamp(Math.floor((clientX - left) / width * (this.max + 1)), this.min, this.max);
  }

  _render() {
    super._render();
    this.element.dataset.value = String(this.value);
  }
}
