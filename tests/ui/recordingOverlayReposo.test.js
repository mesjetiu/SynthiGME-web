/**
 * Indicador de grabación: con la interfaz quieta no debe obligar a repintar.
 *
 * Estaba oculto solo con opacity:0 y con dos animaciones infinitas (el brillo,
 * que anima un box-shadow, y el pulso del punto) corriendo siempre. En Firefox
 * eso eran unos 5 pintados por segundo de la escena entera sin tocar nada, y en
 * Chrome, fotogramas en reposo y batería (medido el 11-dic-2026,
 * ESTRATEGIA-PLATAFORMAS.md, «Medido en escritorio»).
 *
 * Se fija que las animaciones solo existen con el indicador visible y que,
 * oculto, está fuera del pintado (visibility:hidden).
 */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const css = readFileSync(path.join(ROOT, 'src/assets/css/main.css'), 'utf8')
  .replace(/\/\*[\s\S]*?\*\//g, '');

/** Reglas de primer nivel (fuera de @media y @keyframes) cuyo selector es exactamente `selector`. */
function reglas(selector) {
  const out = [];
  const re = /([^{}]+)\{([^{}]*)\}/g;
  let m;
  while ((m = re.exec(css))) {
    const selectores = m[1].split(',').map((s) => s.trim().replace(/\s+/g, ' '));
    if (selectores.includes(selector)) out.push(m[2]);
  }
  return out;
}

const declara = (cuerpos, prop) => cuerpos.some((c) => new RegExp(`(^|;|\\s)${prop}\\s*:`).test(c));

describe('Indicador de grabación en reposo', () => {
  it('oculto, no se pinta: visibility hidden en la base y visible al grabar', () => {
    assert.ok(reglas('.recording-overlay').some((c) => /visibility\s*:\s*hidden/.test(c)));
    assert.ok(reglas('.recording-overlay--visible').some((c) => /visibility\s*:\s*visible/.test(c)));
  });

  it('el fundido de salida se conserva: la visibilidad cambia al final', () => {
    const base = reglas('.recording-overlay').join(';');
    assert.match(base, /visibility 0s linear 0\.3s/);
  });

  it('las animaciones no corren con el indicador oculto', () => {
    for (const sel of ['.recording-overlay__indicator', '.recording-overlay__dot']) {
      assert.equal(declara(reglas(sel), 'animation'), false, `${sel} no debe animarse sin grabar`);
    }
  });

  it('y siguen ahí mientras se graba', () => {
    assert.ok(declara(reglas('.recording-overlay--visible .recording-overlay__indicator'), 'animation'));
    assert.ok(declara(reglas('.recording-overlay--visible .recording-overlay__dot'), 'animation'));
  });
});
