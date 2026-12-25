/**
 * La entrada a los sonidos de ejemplo y a las demos (demos/): las opciones de ☰, el menú Archivo del escritorio, la ventana
 * de Patches y la dirección: `?sonido` abre la lista y `?sonido=<nombre>`, ese; `?demo` y `?demo=<id>`, igual con las demos.
 * Los catálogos se cargan la primera vez que hacen falta.
 *
 * @module sonidos/entrada
 */

import { createLogger } from '../utils/logger.js';

const log = createLogger('Sonidos');

/** Lo que pide el programa, el parámetro de la dirección, la pestaña de su lista y quién lo abre. */
const CLASES = [
  { pide: 'synth:demos', parametro: 'demo', ver: 'demos', cargar: () => import('../demos/index.js') },
  { pide: 'synth:sonidos', parametro: 'sonido', ver: 'sonidos', cargar: () => import('./index.js') }
];

/** La lista se pide con synth:sonidos o synth:demos y, con un nombre, se abre ese. */
export function iniciarSonidos(app) {
  for (const { pide, ver, cargar } of CLASES) {
    document.addEventListener(pide, (e) => {
      const id = e.detail?.id;
      (id ? cargar().then(m => m.abrir(app, id)) : app.patchBrowser.open({ ver }))
        .catch(err => log.error('No se ha podido abrir:', pide, id, err));
    });
  }
}

/**
 * Lo que pide la dirección. Un sonido no se abre solo: el navegador no deja sonar nada sin un toque, así que sale su
 * tarjeta con un botón. Con uno que no existe, la lista.
 * @returns {Promise<boolean>} si se pedía algo
 */
export async function elSonidoPedido(app, busqueda = globalThis.location?.search ?? '') {
  const pedido = new URLSearchParams(busqueda);
  const clase = app && CLASES.find(c => pedido.has(c.parametro));
  if (!clase) return false;
  const id = pedido.get(clase.parametro);
  try {
    if (!id || !(await clase.cargar()).ofrecer(app, id)) await app.patchBrowser.open({ ver: clase.ver });
  } catch (err) {
    log.error('No se ha podido abrir lo que pide la dirección:', id, err);
  }
  return true;
}
