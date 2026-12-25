/**
 * Abrir un sonido de ejemplo. Quita lo que hubiera, pero es un paso más del historial: con deshacer, o con el botón de
 * la tarjeta, vuelve todo, también lo grabado en el secuenciador.
 *
 * @module sonidos/index
 */

import { encender } from '../encendido.js';
import { pulsados } from '../core/pulsados.js';
import { undoRedoManager } from '../state/undoRedoManager.js';
import { openKeyboard } from '../ui/keyboardWindow.js';
import { t } from '../i18n/index.js';
import { isEncendido } from '../utils/corriente.js';
import { sonidoDe, textoDe } from './catalogo.js';
import { patchDe } from './montar.js';
import { ponerLoGrabado } from './loGrabado.js';
import { ponerTarjeta } from './tarjeta.js';

const SIN_NOTA = '-';

/** @returns {Promise<boolean>} si se ha abierto */
export async function abrir(app, id) {
  const sonido = sonidoDe(id);
  if (!sonido) return false;
  // Con un tutorial en marcha, pregunta
  const { antesDeCargar } = app.patchBrowser;
  if (antesDeCargar && !(await antesDeCargar(t(textoDe(id, 'name'))))) return false;

  app.patchBrowser.close();
  const patch = patchDe(sonido, app);
  const paso = await undoRedoManager.registrar(async () => {
    ponerLoGrabado(app, { memoria: '', retenidas: { upper: SIN_NOTA, lower: SIN_NOTA } });
    await app._applyPatch(patch);
    if (sonido.grabado) pulsados.toque('boton/runForward');
  });
  // Para el autoguardado, y para que el audio arranque si estaba parado
  document.dispatchEvent(new CustomEvent('synth:userInteraction'));
  if (sonido.para === 'teclado') openKeyboard();

  ponerTarjeta(sonido, paso ? { volver: () => { undoRedoManager.volverA(paso); }, vale: () => undoRedoManager.sigue(paso) } : {});
  return true;
}

/** La tarjeta de un sonido que aún no se ha abierto, con su botón. @returns {boolean} si existe */
export function ofrecer(app, id) {
  const sonido = sonidoDe(id);
  if (!sonido) return false;
  // Girar la llave ya es pedir que suene
  const alEncender = () => { if (isEncendido()) escuchar(); };
  const soltar = () => document.removeEventListener('synth:encendidoChange', alEncender);
  const escuchar = () => {
    soltar();
    encender().catch(() => {});
    return abrir(app, id);
  };
  ponerTarjeta(sonido, { escuchar, alQuitar: soltar });
  document.addEventListener('synth:encendidoChange', alEncender);
  return true;
}
