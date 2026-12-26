/**
 * Las últimas órdenes: lo que se ha tocado en el Synthi, lo más nuevo delante, con tope. Lo seguido de un mismo mando es una sola.
 *
 * @module estado/ordenes
 */

import { PANELES } from './arbol.js';

export const TOPE = 100;
/** Dos mandos a la vez se van turnando: mientras no paren tanto rato (ms), cada uno sigue siendo una orden. */
const SEGUIDO_MS = 2000;
/** Más de estos de una vez no los ha movido una mano: van en una sola orden. */
const MUCHOS = 16;

const MODULOS = new Set(PANELES.flatMap(p => p.modulos.map(m => m.id)));
const NOTAS = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
const decimal = (v, cifras) => (typeof v === 'number' ? v.toFixed(cifras) : String(v));

/** Los que no llevan su nombre en la etiqueta: por el final de su clave, como está grabado en el panel */
const SIN_ETIQUETA = [
  [/^osc\/\d+\/range$/, 'Range', v => (v === 'hi' ? 'Hi' : 'Lo')],
  [/^joystick\/.*\/x$/, 'X', v => decimal(v, 2)],
  [/^joystick\/.*\/y$/, 'Y', v => decimal(v, 2)],
  [/^salida\/\d+\/level$/, 'Level', v => decimal(v, 1)],
  [/^salida\/\d+\/power$/, 'On/Off', v => v]
];

/** El módulo de una clave, por su nombre en PANELES. @returns {string|null} */
export function moduloDeClave(clave) {
  const partes = clave.replace(/^tecla\//, 'teclado/').replace(/^gate\//, 'env/').replace(/^boton\/.*/, 'secuenciador').split('/');
  for (let n = partes.length; n > 0; n--) {
    const id = partes.slice(0, n).join('/');
    if (MODULOS.has(id)) return id;
  }
  return null;
}

/**
 * Qué se ha tocado y cómo ha quedado. Los textos son los del panel; lo que se traduce lo pone la ventana según `tipo`.
 * @param {string} clave - sala/mandos.js, sala/puenteSynthi.js, core/pulsados.js
 * @param {*} valor
 * @param {{ etiqueta?: string|null, marca?: string|null }} [mando] - «Módulo: mando» o «Módulo: mando: posición», y lo que marca su dial
 * @returns {{ tipo: 'mando'|'pin'|'tecla'|'gate'|'boton'|'memoria'|'voltimetro'|'patch', modulo: string|null, mando?: string, valor?: string|boolean|null }|null} null, lo que no se cuenta
 */
export function leerOrden(clave, valor, { etiqueta, marca } = {}) {
  const modulo = moduloDeClave(clave);
  const [tipo, ...resto] = clave.split('/');
  if (tipo === 'patch') return { tipo, modulo };
  if (tipo === 'audio' || tipo === 'control') return { tipo: 'pin', modulo, valor };
  if (tipo === 'voltimetro') return { tipo, modulo, mando: resto[0], valor: valor === 'signal' ? 'Signal' : 'Control' };
  // La nota que se queda sonando la trae la tecla, y soltar no es otra orden
  if (resto.at(-1) === 'retenida' || (valor === null && (tipo === 'tecla' || tipo === 'gate'))) return null;
  if (tipo === 'tecla') return { tipo, modulo, valor: `${NOTAS[resto[1] % 12]}${Math.floor(resto[1] / 12) - 1}` };
  if (tipo === 'gate') return { tipo, modulo };
  if (tipo === 'boton') return { tipo, modulo, mando: resto[0].replace(/([A-Z])/g, ' $1').replace(/^./, c => c.toUpperCase()) };
  if (clave.startsWith('secuenciador/memoria/')) return { tipo: 'memoria', modulo };
  const suyo = SIN_ETIQUETA.find(([cual]) => cual.test(clave));
  if (suyo) return { tipo: 'mando', modulo, mando: suyo[1], valor: suyo[2](valor) };
  const partes = (etiqueta ?? '').split(': ');
  return {
    tipo: 'mando', modulo, mando: partes[1] ?? partes[0] ?? resto.at(-1),
    valor: partes[2] ?? marca ?? (typeof valor === 'boolean' ? valor : decimal(valor, 1))
  };
}

/** Lo que junta varias claves en una sola orden: las teclas de un teclado, y los trozos de la memoria */
const juntoA = (clave) => clave.replace(/^(tecla\/\w+|secuenciador\/memoria)\/.*/, '$1');

export class Ordenes {
  constructor() {
    /** Lo más nuevo, delante. @type {{ que: string, clave: string, origen: string, hora: number, tipo: string }[]} */
    this.lista = [];
    /** Cambia cada vez que se apunta algo */
    this.vez = 0;
  }

  /**
   * Lo que ha cambiado de una vez.
   * @param {[clave: string, valor: *, origen: string][]} cambios @param {number} hora - ms
   * @param {(clave: string) => { etiqueta?: string, marca?: string }} [mirarMando]
   */
  apuntar(cambios, hora, mirarMando = () => ({})) {
    if (cambios.length > MUCHOS) {
      this._poner({ que: `muchos/${this.vez}`, clave: '', origen: cambios[0][2], hora, tipo: 'muchos', modulo: null, valor: cambios.length });
      return;
    }
    for (const [clave, valor, origen] of cambios) {
      const orden = leerOrden(clave, valor, mirarMando(clave));
      if (orden) this._poner({ que: `${origen}:${juntoA(clave)}`, clave, origen, hora, ...orden });
    }
  }

  _poner(orden) {
    this.vez++;
    const i = this.lista.findIndex((o, n) => o.que === orden.que && (n === 0 || orden.hora - o.hora < SEGUIDO_MS));
    // La misma, puesta al día: quien la tenga pintada la reconoce
    const suya = i < 0 ? orden : Object.assign(this.lista.splice(i, 1)[0], orden);
    this.lista.unshift(suya);
    this.lista.length = Math.min(this.lista.length, TOPE);
  }
}
