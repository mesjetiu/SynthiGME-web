/**
 * La entrada a los tutoriales: «Aprender» en ☰, el menú Ayuda del escritorio, la invitación de la primera
 * visita y la dirección: `?tutorial` abre el menú y `?tutorial=<nombre>`, ese. Lo demás se carga al abrir uno.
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

/** El menú se pide con synth:aprender y, con un nombre, se pide ese tutorial. */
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

/**
 * Lo que pide la dirección: un tutorial o, con ?tutorial a secas, el menú.
 * @returns {boolean} si se pedía algo
 */
export function abrirElPedido() {
  const id = pedido();
  if (id === null) return false;
  document.dispatchEvent(new CustomEvent('synth:aprender', { detail: { id } }));
  return true;
}

/** A quien llega por primera vez, sin nada más en pantalla: la invitación al primer tutorial. */
export function invitarAlPrimero() {
  return import('./invitacion.js').then(m => m.invitar()).catch(err => log.error('No se ha podido invitar:', err));
}
