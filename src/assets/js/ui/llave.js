/**
 * La llave, mientras el Synthi está apagado: brilla en su sitio, se puede girar desde la vista general sin acercarse, y una
 * línea lo dice. Si no está a la vista, la línea se queda abajo, y vale tocarla. Encendido no queda nada de esto: apagarlo es
 * cosa del panel D (ui/panelD.js), del menú o de su tecla.
 *
 * Se coloca con la misma cuenta que el aro de los tutoriales: vale en el lienzo, en perspectiva o de cerca, en la vista
 * plana y en su ventana.
 */

import { rotular } from '../i18n/index.js';
import { Aro } from '../tutoriales/aro.js';
import { isEncendido } from '../utils/corriente.js';
import { DIBUJO_LLAVE } from './panelD.js';
import { zonaLibre } from '../utils/zonaLibre.js';

/** Lo menos que se puede tocar con el dedo (px), lo que se separa la línea y el borde de la ventana. */
const DEDO = 44;
const HUECO = 16;
const BORDE = 10;
/** Lo que se ve girar, y lo que tarda la foto del panel en ponerse al día (ms). */
const GIRO_MS = 1600;

class Brillo extends Aro {
  constructor(alColocar) {
    super();
    this.el.classList.add('llave-luz');
    this._alColocar = alColocar;
  }

  colocar() {
    super.colocar();
    this._alColocar?.(this.caja);
  }
}

class Llave {
  constructor() {
    const encender = () => document.dispatchEvent(new CustomEvent('synth:alternarEncendido', { detail: { encendido: true } }));
    const boton = (clase) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = clase;
      b.dataset.preventPan = 'true';
      b.addEventListener('click', encender);
      return b;
    };
    this.boton = boton('llave-boton');
    this.boton.tabIndex = -1;
    this.boton.setAttribute('aria-hidden', 'true');
    this.dibujo = document.createElement('img');
    this.dibujo.src = DIBUJO_LLAVE;
    this.dibujo.alt = '';
    this.dibujo.draggable = false;
    this.boton.append(this.dibujo);
    this.linea = boton('llave-linea');
    rotular(this.linea, 'llave.gira');
    this.brillo = null;
    this._quitar = null;
    document.addEventListener('synth:encendidoChange', () => (isEncendido() ? this.girar() : this.poner()));
    if (!isEncendido()) this.poner();
  }

  poner() {
    clearTimeout(this._quitar);
    this.quitar();
    document.body.append(this.boton, this.linea);
    this.brillo = new Brillo((caja) => this.colocar(caja));
    this.brillo.senalar({ panel: 'panel-d', el: document.querySelector('#panel-d .regleta-llave') });
  }

  quitar() {
    this.brillo?.quitar();
    this.brillo = null;
    this.boton.classList.remove('esta-girando');
    this.boton.remove();
    this.linea.remove();
  }

  /** Se ve girar en su sitio, también de lejos, mientras la foto del panel se rehace con ella girada. */
  girar() {
    if (!this.brillo) return;
    this.brillo.el.classList.add('se-va');
    this.linea.remove();
    this.boton.classList.add('esta-girando');
    clearTimeout(this._quitar);
    this._quitar = setTimeout(() => this.quitar(), GIRO_MS);
  }

  /** @param {{x,y,w,h}|null} caja la llave, en px de la ventana */
  colocar(caja) {
    const [ancho, alto] = [window.innerWidth, window.innerHeight];
    const cx = caja ? caja.x + caja.w / 2 : -1;
    const cy = caja ? caja.y + caja.h / 2 : -1;
    const seVe = !!caja && cx > 0 && cy > 0 && cx < ancho && cy < alto;
    this.boton.hidden = !seVe;
    if (seVe) {
      const [w, h] = [Math.max(DEDO, caja.w), Math.max(DEDO, caja.h)];
      this.boton.style.cssText = `width:${w.toFixed(1)}px;height:${h.toFixed(1)}px;transform:translate(${(cx - w / 2).toFixed(2)}px,${(cy - h / 2).toFixed(2)}px)`;
      this.dibujo.style.width = `${caja.w.toFixed(1)}px`;
    }
    const { linea } = this;
    const [lw, lh] = [linea.offsetWidth, linea.offsetHeight];
    if (!lw) return;
    const libre = zonaLibre();
    let [x, y] = [libre.x + (libre.ancho - lw) / 2, libre.y1 - lh - 3 * BORDE];
    if (seVe) {
      x = Math.max(libre.x + BORDE, Math.min(libre.x1 - lw - BORDE, cx - lw / 2));
      const debajo = cy + Math.max(DEDO, caja.h) / 2 + HUECO;
      y = debajo + lh + BORDE < libre.y1 ? debajo : cy - Math.max(DEDO, caja.h) / 2 - HUECO - lh;
    }
    linea.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`;
  }
}

/** Con el Synthi ya a la vista. */
export const iniciarLlave = () => new Llave();
