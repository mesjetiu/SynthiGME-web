/**
 * Oye lo que se toca y lo apunta en las últimas órdenes. Está siempre puesto, para que al abrir la ventana ya haya qué contar; en
 * reposo no gasta nada: no tiene reloj, y solo mira cuando algo avisa, como mucho cada MS_ESPERA mientras se mueve un mando.
 *
 * @module estado/oido
 */

import { Escucha } from '../sesion/escucha.js';
import { Ordenes } from './ordenes.js';

const MS_ESPERA = 200;

export class Oido extends Escucha {
  constructor(app, opciones) {
    super(app, opciones);
    this.ordenes = new Ordenes();
    this._oir();
    // Lo que se toca en un menú cambia al soltar
    document.addEventListener('click', () => this._siToca(), true);
  }

  _cambiaDeMano(origen) {
    super._cambiaDeMano(origen);
    this._siToca();
  }

  _siToca() {
    this._espera ??= setTimeout(() => { this._espera = null; this.muestrear(); }, MS_ESPERA);
  }

  _alCambiar(cambios) {
    this.ordenes.apuntar(cambios, Date.now(), clave => this._comoEsta(clave));
  }

  /** Cómo se anuncia un mando: su nombre y lo que marca */
  _comoEsta(clave) {
    const el = this._mandos.get(clave)?.el();
    const [modulo, k] = clave.split('/');
    // Los botones y deslizantes del Gould destellan solos, y no lo dan
    if (!el) return { etiqueta: modulo === 'osciloscopio' ? `Gould: ${this._app._oscilloscopeUI?.controls?.[k]?.text ?? k}` : null };
    return { etiqueta: el.getAttribute('aria-label'), marca: el.getAttribute('aria-valuetext') ?? el.getAttribute('aria-valuenow') };
  }
}
