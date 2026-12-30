/**
 * El fichero de una sesión: lo que se ha hecho con el Synthi, y cuándo. No lleva sonido.
 *
 *   {
 *     formato: 'synthigme-sesion', version: 1,
 *     nombre, fecha (ISO), programa: la versión con que se grabó,
 *     duracion: ms,
 *     inicio: { patch, marcha, retenidas } | null,   cómo estaba todo al empezar
 *     claves: ['osc/1/frequency', 'tecla/upper/60', …],
 *     eventos: [[ms, clave, valor, origen?], …]
 *   }
 *
 * - `ms` se cuenta desde el principio, en milisegundos enteros: no es lo que ha pasado desde el evento
 *   anterior, así que el redondeo no se va sumando.
 * - `clave` es el sitio que ocupa en `claves`, y qué valor lleva depende de ella:
 *     un mando o un pin (sala/mandos.js, sala/puenteSynthi.js)   su valor; en un pin, su color o null
 *     tecla/…, gate/…, boton/… (core/pulsados.js)                el de pulsarla; null al soltarla
 *     patch                                                      { patch, marcha, retenidas }: se ha abierto otro
 *     parte                                                      1, 2, 3…: por qué parte va, en una demo
 *     /osc/3/frequency (empieza por barra)                       un mensaje OSC con sus argumentos: lo que
 *                                                                sale de un .seq de SuperCollider (seq.js)
 * - `origen` es de dónde vino (core/origen.js); si no está, de la mano.
 * - `demo`, solo en las demos (demos/catalogo.js): su id. De ahí sale el texto de cada parte.
 *
 * Una clave que no se conozca se salta: será de una versión más nueva. Si cambia lo que significa algo de
 * lo de arriba, sube `version`.
 *
 * @module sesion/fichero
 */

import { ORIGENES, MANO } from '../core/origen.js';

export const FORMATO = 'synthigme-sesion';
export const VERSION = 1;
export const EXTENSION = '.sesion.json';
export const CLAVE_PATCH = 'patch';
export const CLAVE_PARTE = 'parte';
/** Diez minutos moviendo diez mandos a la vez son 180 000. */
export const MAX_EVENTOS = 500000;
/** Un día: más es un fichero estropeado (ms). */
export const MAX_DURACION = 864e5;
const MAX_CLAVES = 20000;
const MAX_TEXTO = 200;

/** Un fichero que no vale. `codigo` dice por qué: 'ilegible' | 'patch' | 'otro' | 'version' | 'roto' */
export class SesionInvalida extends Error {
  constructor(codigo) {
    super(`Sesión no válida: ${codigo}`);
    this.codigo = codigo;
  }
}

const objeto = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const suelto = (v) => v === null || typeof v === 'boolean' || (typeof v === 'number' && Number.isFinite(v))
  || (typeof v === 'string' && v.length <= MAX_TEXTO);
const fotoValida = (f) => objeto(f) && objeto(f.patch?.modules);

function valorValido(clave, v) {
  if (clave === CLAVE_PATCH) return fotoValida(v);
  return suelto(v) || (clave.startsWith('/') && Array.isArray(v) && v.length <= 16 && v.every(suelto));
}

function eventosValidos({ claves, eventos, duracion }) {
  let antes = 0;
  for (const e of eventos) {
    if (!Array.isArray(e) || !Number.isFinite(e[0]) || e[0] < antes || e[0] > duracion) return false;
    const clave = claves[e[1]];
    if (clave === undefined || !valorValido(clave, e[2])) return false;
    if (e[3] !== undefined && !ORIGENES.has(e[3])) return false;
    antes = e[0];
  }
  return true;
}

/** ¿Es una sesión que se puede reproducir? Lo que llega de fuera no se da por bueno. @throws {SesionInvalida} */
export function comprobar(s) {
  if (!objeto(s)) throw new SesionInvalida('otro');
  if (s.formato !== FORMATO) throw new SesionInvalida(objeto(s.modules) ? 'patch' : 'otro');
  if (!Number.isInteger(s.version) || s.version < 1) throw new SesionInvalida('roto');
  if (s.version > VERSION) throw new SesionInvalida('version');
  const bien = Number.isFinite(s.duracion) && s.duracion >= 0 && s.duracion <= MAX_DURACION
    && (s.inicio === null || fotoValida(s.inicio))
    && Array.isArray(s.claves) && s.claves.length <= MAX_CLAVES
    && s.claves.every(k => typeof k === 'string' && k.length > 0 && k.length <= 64)
    && Array.isArray(s.eventos) && s.eventos.length <= MAX_EVENTOS && eventosValidos(s);
  if (!bien) throw new SesionInvalida('roto');
  return s;
}

/** @param {string} texto @returns {object} la sesión @throws {SesionInvalida} */
export function leerSesion(texto) {
  let datos;
  try {
    datos = JSON.parse(texto.replace(/^\uFEFF/, ''));
  } catch {
    throw new SesionInvalida('ilegible');
  }
  return comprobar(datos);
}

/** El texto del fichero: un evento por línea, que se pueda mirar y comparar. */
export function escribirSesion({ eventos, ...resto }) {
  const cabeza = JSON.stringify({ formato: FORMATO, version: VERSION, ...resto });
  return `${cabeza.slice(0, -1)},"eventos":[\n${eventos.map(e => JSON.stringify(e)).join(',\n')}\n]}\n`;
}

/** Apunta eventos, y va llenando la tabla de claves. */
export class Apuntador {
  constructor() {
    this.claves = [];
    this.eventos = [];
    this._sitios = new Map();
  }

  apuntar(ms, clave, valor, origen = MANO) {
    let sitio = this._sitios.get(clave);
    if (sitio === undefined) {
      sitio = this.claves.push(clave) - 1;
      this._sitios.set(clave, sitio);
    }
    this.eventos.push(origen === MANO ? [ms, sitio, valor] : [ms, sitio, valor, origen]);
  }
}
