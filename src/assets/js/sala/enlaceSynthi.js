/**
 * Ata la sala al Synthi de este aparato.
 *
 * Al documento van los mandos (sus claves, en mandos.js) y los pines:
 *
 *   audio/<fila>/<columna>   color del pin, o null si no hay
 *   control/<fila>/<columna>
 *
 * Lo de aquí se descubre mirando, no avisando: treinta veces por segundo se lee
 * la interfaz y lo que ha cambiado desde la última vez se envía. Así entra todo
 * lo que mueva un mando, venga del dedo, de MIDI, de un patch o de deshacer; los
 * pasos intermedios se funden solos, y el último no se puede perder.
 *
 * Lo que llega se aplica y se apunta como ya visto, con el valor que de verdad
 * ha quedado en el mando. Por eso no vuelve a salir: no hay ningún plazo
 * durante el que se ignore nada.
 *
 * Lo que no ha movido una mano (abrir un patch, deshacer, reiniciar) va marcado,
 * y en los demás tampoco se desliza: suave, solo a la mano (utils/deGolpe.js).
 *
 * Las teclas, los gates y los botones no tienen posición que guardar: van
 * aparte, como gestos, en el momento en que se tocan (core/pulsados.js).
 *
 * El secuenciador lo lleva el máster de la sala. Cuenta cada paso que da, y los
 * demás lo siguen: con el reloj al máximo son 500 por segundo, así que el
 * primero sale al momento y los siguientes, juntos cada MS_TANDA.
 *
 * @module sala/enlaceSynthi
 * @see /SALA-DISTRIBUIDA.md
 */

import { undoRedoManager } from '../state/undoRedoManager.js';
import { desde } from '../core/origen.js';
import { alMomento, deGolpe, vecesDeGolpe } from '../utils/deGolpe.js';
import { pulsados as losDeAqui, pulsacionValida } from '../core/pulsados.js';
import { PuenteSynthi } from './puenteSynthi.js';

export { leerPin } from './puenteSynthi.js';

/** Cada cuánto se mira la interfaz (ms). */
export const MS_MUESTRA = 33;
/** Como mucho, cada cuánto se mandan los pasos del secuenciador (ms). */
export const MS_TANDA = 25;
/** Pasos en un mensaje: si se han juntado más (la página, atascada), los últimos. */
const MAX_TANDA = 64;

export class EnlaceSynthi extends PuenteSynthi {
  /** @param {object} app @param {{ historial?: object, pulsados?: object }} [opciones] - el de deshacer, y las teclas */
  constructor(app, { historial = undoRedoManager, pulsados = losDeAqui } = {}) {
    super(app, { historial });
    this._pulsados = pulsados;
    this._sesion = null;
    /** Pasos dados y sin mandar, y cuándo salió la última tanda */
    this._pasos = [];
    this._tandaDe = -Infinity;
    /** Aparatos de los que ha llegado algún gesto */
    this._manos = new Set();
  }

  _valor(clave) { return this._sesion.doc.valor(clave); }

  /** @param {Iterable<string>} claves @param {{ sinMano?: boolean }} [como] - sinMano: allí no lo ha movido una mano */
  aplicar(claves, { sinMano = false } = {}) {
    if (!this._sesion) return;
    const poner = () => desde('sala', () => super.aplicar(claves));
    if (!sinMano) return poner();
    // Ponerlo así aquí no cuenta como algo hecho aquí
    const visto = this._golpes === vecesDeGolpe();
    alMomento(poner);
    if (visto) this._golpes = vecesDeGolpe();
  }

  /** @param {import('./sesion.js').SesionSala} sesion */
  iniciar(sesion) {
    this._sesion = sesion;
    this._visto = this.leer();
    /** Las veces que se había puesto algo de golpe al mirar la última vez */
    this._golpes = vecesDeGolpe();
    this._reloj = setInterval(() => this.muestrear(), MS_MUESTRA);
    for (const [clave, valor] of this._pulsados.deAqui()) sesion.gesto(clave, 'pulsar', valor);
    this._dejarDeOir = this._pulsados.alGesto((clave, accion, valor) => {
      // Antes, lo que se haya movido: el botón cuenta con ello
      this.muestrear();
      this._sesion.gesto(clave, accion, valor);
    });
    const sec = this._app._sequencerModule;
    if (sec) sec.onMarcha = (marcha) => this._contarPaso(marcha);
    this.maestro(sesion.maestro().soy);
  }

  detener() {
    clearInterval(this._reloj);
    clearTimeout(this._aviso);
    this._aviso = null;
    this._sesion = null;
    this._aplazadas.clear();
    this._dejarDeOir?.();
    this._olvidarPasos();
    const sec = this._app._sequencerModule;
    if (sec) sec.onMarcha = null;
    sec?.setPapel('solo');
    for (const quien of this._manos) this._pulsados.soltarTodo(quien);
    this._manos.clear();
  }

  /** El máster es otro. @param {boolean} soy - si lo es este aparato */
  maestro(soy) {
    this._olvidarPasos();
    this._app._sequencerModule?.setPapel(soy ? 'maestro' : 'seguidor');
  }

  /** Por dónde va el secuenciador del máster. */
  marcha(datos) { this._app._sequencerModule?.seguir(datos); }

  /** El de aquí ha dado un paso, o ha cambiado de marcha. */
  _contarPaso(marcha) {
    if (this._marcha?.paso !== marcha.paso || !this._pasos.length) this._pasos.push(marcha.paso);
    this._marcha = marcha;
    const falta = this._tandaDe + MS_TANDA - performance.now();
    if (falta <= 0) this._mandarPasos();
    else this._tanda ??= setTimeout(() => this._mandarPasos(), falta);
  }

  _mandarPasos() {
    const ahora = performance.now();
    const pasos = this._pasos.slice(-MAX_TANDA);
    const { paso, ...queda } = this._marcha;
    // Uno solo se da al llegar; varios, al ritmo al que se han dado
    const ms = pasos.length > 1 ? Math.min(Math.round(ahora - this._tandaDe), MS_TANDA * 4) : 0;
    this._olvidarPasos();
    this._tandaDe = ahora;
    // Lo grabado en esos pasos, antes que ellos
    if (this._app._sequencerModule.graba) this.muestrear();
    this._sesion.marchar({ pasos, ms, ...queda }, { pasos: [paso], ms: 0, ...queda });
  }

  _olvidarPasos() {
    clearTimeout(this._tanda);
    this._tanda = null;
    this._pasos = [];
  }

  /** Otro aparato pulsa, suelta o toca algo. */
  gesto(aparato, clave, accion, valor) {
    if (!this._sesion) return;
    const quien = `sala:${aparato}`;
    if (accion === 'soltar') return this._pulsados.soltar(clave, quien);
    if (!pulsacionValida(clave, valor)) return;
    this._manos.add(quien);
    if (accion === 'toque') this._pulsados.toque(clave, quien);
    else this._pulsados.pulsar(clave, valor, quien);
  }

  /** Envía lo que ha cambiado aquí, y pone lo que esperaba a que se soltara un mando. */
  muestrear() {
    if (!this._sesion) return;
    const ahora = this.leer();
    const cambios = [];
    for (const [k, v] of ahora) if (this._visto.get(k) !== v) cambios.push([k, v]);
    for (const k of this._visto.keys()) if (!ahora.has(k) && !this._mandos.has(k)) cambios.push([k, null]);
    this._visto = ahora;
    const sinMano = !!deGolpe() || this._golpes !== vecesDeGolpe();
    this._golpes = vecesDeGolpe();
    if (cambios.length) this._sesion.escribir(cambios, { sinMano });
    if (this._aplazadas.size) this.aplicar([...this._aplazadas]);
  }

  /** El documento entero es otro: lo que no esté en él, se quita. */
  sustituir() {
    const claves = new Set(this._sesion.doc.claves());
    for (const k of this.leer().keys()) if (!this._mandos.has(k)) claves.add(k);
    this.aplicar(claves, { sinMano: true });
    // El historial era de otro Synthi, como al cargar un patch
    this._historial.clear();
  }
}
