/**
 * Oír lo que se hace con el Synthi: qué cambia, cuánto y desde dónde.
 *
 * Escucha en los mismos sitios que la sala. Los mandos y los pines se leen de la interfaz y se cuenta lo que ha cambiado: así entra
 * todo lo que mueva un mando. Lo que es de un momento (una tecla, un botón) se cuenta en ese momento. Abrir un patch es una sola cosa.
 *
 * La usan la grabadora de sesiones (grabadora.js), que mira treinta veces por segundo, y las últimas órdenes (estado/oido.js), que
 * solo miran cuando algo avisa. Quien la extiende dice qué hacer con cada cosa (`_alCambiar`) y cuándo mirar (`_siToca`).
 *
 * @module sesion/escucha
 */

import { MANO, alLlegar, origenActual } from '../core/origen.js';
import { AQUI, OSC, pulsados as losDeAqui } from '../core/pulsados.js';
import { PuenteSynthi } from '../sala/puenteSynthi.js';
import { CLAVE_PATCH } from './fichero.js';

/** Lo que empieza un gesto de la mano: lo movido hasta ahí era de otro. */
const EMPIEZA = ['pointerdown', 'keydown'];
/** Lo que avisa de que la mano ha cambiado algo; al arrastrar, sin parar. */
const CAMBIA = 'synth:userInteraction';

export class Escucha extends PuenteSynthi {
  /** @param {object} app @param {{ pulsados?: object }} [opciones] */
  constructor(app, { pulsados = losDeAqui } = {}) {
    super(app);
    this._pulsados = pulsados;
    this._oyendo = false;
  }

  _oir() {
    this._oyendo = true;
    this._visto = this.leer();
    /** De quién es lo que haya cambiado desde la última vez que se miró */
    this._de = MANO;
    const gesto = () => this._cambiaDeMano(MANO);
    // El aviso de un mando que ha movido un mensaje no es de la mano
    const cambio = () => { if (origenActual() === MANO) this._siToca(); };
    for (const g of EMPIEZA) document.addEventListener(g, gesto, true);
    document.addEventListener(CAMBIA, cambio, true);
    const alPoner = () => this._otroPatch();
    document.addEventListener('synth:patchPuesto', alPoner);
    const bajas = [
      alLlegar((origen) => { if (origen !== this._de) this._cambiaDeMano(origen); }),
      this._pulsados.alSonar((clave, valor, quien) => {
        this.muestrear();
        this._alCambiar([[clave, valor, quien === AQUI ? origenActual() : quien === OSC ? 'osc' : quien.split(':')[0]]]);
      })
    ];
    this._dejar = () => {
      for (const g of EMPIEZA) document.removeEventListener(g, gesto, true);
      document.removeEventListener(CAMBIA, cambio, true);
      document.removeEventListener('synth:patchPuesto', alPoner);
      for (const baja of bajas) baja();
    };
  }

  _callar() {
    this._oyendo = false;
    this._dejar();
  }

  /** Cuenta lo cambiado hasta aquí a quien lo ha hecho, y lo que venga, al siguiente. */
  _cambiaDeMano(origen) {
    this.muestrear();
    if (this._oyendo) this._de = origen;
  }

  /** Cuenta lo que ha cambiado desde la última vez. */
  muestrear() {
    if (!this._oyendo) return;
    const de = this._de;
    this._de = MANO;
    const ahora = this.leer();
    const cambios = [];
    for (const [clave, valor] of ahora) {
      if (this._visto.get(clave) === valor) continue;
      // Un dedo puede estar girando uno mientras los mensajes mueven otros
      cambios.push([clave, valor, this._mandos.get(clave)?.cogido() ? MANO : de]);
    }
    for (const clave of this._visto.keys()) {
      if (!ahora.has(clave) && !this._mandos.has(clave)) cambios.push([clave, null, de]);
    }
    this._visto = ahora;
    if (cambios.length) this._alCambiar(cambios);
  }

  _otroPatch() {
    this._alCambiar([[CLAVE_PATCH, this._fotoDelPatch(), this._de]]);
    this._visto = this.leer();
  }

  /** Lo que se cuenta de un patch que se abre */
  _fotoDelPatch() { return null; }

  /** @param {[clave: string, valor: *, origen: import('../core/origen.js').Origen][]} _cambios */
  _alCambiar(_cambios) {}

  /** La mano ha cambiado algo: mirar, ahora o enseguida. */
  _siToca() { this.muestrear(); }
}
