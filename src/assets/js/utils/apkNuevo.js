/**
 * Si hay publicada una versión de la aplicación de Android más nueva que esta. Solo mira: descargarla e
 * instalarla es cosa de quien la usa. Mientras no se publique ningún APK, no hay ninguna.
 *
 * @module utils/apkNuevo
 */

const PUBLICADAS = 'https://api.github.com/repos/mesjetiu/SynthiGME-web/releases?per_page=10';
const APK = /^synthigme-(\d+\.\d+\.\d+-\d{8}\.\d+)\.apk$/i;

const numeros = (version) => version.split(/[.-]/).map(Number);

/** @returns {boolean} Si `a` es posterior a `b` («0.10.0-20261225.1420») */
export function masNueva(a, b) {
  const [x, y] = [numeros(a), numeros(b)];
  const i = x.findIndex((n, k) => n !== (y[k] ?? 0));
  return i >= 0 && x[i] > (y[i] ?? 0);
}

/**
 * @param {string} actual - La versión que corre
 * @returns {Promise<{version: string, url: string}|null>} La más nueva, con la página para bajarla
 */
export async function buscarApk(actual) {
  const respuesta = await fetch(PUBLICADAS, { cache: 'no-cache' });
  if (!respuesta.ok) throw new Error(`GitHub: ${respuesta.status}`);
  let mejor = null;
  for (const { draft, assets, html_url: url } of await respuesta.json()) {
    if (draft) continue;
    for (const { name } of assets ?? []) {
      const version = name.match(APK)?.[1];
      if (version && masNueva(version, mejor?.version ?? actual)) mejor = { version, url };
    }
  }
  return mejor;
}
