/**
 * La entrada a los sonidos de ejemplo: la opción de ☰, el menú Archivo del escritorio, la ventana de Patches y la
 * dirección: `?sonido` abre la lista y `?sonido=<nombre>`, ese; `?demo=<id>`, una demo (demos/). El catálogo se carga la primera vez que hace falta.
 *
 * @module sonidos/entrada
 */

import { createLogger } from '../utils/logger.js';

const log = createLogger('Sonidos');
const cargar = () => import('./index.js');

/** La lista se pide con synth:sonidos y, con un nombre, se abre ese. */
export function iniciarSonidos(app) {
  document.addEventListener('synth:sonidos', (e) => {
    const id = e.detail?.id;
    (id ? cargar().then(m => m.abrir(app, id)) : app.patchBrowser.open({ ejemplos: true }))
      .catch(err => log.error('No se ha podido abrir el sonido:', err));
  });
}

/**
 * Lo que pide la dirección. Un sonido no se abre solo: el navegador no deja sonar nada sin un toque, así que sale su
 * tarjeta con un botón.
 * @returns {Promise<boolean>} si se pedía algo
 */
export async function elSonidoPedido(app, busqueda = globalThis.location?.search ?? '') {
  const pedido = new URLSearchParams(busqueda);
  if (!app) return false;
  const demo = pedido.get('demo');
  if (demo) {
    try {
      if ((await import('../demos/index.js')).ofrecer(app, demo)) return true;
      log.warn('No hay ninguna demo que se llame', demo);
    } catch (err) {
      log.error('No se ha podido abrir la demo de la dirección:', err);
    }
  }
  const id = pedido.get('sonido');
  if (id === null) return false;
  try {
    if (!id || !(await cargar()).ofrecer(app, id)) await app.patchBrowser.open({ ejemplos: true });
  } catch (err) {
    log.error('No se ha podido abrir el sonido de la dirección:', err);
  }
  return true;
}
