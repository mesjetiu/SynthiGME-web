/**
 * Graba lo que se hace con el Synthi: qué, cuánto, cuándo y desde dónde.
 *
 * Escucha en los mismos sitios que la sala. Los mandos y los pines se leen de la interfaz cada MS_MUESTRA y
 * se apunta lo que ha cambiado: así entra todo lo que mueva un mando, y arrastrarlo no son más que treinta
 * eventos por segundo por mucho que se mueva. Lo que es de un momento (una tecla, un botón, un clic en un
 * interruptor o en un pin) se apunta en ese momento, sin esperar a la muestra. Abrir un patch es un solo evento.
 *
 * No se graba: la llave de encendido, el mute, la regleta y sus cables, los ajustes, las luces ni la vista.
 *
 * @module sesion/grabadora
 */

import { MANO, alLlegar, origenActual } from '../core/origen.js';
import { AQUI, OSC, pulsados as losDeAqui } from '../core/pulsados.js';
import { leerLoGrabado } from '../sonidos/loGrabado.js';
import { PuenteSynthi } from '../sala/puenteSynthi.js';
import { MS_MUESTRA } from '../sala/enlaceSynthi.js';
import { Apuntador, CLAVE_PATCH, MAX_EVENTOS } from './fichero.js';

/** Con seis decimales un mando no se nota movido, y el fichero ocupa la mitad. */
const redondear = (v) => (typeof v === 'number' ? Math.round(v * 1e6) / 1e6 : v);
/** Lo que empieza un gesto de la mano: lo movido hasta ahí era de otro. */
const EMPIEZA = ['pointerdown', 'keydown'];
/** Lo que avisa de que la mano ha cambiado algo; al arrastrar, sin parar. */
const CAMBIA = 'synth:userInteraction';

/** Cómo está todo ahora: el patch, por dónde va el secuenciador y la nota que retiene cada teclado. */
export function fotoDe(app) {
  const { marcha, retenidas } = leerLoGrabado(app);
  return { patch: app._serializeCurrentState(), marcha: marcha ?? null, retenidas };
}

export class Grabadora extends PuenteSynthi {
  /**
   * @param {object} app
   * @param {{ pulsados?: object, reloj?: () => number, alLlenarse?: () => void }} [opciones]
   */
  constructor(app, { pulsados = losDeAqui, reloj = () => performance.now(), alLlenarse = () => {} } = {}) {
    super(app);
    this._pulsados = pulsados;
    this._ahora = reloj;
    this._alLlenarse = alLlenarse;
    this.grabando = false;
  }

  empezar() {
    if (this.grabando) return;
    this.grabando = true;
    this._fecha = new Date().toISOString();
    this._cinta = new Apuntador();
    this._cero = this._ahora();
    this._inicio = fotoDe(this._app);
    this._visto = this.leer();
    /** De quién es lo que haya cambiado desde la última muestra */
    this._de = MANO;
    this._ultima = -Infinity;
    for (const [clave, valor] of this._pulsados.bajadas()) this._apuntarEvento(clave, valor, MANO);

    const gesto = () => this._cambiaDeMano(MANO);
    // El aviso de un mando que ha movido un mensaje no es de la mano
    const cambio = () => { if (origenActual() === MANO) this._siToca(); };
    for (const g of EMPIEZA) document.addEventListener(g, gesto, true);
    document.addEventListener(CAMBIA, cambio, true);
    const alPoner = () => this._otroPatch();
    document.addEventListener('synth:patchPuesto', alPoner);
    const reloj = setInterval(() => this._siToca(), MS_MUESTRA);
    const bajas = [
      alLlegar((origen) => { if (origen !== this._de) this._cambiaDeMano(origen); }),
      this._pulsados.alSonar((clave, valor, quien) => {
        this.muestrear();
        this._apuntarEvento(clave, valor, quien === AQUI ? origenActual() : quien === OSC ? 'osc' : quien.split(':')[0]);
      })
    ];
    this._dejar = () => {
      clearInterval(reloj);
      for (const g of EMPIEZA) document.removeEventListener(g, gesto, true);
      document.removeEventListener(CAMBIA, cambio, true);
      document.removeEventListener('synth:patchPuesto', alPoner);
      for (const baja of bajas) baja();
    };
  }

  /** @returns {object|null} la sesión (fichero.js), sin nombre; null si no se estaba grabando */
  parar() {
    if (!this.grabando) return null;
    this.muestrear();
    this.grabando = false;
    this._dejar();
    const { claves, eventos } = this._cinta;
    const sesion = { fecha: this._fecha, duracion: this._ms(), inicio: this._inicio, claves, eventos };
    this._cinta = this._inicio = null;
    return sesion;
  }

  /** Cuánto se lleva grabado (ms). */
  get tiempo() { return this.grabando ? this._ms() : 0; }

  _ms() { return Math.max(0, Math.round(this._ahora() - this._cero)); }

  /** Apunta lo cambiado hasta aquí a quien lo ha hecho, y lo que venga, al siguiente. */
  _cambiaDeMano(origen) {
    this.muestrear();
    if (this.grabando) this._de = origen;
  }

  /** Un clic suelto se apunta en su momento; un arrastre, no más deprisa que las muestras. */
  _siToca() {
    if (this._ahora() - this._ultima >= MS_MUESTRA) this.muestrear();
  }

  /** Apunta lo que ha cambiado desde la última vez. */
  muestrear() {
    if (!this.grabando) return;
    const de = this._de;
    this._de = MANO;
    this._ultima = this._ahora();
    const ahora = this.leer();
    for (const [clave, valor] of ahora) {
      if (this._visto.get(clave) === valor) continue;
      // Un dedo puede estar girando uno mientras los mensajes mueven otros
      this._apuntarEvento(clave, redondear(valor), this._mandos.get(clave)?.cogido() ? MANO : de);
    }
    for (const clave of this._visto.keys()) {
      if (!ahora.has(clave) && !this._mandos.has(clave)) this._apuntarEvento(clave, null, de);
    }
    this._visto = ahora;
  }

  _otroPatch() {
    this._apuntarEvento(CLAVE_PATCH, fotoDe(this._app), this._de);
    this._visto = this.leer();
  }

  _apuntarEvento(clave, valor, origen) {
    if (this._cinta.eventos.length >= MAX_EVENTOS) return;
    this._cinta.apuntar(this._ms(), clave, valor, origen);
    // Fuera de aquí, que quien avisa está a mitad de algo
    if (this._cinta.eventos.length === MAX_EVENTOS) setTimeout(() => { if (this.grabando) this._alLlenarse(); });
  }
}
