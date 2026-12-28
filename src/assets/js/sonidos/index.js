/**
 * Abrir un sonido de ejemplo. Quita lo que hubiera, pero es un paso más del historial: con deshacer, o con el botón de
 * la tarjeta, vuelve todo, también lo grabado en el secuenciador.
 *
 * @module sonidos/index
 */

import { pulsados } from '../core/pulsados.js';
import { undoRedoManager } from '../state/undoRedoManager.js';
import { openKeyboard } from '../ui/keyboardWindow.js';
import { t } from '../i18n/index.js';
import { sonidoDe, textoDe } from './catalogo.js';
import { patchDe } from './montar.js';
import { ponerLoGrabado } from './loGrabado.js';
import { ofrecerTarjeta, ponerTarjeta } from './tarjeta.js';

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
    // Al abrir el primero el volumen tarda en volver, y el secuenciador corre mientras tanto: al volver, otra vez al principio
    await app._applyPatch(patch, { abrir: true, alPrincipio: (hora) => !!sonido.grabado && app._sequencerModule.volverAlPrincipio(hora) });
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
  if (sonido) ofrecerTarjeta(sonido, () => abrir(app, id));
  return !!sonido;
}
