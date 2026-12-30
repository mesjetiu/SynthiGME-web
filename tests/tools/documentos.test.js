/**
 * Lo que citan los documentos que se leen antes de tocar nada tiene que existir: es lo primero que envejece
 * cuando se parte o se renombra un fichero, y quien lo lee no tiene cómo saberlo.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), '../..');

// Lo escribe el build, o es de cada máquina
const GENERADOS = new Set(['build-info.json', 'REQUIREMENTS.md', 'sw.js', 'CLAUDE.local.md'])

// El módulo inventado de la guía
const DE_EJEMPLO = /my_?module/i;

const DOCUMENTOS = ['ARCHITECTURE.md', 'CLAUDE.md', 'HOJA-DE-RUTA.md', 'MODULE-CREATION-GUIDE.md', 'MULTICHANNEL.md', 'QUE-FALTA.md', 'REFACTORING.md', 'TODO.md'];

function ficheros(carpeta) {
  return readdirSync(join(RAIZ, carpeta), { recursive: true }).map((ruta) => basename(ruta));
}

describe('Los documentos que mandan', () => {
  for (const documento of DOCUMENTOS) it(`${documento} no cita ficheros que ya no están`, () => {
    const hay = new Set([
      ...readdirSync(RAIZ),
      ...['src', 'electron', 'scripts', 'tests', 'design', 'module_research', 'capacitor'].flatMap(ficheros)
    ]);
    assert.ok(hay.has('vistaHibrida.js'), 'no se ha leído src/assets/js');

    const texto = readFileSync(join(RAIZ, documento), 'utf8');
    const citados = texto.match(/(?<![\w.*<>…-])[\w][\w.-]*\.(?:m?js|cjs|css|ya?ml|json|html|md)\b/g) ?? [];
    const perdidos = [...new Set(citados)].filter(
      (nombre) => !DE_EJEMPLO.test(nombre) && !hay.has(nombre) && !GENERADOS.has(nombre) && nombre !== 'Node.js'
    );
    assert.deepEqual(perdidos, []);
  });
});
