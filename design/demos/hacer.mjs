/** Escribe las demos en src/assets/demos. `node design/demos/hacer.mjs [id…]` */
import { mkdir, writeFile } from 'node:fs/promises';
import { DEMOS } from '../../src/assets/js/demos/catalogo.js';
import { escribirSesion, leerSesion } from '../../src/assets/js/sesion/fichero.js';

const carpeta = new URL('../../src/assets/demos/', import.meta.url);

/** El texto del fichero de una demo, ya comprobado. */
export async function textoDeLaDemo(id) {
  const texto = escribirSesion((await import(`./${id}.mjs`)).default);
  leerSesion(texto);
  return texto;
}

if (process.argv[1]?.endsWith('hacer.mjs')) {
  await mkdir(carpeta, { recursive: true });
  for (const { id } of DEMOS.filter(d => process.argv.length < 3 || process.argv.includes(d.id))) {
    const texto = await textoDeLaDemo(id);
    await writeFile(new URL(`${id}.sesion.json`, carpeta), texto);
    console.log(`${id}: ${texto.split('\n').length - 3} eventos, ${(texto.length / 1024).toFixed(0)} KB`);
  }
}
