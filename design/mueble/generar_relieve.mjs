#!/usr/bin/env node
// La tabla de los mandos en relieve, de design/mueble/mandos_panel7.json a la web. Solo los perfiles:
// dónde va cada mando lo dice panel7.blueprint.js (y las del JSON sirven para comprobarlo).
// Uso:  node design/mueble/generar_relieve.mjs
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const { perfiles } = JSON.parse(await readFile(path.join(AQUI, 'mandos_panel7.json'), 'utf8'));
const salida = path.join(AQUI, '../../src/assets/js/utils/perfilesMandos.js');
const tabla = Object.entries(perfiles).map(([tipo, tramos]) => `  ${tipo}: [\n${tramos.map(t => `    ${JSON.stringify(t)}`).join(',\n')}\n  ]`).join(',\n');
await writeFile(salida, `// Generado por design/mueble/generar_relieve.mjs desde design/mueble/mandos_panel7.json.
// No editar a mano: cambiar la tabla y volver a pasar el generador.
// La forma de los mandos del panel 7, en px del panel: discos y cajas apilados. De cada tramo, h, su
// altura sobre la chapa; r, su radio, o caja, [x0, y0, x1, y1], desde su base.

export const PERFILES_MANDOS = Object.freeze({
${tabla}
});
`);
console.log(path.relative(process.cwd(), salida));
