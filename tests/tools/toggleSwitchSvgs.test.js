/**
 * Las dos piezas del interruptor (src/assets/knobs/toggle-switch-base.svg y
 * toggle-switch-lever.svg) salen de design/knobs/toggle-switch.svg con
 * scripts/tools/split-toggle-svg.mjs. Aquí se comprueba que están al día, que
 * cada una lleva su sombra dentro (el filtro ya no vive en la página, sino en
 * la imagen) y que ningún código de la web inserta el interruptor en línea.
 */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const { splitToggleSvg, SOURCE_SVG, OUTPUTS } = await import('../../scripts/tools/split-toggle-svg.mjs');

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

describe('Piezas del interruptor', () => {
  const source = readFileSync(SOURCE_SVG, 'utf8');
  const pieces = splitToggleSvg(source);

  it('las de src/ coinciden con las que genera el script desde design/', () => {
    for (const [piece, file] of Object.entries(OUTPUTS)) {
      assert.equal(readFileSync(file, 'utf8'), pieces[piece],
        `${path.basename(file)} no está al día: node scripts/tools/split-toggle-svg.mjs`);
    }
  });

  it('la tuerca lleva su grupo y su sombra, y no la palanca', () => {
    assert.match(pieces.base, /<g id="toggle-base">/);
    assert.match(pieces.base, /filter="url\(#shadowFilter\)"/);
    assert.doesNotMatch(pieces.base, /<g id="toggle-lever"/);
  });

  it('la palanca lleva su grupo y su sombra, y no la tuerca', () => {
    assert.match(pieces.lever, /<g id="toggle-lever" filter="url\(#leverShadowFilter\)">/);
    assert.doesNotMatch(pieces.lever, /<g id="toggle-base"/);
  });

  it('las dos conservan el viewBox del original, centrado en y = 100 (eje del volteo)', () => {
    const viewBox = source.match(/viewBox="([^"]+)"/)[1];
    assert.equal(viewBox, '48 7 104 186');
    const [, y, , h] = viewBox.split(' ').map(Number);
    assert.equal(y + h / 2, 100);
    for (const text of Object.values(pieces)) {
      assert.equal(text.match(/viewBox="([^"]+)"/)[1], viewBox);
    }
  });
});

describe('Ningún interruptor en línea en la web', () => {
  function jsFiles(dir) {
    return readdirSync(dir).flatMap((name) => {
      const full = path.join(dir, name);
      if (statSync(full).isDirectory()) return jsFiles(full);
      return name.endsWith('.js') ? [full] : [];
    });
  }

  it('src/ no carga toggle-switch.svg (con filtros vivos) en ningún sitio', () => {
    const offenders = jsFiles(path.join(ROOT, 'src/assets/js'))
      .filter((file) => /['"]assets\/knobs\/toggle-switch\.svg['"]/.test(readFileSync(file, 'utf8')))
      .map((file) => path.relative(ROOT, file));
    assert.deepEqual(offenders, []);
  });
});
