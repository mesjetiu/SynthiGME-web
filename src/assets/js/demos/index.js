/**
 * Abrir una demo: una sesión que ya viene hecha (assets/demos/), y se toca sola. La pone y la para sesion/index.js, y
 * es un solo paso del historial: con deshacer vuelve lo que había.
 *
 * @module demos/index
 */

import { t } from '../i18n/index.js';
import { leerSesion } from '../sesion/fichero.js';
import { posicionDelFader } from '../sonidos/montar.js';
import { ofrecerTarjeta } from '../sonidos/tarjeta.js';
import { showToast } from '../ui/toast.js';
import { createLogger } from '../utils/logger.js';
import { demoDe, textoDe } from './catalogo.js';

const log = createLogger('Demos');
const NIVEL = /^salida\/\d\/level$/;

/** Los niveles de salida, donde quede el fader con la respuesta que tenga puesta cada cual, como en los sonidos. */
export function conSusFaders(sesion, posicion = posicionDelFader) {
  const niveles = new Set(sesion.claves.flatMap((clave, i) => (NIVEL.test(clave) ? [i] : [])));
  return { ...sesion, eventos: sesion.eventos.map(e => (niveles.has(e[1]) ? [e[0], e[1], posicion(e[2]), ...e.slice(3)] : e)) };
}

async function pedir(id) {
  const respuesta = await fetch(`./assets/demos/${id}.sesion.json`);
  if (!respuesta.ok) throw new Error(`${id}: ${respuesta.status}`);
  return conSusFaders(leerSesion(await respuesta.text()));
}

let abriendo = false;

/** @param {Function} [alTenerla] - ya se ha cargado, y se va a poner. @returns {Promise<boolean>} si se ha puesto */
export async function abrir(app, id, alTenerla) {
  if (!demoDe(id) || abriendo) return false;
  abriendo = true;
  try {
    let sesion;
    try {
      sesion = await pedir(id);
    } catch (e) {
      // Sin conexión solo está la que ya se haya abierto alguna vez
      log.error('No se ha podido cargar la demo:', e);
      showToast(t('demos.failed'), { level: 'error', duration: 8000 });
      return false;
    }
    alTenerla?.();
    app.patchBrowser?.close();
    return await app.sesiones.ponerDemo({ ...sesion, nombre: t(textoDe(id, 'name')) });
  } finally {
    abriendo = false;
  }
}

/** La tarjeta de una demo, con su botón: sin un toque, el navegador no la deja sonar. @returns {boolean} si existe */
export function ofrecer(app, id) {
  const demo = demoDe(id);
  if (!demo) return false;
  const quitar = ofrecerTarjeta(demo, () => abrir(app, id, () => quitar()), { textoDe, otros: { pide: 'synth:demos', clave: 'demos.all' } });
  return true;
}
