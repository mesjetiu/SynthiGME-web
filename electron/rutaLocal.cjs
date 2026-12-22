/**
 * Qué fichero de la carpeta corresponde a lo que pide la ventana al servidor local, o null si
 * no hay ninguno. Lo de fuera de la carpeta no existe, se pida como se pida.
 */
const path = require('path');
const { statSync } = require('fs');

/** @param {string} carpeta @param {string} url - la ruta tal como llega en la petición */
function rutaLocal(carpeta, url) {
  let pedida;
  try {
    pedida = decodeURIComponent(url.split(/[?#]/)[0]);
  } catch {
    return null; // un % mal puesto
  }
  if (pedida.includes('\0')) return null;
  const raiz = path.resolve(carpeta);
  let fichero = path.join(raiz, pedida);
  if (fichero !== raiz && !fichero.startsWith(raiz + path.sep)) return null;
  const que = (f) => statSync(f, { throwIfNoEntry: false });
  if (que(fichero)?.isDirectory()) fichero = path.join(fichero, 'index.html');
  return que(fichero)?.isFile() ? fichero : null;
}

module.exports = { rutaLocal };
