/**
 * El resaltado del flujo de señal sobre los paneles que pinta la vista híbrida.
 *
 * Los halos son sombras de CSS del panel vivo, y en la vista general los paneles van en un lienzo: sin esto, de lejos no
 * se veía ninguno, y de cerca, solo los del panel que está vivo. Aquí cada módulo o pin encendido lleva su halo por
 * encima, colocado con la cuenta del lienzo (ui/proyeccionPanel.js), mientras su panel no se vea vivo.
 */

import { hibridaActiva } from './vistaHibrida.js';
import { proyeccionDe, seguirPanel } from './proyeccionPanel.js';
import { cajaDe, cajaEnPanel } from '../tutoriales/sitio.js';

/** El halo en px del panel, como en el CSS del panel vivo; y lo menos que mide en la ventana, para que se vea de lejos. */
const HALO = { modulo: { ancho: 12, difuso: 18 }, pin: { ancho: 4, difuso: 8 } };
const MINIMO = { ancho: 4, difuso: 9 };
const PIN = { crece: 1.6, minimo: 5 };

/** El color de un elemento encendido, y si es un pin. @returns {{color: string, pin: boolean}|null} */
export function queHalo({ classList: c }) {
  if (c.contains('signal-flow-pin-source')) return { color: 'fuente', pin: true };
  if (c.contains('signal-flow-pin-dest')) return { color: 'destino', pin: true };
  if (c.contains('signal-flow-both')) return { color: 'ambos', pin: false };
  if (c.contains('signal-flow-source')) return { color: 'fuente', pin: false };
  if (c.contains('signal-flow-dest')) return { color: 'destino', pin: false };
  return null;
}

/** Dónde va el halo de una caja de la ventana, y cuánto mide a esa escala. */
export function medidasDelHalo({ x, y, w, h }, escala, pin) {
  const lado = (v) => (pin ? Math.max(PIN.minimo, v * PIN.crece) : v);
  const { ancho, difuso } = HALO[pin ? 'pin' : 'modulo'];
  return {
    x: x + (w - lado(w)) / 2, y: y + (h - lado(h)) / 2, w: lado(w), h: lado(h),
    ancho: Math.max(MINIMO.ancho, ancho * escala), difuso: Math.max(MINIMO.difuso, difuso * escala)
  };
}

export class HaloLienzo {
  constructor() {
    /** @type {{el: HTMLElement, panel: HTMLElement, zona: object, pin: boolean}[]} */
    this._halos = [];
    this._capa = null;
    this._dejar = null;
  }

  /** @param {Iterable<HTMLElement>} encendidos los módulos y pines con su clase puesta */
  poner(encendidos) {
    this.quitar();
    if (!hibridaActiva()) return;
    for (const suyo of encendidos) {
      const que = queHalo(suyo);
      const panel = suyo.closest?.('.panel');
      const zona = que && panel && cajaEnPanel(panel, suyo);
      if (!zona) continue;
      if (!this._capa) {
        this._capa = document.createElement('div');
        this._capa.className = 'flujo-halos';
        this._capa.setAttribute('aria-hidden', 'true');
      }
      const el = document.createElement('div');
      el.className = `flujo-halo flujo-halo--${que.color}${que.pin ? ' es-pin' : ''}`;
      this._capa.append(el);
      this._halos.push({ el, panel, zona, pin: que.pin });
    }
    if (!this._halos.length) return;
    document.body.append(this._capa);
    this._dejar = seguirPanel(this._halos[0].panel.id, () => this._colocar());
    // El panel pasa del lienzo a vivo, y al revés, sin que la vista se mueva
    this._mira = new MutationObserver(() => this._colocar());
    for (const p of new Set(this._halos.map(h => h.panel))) this._mira.observe(p, { attributes: true, attributeFilter: ['class'] });
    this._colocar();
  }

  _colocar() {
    for (const { el, panel, zona, pin } of this._halos) {
      const p = hibridaActiva() && panel.classList.contains('en-lienzo') ? proyeccionDe(panel.id) : null;
      el.hidden = !p;
      if (!p) continue;
      const m = medidasDelHalo(cajaDe(p.objeto(zona)), p.escala, pin);
      const { style } = el;
      style.width = `${m.w.toFixed(1)}px`;
      style.height = `${m.h.toFixed(1)}px`;
      style.transform = `translate(${m.x.toFixed(1)}px, ${m.y.toFixed(1)}px)`;
      style.setProperty('--signal-flow-glow-spread', `${m.ancho.toFixed(1)}px`);
      style.setProperty('--signal-flow-glow-blur', `${m.difuso.toFixed(1)}px`);
    }
  }

  quitar() {
    this._dejar?.();
    this._mira?.disconnect();
    this._capa?.remove();
    this._halos = [];
    this._capa = this._dejar = this._mira = null;
  }
}
