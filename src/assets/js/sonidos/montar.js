/**
 * De un sonido del catálogo a un patch entero: lo de fábrica, y encima sus mandos, sus pines y lo grabado. Se abre
 * por el mismo camino que cualquier otro patch.
 *
 * @module sonidos/montar
 */

import { mandosDe, ponerEnRuta } from '../sala/mandos.js';
import { celdaDe } from '../tutoriales/filas.js';
import { memoriaDe } from './memoria.js';
import { faderToGain, vcaGainToVoltage, isFaderLinearResponseEnabled } from '../utils/voltageConstants.js';

const FADER = /^salida\/\d\/level$/;
const MATRICES = { audio: 'matrixAudio', control: 'matrixControl' };
/** Lo que baja la tensión del fader en todo su recorrido. */
const RECORRIDO = -vcaGainToVoltage(0);

/** Un nivel del catálogo, donde quede el fader con la respuesta que tenga puesta cada cual. */
export function posicionDelFader(nivel, lineal = isFaderLinearResponseEnabled()) {
  return lineal || !(nivel > 0) ? nivel : 10 * (1 + vcaGainToVoltage(faderToGain(nivel, true)) / RECORRIDO);
}

/**
 * @param {object} sonido - del catálogo
 * @param {object} app
 * @returns {{ formatVersion: number, modules: object }}
 */
export function patchDe(sonido, app) {
  const patch = structuredClone(app._estadoDeFabrica);
  const mandos = mandosDe(app);
  for (const [clave, valor] of Object.entries(sonido.mandos)) {
    const ruta = mandos.get(clave)?.ruta;
    if (!ruta) throw new Error(`${sonido.id}: no hay mando ${clave}`);
    ponerEnRuta(patch, ruta, FADER.test(clave) ? posicionDelFader(valor) : valor);
  }
  for (const modulo of Object.values(MATRICES)) patch.modules[modulo] = { connections: [] };
  for (const [matriz, origen, destino, color] of sonido.pines) {
    const celda = celdaDe([matriz, origen, destino]);
    if (!celda) throw new Error(`${sonido.id}: no hay pin ${matriz} ${origen} → ${destino}`);
    patch.modules[MATRICES[matriz]].connections.push(color ? [celda.r, celda.c, color] : [celda.r, celda.c]);
  }
  patch.modules.sequencer = { ...patch.modules.sequencer, memoria: sonido.grabado ? memoriaDe(sonido.grabado) : '' };
  return patch;
}
