/**
 * La textura fotográfica del pupitre (fase C del pupitre como imagen;
 * module_research/mueble/pupitre-foto.md, «Fase C»). La genera
 * design/mueble/foto/generar_pupitre_foto.py a partir de las fotos, en el
 * plano del pupitre en unidades de matriz: tiene que medir lo que mide el
 * pupitre (pupitreEnUnidades, redondeado hacia arriba), y es la pieza que la
 * vista de mueble pone bajo la perspectiva.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

import { pupitreEnUnidades } from '../../src/assets/js/utils/muebleGeometry.js';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const TEXTURA = 'src/assets/panels/mueble_pupitre_foto.webp';

/** Ancho y alto de un WebP (VP8, VP8L o VP8X), leídos de la cabecera. */
function tamanoWebp(buf) {
  assert.equal(buf.toString('ascii', 0, 4), 'RIFF');
  assert.equal(buf.toString('ascii', 8, 12), 'WEBP');
  const trozo = buf.toString('ascii', 12, 16);
  if (trozo === 'VP8X') {
    return { ancho: 1 + buf.readUIntLE(24, 3), alto: 1 + buf.readUIntLE(27, 3) };
  }
  if (trozo === 'VP8L') {
    const b = buf.readUInt32LE(21);
    return { ancho: (b & 0x3fff) + 1, alto: ((b >> 14) & 0x3fff) + 1 };
  }
  assert.equal(trozo, 'VP8 ');
  return { ancho: buf.readUInt16LE(26) & 0x3fff, alto: buf.readUInt16LE(28) & 0x3fff };
}

describe('textura fotográfica del pupitre', () => {
  const buf = readFileSync(path.join(RAIZ, TEXTURA));

  it('mide lo que el pupitre en unidades de matriz (una unidad, un píxel)', () => {
    const pu = pupitreEnUnidades();
    assert.deepEqual(tamanoWebp(buf), { ancho: Math.ceil(pu.ancho), alto: Math.ceil(pu.alto) });
  });

  it('pesa poco (es fondo: se baja con la página)', () => {
    assert.ok(buf.length < 200 * 1024, `${buf.length} bytes`);
  });

  it('es la pieza del pupitre en la vista de mueble', () => {
    // El lienzo del pupitre (ui/pupitreCanvas.js) la pinta de fondo
    const lienzo = readFileSync(path.join(RAIZ, 'src/assets/js/ui/pupitreCanvas.js'), 'utf8');
    assert.match(lienzo, /TEXTURA_PUPITRE = '\.\/assets\/panels\/mueble_pupitre_foto\.webp'/);
    const vista = readFileSync(path.join(RAIZ, 'src/assets/js/ui/muebleView.js'), 'utf8');
    assert.match(vista, /\['pupitre', TEXTURA_PUPITRE\]/);
  });

  it('el generador la escribe donde la busca la web', () => {
    const gen = readFileSync(path.join(RAIZ, 'design/mueble/foto/generar_pupitre_foto.py'), 'utf8');
    assert.match(gen, /'src', 'assets', 'panels', 'mueble_pupitre_foto\.webp'/);
  });
});
