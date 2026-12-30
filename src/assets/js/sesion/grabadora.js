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

import { MANO, TUTORIAL } from '../core/origen.js';
import { leerLoGrabado } from '../sonidos/loGrabado.js';
import { MS_MUESTRA } from '../sala/enlaceSynthi.js';
import { Escucha } from './escucha.js';
import { Apuntador, MAX_DURACION, MAX_EVENTOS } from './fichero.js';

/** Con seis decimales un mando no se nota movido, y el fichero ocupa la mitad. */
const redondear = (v) => (typeof v === 'number' ? Math.round(v * 1e6) / 1e6 : v);
/** Cómo está todo ahora: el patch, por dónde va el secuenciador y la nota que retiene cada teclado. */
export function fotoDe(app) {
  const { marcha, retenidas } = leerLoGrabado(app);
  return { patch: app._serializeCurrentState(), marcha: marcha ?? null, retenidas };
}

export class Grabadora extends Escucha {
  /**
   * @param {object} app
   * @param {{ pulsados?: object, reloj?: () => number, alLlenarse?: () => void }} [opciones]
   */
  constructor(app, { pulsados, reloj = () => performance.now(), alLlenarse = () => {} } = {}) {
    super(app, { pulsados });
    this._ahora = reloj;
    this._alLlenarse = alLlenarse;
  }

  get grabando() { return this._oyendo; }

  empezar() {
    if (this.grabando) return;
    this._fecha = new Date().toISOString();
    this._cinta = new Apuntador();
    this._cero = this._ahora();
    this._inicio = fotoDe(this._app);
    this._ultima = -Infinity;
    for (const [clave, valor] of this._pulsados.bajadas()) this._apuntarEvento(clave, valor, MANO);
    this._oir();
    this._reloj = setInterval(() => this._siToca(), MS_MUESTRA);
  }

  /** @returns {object|null} la sesión (fichero.js), sin nombre; null si no se estaba grabando */
  parar() {
    if (!this.grabando) return null;
    this.muestrear();
    clearInterval(this._reloj);
    this._callar();
    const { claves, eventos } = this._cinta;
    const sesion = { fecha: this._fecha, duracion: this._ms(), inicio: this._inicio, claves, eventos };
    this._cinta = this._inicio = null;
    return sesion;
  }

  /** Cuánto se lleva grabado (ms). */
  get tiempo() { return this.grabando ? this._ms() : 0; }

  /** Nunca más de lo que se puede volver a abrir. */
  _ms() { return Math.min(MAX_DURACION, Math.max(0, Math.round(this._ahora() - this._cero))); }

  /** Un clic suelto se apunta en su momento; un arrastre, no más deprisa que las muestras. */
  _siToca() {
    if (this._ahora() - this._ultima >= MS_MUESTRA) this.muestrear();
    if (this._ms() >= MAX_DURACION) this._estaLlena();
  }

  muestrear() {
    this._ultima = this._ahora();
    super.muestrear();
  }

  _fotoDelPatch() { return fotoDe(this._app); }

  _alCambiar(cambios) {
    for (const [clave, valor, origen] of cambios) this._apuntarEvento(clave, redondear(valor), origen);
  }

  _apuntarEvento(clave, valor, origen) {
    if (this._cinta.eventos.length >= MAX_EVENTOS) return;
    // Lo de un tutorial, como de la mano: una sesión con un origen que no conocen no la abren las versiones de antes
    this._cinta.apuntar(this._ms(), clave, valor, origen === TUTORIAL ? MANO : origen);
    if (this._cinta.eventos.length === MAX_EVENTOS) this._estaLlena();
  }

  _estaLlena() {
    // Fuera de aquí, que quien avisa está a mitad de algo
    setTimeout(() => { if (this.grabando) this._alLlenarse(); }, 0);
  }
}
