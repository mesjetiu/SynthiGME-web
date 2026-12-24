/**
 * Lo que ARCHITECTURE.md cita tiene que existir: es lo primero que envejece
 * cuando se parte o se renombra un fichero, y quien lo lee no tiene cómo saberlo.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), '../..');

// Lo escribe el build, o es de cada máquina
const GENERADOS = new Set(['build-info.json', 'REQUIREMENTS.md', 'sw.js']);

function ficheros(carpeta) {
  return readdirSync(join(RAIZ, carpeta), { recursive: true }).map((ruta) => basename(ruta));
}

describe('ARCHITECTURE.md', () => {
  it('no cita ficheros que ya no están', () => {
    const hay = new Set([
      ...readdirSync(RAIZ),
      ...['src', 'electron', 'scripts', 'tests', 'design', 'module_research'].flatMap(ficheros)
    ]);
    assert.ok(hay.has('vistaHibrida.js'), 'no se ha leído src/assets/js');

    const texto = readFileSync(join(RAIZ, 'ARCHITECTURE.md'), 'utf8');
    const citados = texto.match(/(?<![\w.*<>…-])[\w][\w.-]*\.(?:m?js|cjs|css|ya?ml|json|html|md)\b/g);
    const perdidos = [...new Set(citados)].filter(
      (nombre) => !hay.has(nombre) && !GENERADOS.has(nombre) && nombre !== 'Node.js'
    );
    assert.deepEqual(perdidos, []);
  });
});
