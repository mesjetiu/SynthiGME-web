/**
 * Guardar y abrir ficheros. **Todos pasan por aquí** (patches, grabaciones, mapas MIDI…): la aplicación de
 * Android no atiende las descargas de una página, y sin esto se pierden sin decir nada. Lo vigila
 * tests/utils/ficheros.test.js.
 *
 * - En el navegador, una descarga; en el escritorio también, y se espera a saber si se ha guardado o cancelado.
 * - En Android, a Descargas, y se ofrece compartirlo.
 *
 * @module utils/ficheros
 */

import { t } from '../i18n/index.js';
import { ConfirmDialog } from '../ui/confirmDialog.js';
import { showToast } from '../ui/toast.js';
import { enAndroid, nativo } from './entorno.js';
import { createLogger } from './logger.js';

const log = createLogger('Ficheros');

/**
 * En el móvil manda el tipo, y un .json recibido por mensajería o bajado de la nube llega como texto o como
 * binario: sin esos dos no se puede ni elegir.
 */
const JSON_COMO_LLEGUE = '.json,application/json,text/plain,application/octet-stream';

/** Lo que pasa de una vez a Android, que solo admite texto: múltiplo de 3, para que base64 no rellene. */
export const TROZO = 3 * 256 * 1024;

/** Con margen: en un móvil lento, o si pregunta dónde guardarlo, 1 s no bastaba. */
const SOLTAR_MS = 60000;

/**
 * No rechaza nunca: si no se puede, avisa y devuelve false.
 * @param {string} nombre - Con su extensión
 * @param {string|Blob} contenido
 * @param {string} [tipo] - Si es texto; un Blob ya trae el suyo
 * @returns {Promise<boolean>} Si ha quedado guardado (en el navegador, si se ha podido pedir la descarga)
 */
export async function guardarFichero(nombre, contenido, tipo = 'application/json') {
  try {
    const blob = contenido instanceof Blob ? contenido : new Blob([contenido], { type: tipo });
    return await (enAndroid() ? aDescargas(nombre, blob) : descargar(nombre, blob));
  } catch (err) {
    log.error(`No se ha podido guardar ${nombre}:`, err);
    showToast(t('files.saveError', { name: nombre }), { level: 'error', duration: 8000 });
    return false;
  }
}

async function descargar(nombre, blob) {
  const url = URL.createObjectURL(blob);
  const enlace = document.createElement('a');
  enlace.href = url;
  enlace.download = nombre;
  enlace.style.display = 'none';
  document.body.appendChild(enlace);
  // Al turno siguiente: con un diálogo abierto, el clic inmediato no siempre llegaba
  await new Promise(r => setTimeout(r, 0));
  const fin = window.descargasAPI ? alAcabar(url) : null;
  enlace.click();
  document.body.removeChild(enlace);
  if (fin) {
    const estado = await fin;
    URL.revokeObjectURL(url);
    if (estado !== 'completed' && estado !== 'cancelled') throw new Error(`descarga: ${estado}`);
    return estado === 'completed';
  }
  setTimeout(() => URL.revokeObjectURL(url), SOLTAR_MS).unref?.();
  return true;
}

/** En el escritorio se sabe cómo acaba: cancelar el diálogo no es haber guardado. */
const alAcabar = (url) => new Promise((resolve) => {
  const baja = window.descargasAPI.alAcabar((fin) => { if (fin.url === url) { baja(); resolve(fin.estado); } });
});

const enBase64 = (blob) => new Promise((resolve, reject) => {
  const lector = new FileReader();
  lector.onload = () => resolve(lector.result.slice(lector.result.indexOf(',') + 1));
  lector.onerror = () => reject(lector.error);
  lector.readAsDataURL(blob);
});

async function aDescargas(nombre, blob) {
  const { id } = await nativo('empezarFichero', { nombre });
  if (!id) return false; // En los Android viejos pregunta dónde, y se ha cancelado
  let guardado;
  try {
    for (let i = 0; i < blob.size; i += TROZO) {
      await nativo('escribirFichero', { id, datos: await enBase64(blob.slice(i, i + TROZO)) });
    }
    guardado = await nativo('acabarFichero', { id });
  } catch (err) {
    // Que no quede uno a medias con cara de estar entero
    await nativo('tirarFichero', { id }).catch(e => log.warn('Y no se ha podido borrar lo escrito:', e));
    throw err;
  }
  ofrecerCompartir(id, guardado).catch(err => {
    log.error('No se ha podido compartir:', err);
    showToast(t('files.shareError'), { level: 'error', duration: 8000 });
  });
  return true;
}

/** Ya está guardado: se puede cerrar sin perder nada. */
async function ofrecerCompartir(id, { nombre, enDescargas }) {
  const { confirmed } = await ConfirmDialog.show({
    title: t(enDescargas ? 'files.savedInDownloads' : 'files.saved'),
    message: nombre,
    confirmText: t('files.share'),
    cancelText: t('common.close')
  });
  if (confirmed) await nativo('compartirFichero', { id });
}

/**
 * Pide un fichero a quien lo usa.
 * @param {string} [accept]
 * @returns {Promise<File|null>} null si no se elige ninguno
 */
export function elegirFichero(accept = JSON_COMO_LLEGUE) {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = accept;
    input.style.display = 'none';
    input.oncancel = () => { input.remove(); resolve(null); };
    input.onchange = () => { input.remove(); resolve(input.files[0] ?? null); };
    // Dentro del documento: hay navegadores móviles que, suelto, no avisan
    document.body.appendChild(input);
    input.click();
  });
}
