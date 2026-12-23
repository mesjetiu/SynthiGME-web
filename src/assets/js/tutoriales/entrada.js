/**
 * La puerta de los tutoriales, provisional mientras no estén en los siete idiomas: solo los ve quien los
 * pide con `?tutorial` en la dirección (se recuerda; `?tutorial=0` lo olvida), que además abre el menú o,
 * si es el nombre de uno, ese. Lo demás se carga al abrir uno.
 *
 * @module tutoriales/entrada
 */

import { STORAGE_KEYS } from '../utils/constants.js';
import { createLogger } from '../utils/logger.js';

const log = createLogger('Tutoriales');
const cargar = () => import('./index.js');

/** El que se pide en la dirección: su nombre, '' si no dice cuál, o null si no se pide. */
function pedido(busqueda = globalThis.location?.search ?? '') {
  return new URLSearchParams(busqueda).get('tutorial');
}

/** ¿Se enseña el botón? */
export function tutorialesALaVista({ busqueda, almacen = globalThis.localStorage } = {}) {
  try {
    const cual = pedido(busqueda);
    if (cual === '0') almacen.removeItem(STORAGE_KEYS.TUTORIALES);
    else if (cual !== null) almacen.setItem(STORAGE_KEYS.TUTORIALES, '1');
    return almacen.getItem(STORAGE_KEYS.TUTORIALES) === '1';
  } catch {
    return false;
  }
}

/** El botón de la barra pide el menú con synth:aprender y, con un nombre, se pide ese tutorial. */
export function iniciarTutoriales(app) {
  document.addEventListener('synth:aprender', (e) => {
    cargar().then(m => (e.detail?.id ? m.abrir(app, e.detail.id) : m.abrirMenu(app)))
      .catch(err => log.error('No se ha podido abrir el tutorial:', err));
  });
}

/**
 * Con el Synthi ya a la vista. Quien cerró la página con un tutorial a medias elige entre seguirlo y
 * volver a lo suyo, y entonces no hay que preguntarle por la sesión anterior.
 * @returns {Promise<boolean>} si se ha ocupado ya de lo que había
 */
export async function alAbrir(app) {
  if (localStorage.getItem(STORAGE_KEYS.TUTORIAL_COPIA) === null) return false;
  return (await cargar()).retomar(app);
}

/** Lo que pide la dirección: un tutorial o, con ?tutorial a secas, el menú. */
export function abrirElPedido() {
  const id = pedido();
  if (id !== null && id !== '0') document.dispatchEvent(new CustomEvent('synth:aprender', { detail: { id } }));
}
