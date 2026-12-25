/**
 * Los enchufes de la regleta (paneles A, B y C) y a qué fila o columna de las tablas de conexiones de Ajustes › Audio
 * corresponde cada uno. La lista es la del dibujo (utils/regletaMedidas.js); aquí se dice qué es cada cosa.
 *
 * De las tablas de lo que sale, el enchufe es la fila y el sitio la columna; de las de lo que entra, al revés.
 */

import { ENCHUFES_REGLETA } from '../utils/regletaMedidas.js';

const CLASES = {
  pan: { sale: true, tabla: 'stereoBusRouting' },
  out: { sale: true, tabla: 'outputRouting' },
  send: { sale: true, tabla: 'treatmentSendRouting' },
  return: { sale: false, tabla: 'treatmentReturnRouting', multi: 'treatmentReturnMultichannelRouting' },
  in: { sale: false, tabla: 'inputRouting', multi: 'inputMultichannelRouting' },
  mic: { sale: false, tabla: 'micRouting', multi: 'micMultichannelRouting' }
};

/** El número de su toma en el multicanal (multicanal.js, TOMAS): las mezclas, los canales y los envíos; entradas, retornos y micros. */
const PRIMERA_TOMA = { pan: 0, out: 4, send: 12, in: 0, return: 8, mic: 12 };

/**
 * @typedef {Object} Enchufe
 * @property {string} id 'out-3'
 * @property {string} panel
 * @property {'pan'|'out'|'send'|'return'|'in'|'mic'} clase
 * @property {number} indice desde 0
 * @property {boolean} sale del Synthi al sistema
 * @property {number} toma la suya en el multicanal
 * @property {{x,y,ancho,alto,cx,cy}} caja px de la placa
 */

/** @type {ReadonlyArray<Enchufe>} */
export const ENCHUFES = Object.freeze(Object.entries(ENCHUFES_REGLETA).flatMap(([panel, suyos]) =>
  Object.entries(suyos).map(([id, caja]) => {
    const [clase, numero] = id.split('-');
    const indice = Number(numero) - 1;
    return Object.freeze({ id, panel, clase, indice, sale: CLASES[clase].sale, toma: PRIMERA_TOMA[clase] + indice, caja });
  })));

export const enchufeDe = (id) => ENCHUFES.find(e => e.id === id) ?? null;
export const enchufesDe = (panel) => ENCHUFES.filter(e => e.panel === panel);

/** La tabla de conexiones en la que está, según haya multicanal o no. */
export const tablaDe = ({ clase }, multi) => (multi && CLASES[clase].multi) || CLASES[clase].tabla;

/** El cruce de un enchufe con un canal (o una toma) en su tabla. @returns {[number, number]} fila y columna */
export const cruceDe = ({ sale, indice }, canal) => (sale ? [indice, canal] : [canal, indice]);
