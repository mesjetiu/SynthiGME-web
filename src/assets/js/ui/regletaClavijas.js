/**
 * Los enchufes de los paneles A, B y C: cada uno se toca en su celda entera, y el que va a algún sitio lleva puesta su
 * clavija, con el cable cayendo por detrás del pupitre y una etiqueta de cinta escrita a mano que dice a dónde va, como la
 * del teclado del Gabinete. Sale en la foto del panel, así que de lejos no cuesta nada. Lo único que se mueve es el piloto
 * de la clavija, con el sonido (regleta/niveles.js), y va en su capa (ui/capasVivas.js).
 *
 * Qué va a dónde lo dice regleta/conexiones.js; tocar un enchufe abre su caja (ui/cajaDeConexiones.js).
 */

import { onLocaleChange, t } from '../i18n/index.js';
import { ENCHUFES } from '../regleta/enchufes.js';
import { nombreDeEnchufe } from '../regleta/conexiones.js';
import { CLAVIJA } from '../utils/regletaMedidas.js';
import { escribirEnCinta } from './letraDeCinta.js';

export const DIBUJO_CLAVIJA = './assets/panels/regleta_clavija.svg';
/** La etiqueta, en px de la placa: casi la celda de ancha, colgando del cable. */
const CINTA = { ancho: 55, alto: 20, y: 154 };
/** Más que esto entre que se pone el dedo y se levanta es mover la vista, no tocar (px). */
const QUIETO = 9;

export class RegletaClavijas {
  /**
   * @param {Object} o
   * @param {import('../regleta/conexiones.js').Conexiones} o.conexiones
   * @param {(enchufe: Object, boton: HTMLElement) => void} o.alTocar
   */
  constructor({ conexiones, alTocar, doc = document }) {
    this.conexiones = conexiones;
    /** @type {Map<string, {enchufe: Object, boton: HTMLButtonElement, piloto: HTMLElement, puesto: string|null}>} */
    this.enchufes = new Map();
    for (const enchufe of ENCHUFES) {
      const panel = doc.getElementById(enchufe.panel);
      if (panel) this.enchufes.set(enchufe.id, this._montar(panel, enchufe, alTocar));
    }
    this.poner();
    conexiones.escuchar(() => this.poner());
    onLocaleChange(() => this.poner());
  }

  _montar(panel, enchufe, alTocar) {
    const doc = panel.ownerDocument;
    const { x, y, ancho, alto, cx, cy } = enchufe.caja;
    const boton = doc.createElement('button');
    boton.type = 'button';
    boton.className = 'regleta-enchufe';
    boton.dataset.enchufe = enchufe.id;
    boton.style.cssText = `left:${x}px;top:${y}px;width:${ancho}px;height:${alto}px`;
    const clavija = doc.createElement('span');
    clavija.className = 'regleta-clavija';
    clavija.style.cssText = `left:${cx - CLAVIJA.cx - x}px;top:${cy - CLAVIJA.cy - y}px;width:${CLAVIJA.ancho}px;height:${CLAVIJA.alto}px`;
    clavija.hidden = true;
    const dibujo = doc.createElement('img');
    Object.assign(dibujo, { src: DIBUJO_CLAVIJA, alt: '', draggable: false });
    const piloto = doc.createElement('i');
    piloto.className = 'regleta-piloto';
    clavija.append(dibujo, piloto);
    const cinta = doc.createElement('span');
    cinta.className = 'regleta-cinta';
    cinta.style.cssText = `left:${cx - CINTA.ancho / 2 - x}px;top:${CINTA.y - y}px;width:${CINTA.ancho}px;height:${CINTA.alto}px`;
    cinta.hidden = true;
    boton.append(clavija, cinta);

    // Se puede mover la vista empezando encima de un enchufe: ocupan media placa
    let abajo = null;
    boton.addEventListener('pointerdown', (e) => { abajo = { x: e.clientX, y: e.clientY }; });
    boton.addEventListener('click', (e) => {
      // Con el teclado no hay sitio que comparar
      if (e.detail && abajo && Math.hypot(e.clientX - abajo.x, e.clientY - abajo.y) > QUIETO) return;
      alTocar(enchufe, boton);
    });
    panel.append(boton);
    return { enchufe, boton, clavija, cinta, piloto, puesto: null };
  }

  /** Los que llevan clavija. */
  puestos() { return [...this.enchufes.values()].filter(p => p.puesto).map(p => p.enchufe); }

  /** @param {number} luz de 0 a 4 (regleta/niveles.js) */
  ponerLuz(enchufe, luz) {
    const piloto = this.enchufes.get(enchufe.id)?.piloto;
    if (piloto) piloto.className = `regleta-piloto${luz ? ` esta-viva nivel-${luz}` : ''}`;
  }

  /** Lo que se ve, como está. Solo toca lo que cambia: cada cambio rehace la foto del panel. */
  poner() {
    for (const p of this.enchufes.values()) {
      const texto = this.conexiones.cinta(p.enchufe);
      const nombre = t('regleta.enchufe', { enchufe: nombreDeEnchufe(p.enchufe), sitio: this.conexiones.descripcion(p.enchufe) });
      if (p.boton.getAttribute('aria-label') !== nombre) p.boton.setAttribute('aria-label', nombre);
      if (p.puesto === texto) continue;
      p.puesto = texto;
      p.clavija.hidden = p.cinta.hidden = !texto;
      p.boton.classList.toggle('esta-puesto', !!texto);
      if (!texto) {
        p.cinta.replaceChildren();
        continue;
      }
      p.cinta.innerHTML = `<svg viewBox="0 0 ${CINTA.ancho} ${CINTA.alto}" aria-hidden="true">${escribirEnCinta(texto, CINTA.ancho, CINTA.alto)}</svg>`;
    }
  }
}
