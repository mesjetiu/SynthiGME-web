/**
 * Lo que citan los documentos que se leen antes de tocar nada tiene que existir: es lo primero que envejece
 * cuando se parte o se renombra un fichero, y quien lo lee no tiene cómo saberlo.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { TUTORIALES } from '../../src/assets/js/tutoriales/catalogo.js';
import { SONIDOS } from '../../src/assets/js/sonidos/catalogo.js';
import { DEMOS } from '../../src/assets/js/demos/catalogo.js';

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

// Lo que lee quien llega de fuera: un enlace roto ahí no lo ve nadie de dentro
describe('Los documentos para fuera', () => {
  const HAY = { tutorial: TUTORIALES, sonido: SONIDOS, demo: DEMOS };
  for (const documento of ['README.md', 'AYUDA.md', 'DOCUMENTACION.md']) it(`${documento} enlaza solo a lo que existe`, () => {
    const texto = readFileSync(join(RAIZ, documento), 'utf8');
    const enlaces = [...texto.matchAll(/\]\(([^)\s]+)\)|(?:src|href)="([^"]+)"/g)].map((m) => m[1] ?? m[2]);
    const rotos = enlaces.filter((enlace) => {
      if (!/^https?:/.test(enlace)) return !enlace.startsWith('#') && !existsSync(join(RAIZ, enlace.split('#')[0]));
      if (!enlace.startsWith('https://mesjetiu.github.io/SynthiGME-web/')) return false;
      return [...new URL(enlace).searchParams].some(([clase, id]) => !HAY[clase]?.some((x) => x.id === id));
    });
    assert.deepEqual(rotos, []);
  });

  it('los «más de sesenta» tutoriales del README siguen siendo más de sesenta', () => {
    assert.match(readFileSync(join(RAIZ, 'README.md'), 'utf8'), /más de sesenta tutoriales/);
    assert.ok(TUTORIALES.length > 60, `hay ${TUTORIALES.length}`);
  });
});
