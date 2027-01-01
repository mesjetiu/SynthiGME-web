/**
 * Lo que se está pulsando: teclas, pulsadores de gate y botones del
 * secuenciador. Al revés que un mando, no tienen una posición que se guarde:
 * suenan mientras alguien los tiene.
 *
 * Puede haber más de una mano en lo mismo (la de aquí y las de otros aparatos
 * de la sala): se pulsa con la primera y se suelta con la última. Así, que otro
 * levante el dedo no corta la nota de quien la sigue teniendo.
 *
 *   tecla/<upper|lower>/<nota>   con su velocidad, 1-127
 *   gate/<1-3>                   true
 *   boton/<nombre>               un toque, sin soltar
 *
 * @module core/pulsados
 */

import { createLogger } from '../utils/logger.js';

const log = createLogger('Pulsados');

/** La mano de este aparato. */
export const AQUI = 'aqui';
/** Lo que llega por OSC: es de aquí, pero no se cuenta a la sala (SALA-DISTRIBUIDA.md). */
export const OSC = 'osc';
/** Lo que toca una sesión que se reproduce. En una sala, los demás también lo oyen. */
export const SESION = 'sesion';

const CLAVE = /^(?:tecla\/(?:upper|lower)\/(?:\d|[1-9]\d|1[01]\d|12[0-7])|gate\/[1-3]|boton\/[a-zA-Z]{1,24})$/;

/** ¿Se puede pulsar esto con ese valor? Lo que llega de fuera no se da por bueno. */
export function pulsacionValida(clave, valor) {
  if (typeof clave !== 'string' || !CLAVE.test(clave)) return false;
  return clave.startsWith('tecla/') ? Number.isInteger(valor) && valor >= 1 && valor <= 127 : valor === true;
}

export class Pulsados {
  constructor() {
    /** clave → (quién → valor) */
    this._manos = new Map();
    this._actos = new Map();
    this._alGesto = new Set();
    this._alCambiar = new Set();
    this._alSonar = new Set();
  }

  /**
   * Qué hacer con un tipo de clave.
   * @param {string} tipo - 'tecla' | 'gate' | 'boton'
   * @param {{ pulsar: (resto: string, valor: *, quien: string) => void, soltar?: (resto: string, valor: null, quien: string) => void }} acto
   */
  registrar(tipo, acto) { this._actos.set(tipo, acto); }

  /** Pulsar de nuevo lo que ya se tenía (otra velocidad) vuelve a atacar. */
  pulsar(clave, valor = true, quien = AQUI) {
    const manos = this._manos.get(clave) ?? new Map();
    const deOtro = manos.size > (manos.has(quien) ? 1 : 0);
    manos.set(quien, valor);
    this._manos.set(clave, manos);
    if (!deOtro) this._hacer('pulsar', clave, valor, quien);
    this._contar(clave, 'pulsar', valor, quien);
  }

  soltar(clave, quien = AQUI) {
    const manos = this._manos.get(clave);
    if (!manos?.delete(quien)) return;
    if (!manos.size) {
      this._manos.delete(clave);
      this._hacer('soltar', clave, null, quien);
    }
    this._contar(clave, 'soltar', null, quien);
  }

  /** Un botón: se aprieta y ya está. */
  toque(clave, quien = AQUI) {
    this._hacer('pulsar', clave, true, quien);
    this._contar(clave, 'toque', true, quien);
  }

  /** Alguien se ha ido: nada de lo que tenía se queda sonando. */
  soltarTodo(quien) {
    for (const [clave, manos] of [...this._manos]) if (manos.has(quien)) this.soltar(clave, quien);
  }

  /** Lo que está pulsado ahora, lo tenga quien lo tenga: [[clave, valor], …] */
  bajadas() { return [...this._manos].map(([clave, manos]) => [clave, [...manos.values()][0]]); }

  /**
   * Lo que de verdad suena o se calla, venga de quien venga: con dos manos en una tecla, la primera que baja y la
   * última que sube. Se avisa antes de hacerlo.
   * @param {(clave: string, valor: *, quien: string) => void} fn - valor null al soltar
   * @returns {() => void} para dejar de oír
   */
  alSonar(fn) {
    this._alSonar.add(fn);
    return () => this._alSonar.delete(fn);
  }

  esta(clave) { return this._manos.has(clave); }

  /** ¿La tiene pulsada alguien que no sea este? */
  deOtroQue(clave, quien) { return [...this._manos.get(clave)?.keys() ?? []].some(q => q !== quien); }

  /** ¿La tiene pulsada alguien que no es de aquí? */
  deOtros(clave) {
    const manos = this._manos.get(clave);
    return !!manos && manos.size > (manos.has(AQUI) ? 1 : 0);
  }

  /** Lo que se tiene pulsado aquí: [[clave, valor], …] */
  deAqui() {
    return [...this._manos].filter(([, manos]) => manos.has(AQUI)).map(([clave, manos]) => [clave, manos.get(AQUI)]);
  }

  /** Cada gesto de este aparato, y los de la sesión que se reproduce en él. @returns {() => void} para dejar de oír */
  alGesto(fn) {
    this._alGesto.add(fn);
    return () => this._alGesto.delete(fn);
  }

  /** Cada vez que otro pulsa o suelta algo, para pintarlo. @returns {() => void} */
  alCambiar(fn) {
    this._alCambiar.add(fn);
    return () => this._alCambiar.delete(fn);
  }

  /** Claves que tienen pulsadas los demás. */
  ajenas() { return [...this._manos.keys()].filter(k => this.deOtros(k)); }

  _hacer(que, clave, valor, quien) {
    for (const fn of this._alSonar) fn(clave, valor, quien);
    const corte = clave.indexOf('/');
    try {
      this._actos.get(clave.slice(0, corte))?.[que]?.(clave.slice(corte + 1), valor, quien);
    } catch (e) {
      log.error(`Al ${que} ${clave}:`, e);
    }
  }

  _contar(clave, accion, valor, quien) {
    if (quien === AQUI || quien === SESION) for (const fn of this._alGesto) fn(clave, accion, valor, quien);
    if (quien !== AQUI) for (const fn of this._alCambiar) fn(clave, accion, quien);
  }
}

/** Los de este Synthi. */
export const pulsados = new Pulsados();
