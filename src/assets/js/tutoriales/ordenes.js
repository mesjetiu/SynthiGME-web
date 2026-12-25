/**
 * Las órdenes que se le dan al programa, no al Synthi: deshacer, guardar un sonido, cargarlo y grabar. De cada una,
 * qué avisa de que se ha dado, dónde se da y cómo se da sola. En una meta: { pulsa: 'orden/guardar' }.
 *
 * Da igual por dónde llegue la orden (el botón, su atajo o el menú de la aplicación de escritorio): se oye lo que pasa.
 *
 * @module tutoriales/ordenes
 */

import { undoRedoManager } from '../state/undoRedoManager.js';

const emitir = (que) => () => document.dispatchEvent(new CustomEvent(que));

/** @type {Record<string, {evento: string, vale?: (e: CustomEvent) => boolean, boton: string}>} */
export const ORDENES = Object.freeze({
  // Sin nada que deshacer, no se ha deshecho nada
  deshacer: { evento: 'synth:undo', vale: () => undoRedoManager.canUndo, boton: '#btnUndo' },
  guardar: { evento: 'synth:patchGuardado', boton: '#btnPatches' },
  cargar: { evento: 'synth:patchCargado', boton: '#btnPatches' },
  grabar: { evento: 'synth:recordingChanged', vale: (e) => e.detail.recording, boton: '#btnRecord' },
  parar: { evento: 'synth:recordingChanged', vale: (e) => !e.detail.recording, boton: '#btnRecord' }
});

/** ¿Es de estas? @returns {string|null} su nombre */
export const ordenDe = (clave = '') => (clave.startsWith('orden/') ? clave.slice('orden/'.length) : null);

/** Avisa de cada orden que se dé. @returns {() => void} para dejar de oír */
export function oirOrdenes(alDarla) {
  const oyentes = Object.entries(ORDENES).map(([nombre, { evento, vale }]) => [evento, (e) => {
    if (!vale || vale(e)) alDarla(`orden/${nombre}`);
  }]);
  // En captura: antes de que deshacer gaste el historial
  for (const [evento, f] of oyentes) document.addEventListener(evento, f, { capture: true });
  return () => { for (const [evento, f] of oyentes) document.removeEventListener(evento, f, { capture: true }); };
}

const seVe = (el) => (el && el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden' ? el : null);

/**
 * El botón por el que se da: el suyo si está a la vista y, si no, el del menú, que lo lleva dentro.
 * @returns {HTMLElement|null} null con la ventana de los sonidos abierta: tapa los dos
 */
export function botonDe(nombre) {
  if (seVe(document.querySelector('.patch-browser-modal'))) return null;
  return seVe(document.querySelector(ORDENES[nombre].boton)) ?? seVe(document.querySelector('.mobile-quickbar__tab'));
}

/** La da el tutorial. */
export async function darOrden(app, nombre, sonido) {
  if (nombre === 'deshacer') emitir('synth:undo')();
  else if (nombre === 'guardar') await app.patchBrowser.guardarComo(sonido);
  else if (nombre === 'cargar') await app.patchBrowser.cargarElUltimo();
  else if ((nombre === 'grabar') !== app._recordingEngine.isRecording) emitir('synth:toggleRecording')();
}
