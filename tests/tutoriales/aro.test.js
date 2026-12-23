/** Las ondas del aro: cuánto se extienden, y que solo se muevan con transform y opacity. */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import '../mocks/localStorage.mock.js';

const { alcanceDe, esRedondo } = await import('../../src/assets/js/tutoriales/aro.js');
const css = readFileSync(new URL('../../src/assets/css/main.css', import.meta.url), 'utf8');

describe('Tutoriales: las ondas del aro', () => {
  it('salen bastante del mando, también en un móvil, y sin llenar una pantalla grande', () => {
    assert.equal(alcanceDe(764, 324), 44);
    assert.equal(alcanceDe(1440, 810), 81);
    assert.equal(alcanceDe(3840, 2160), 96);
  });

  it('un mando, en un círculo; un deslizador, un aparato o un panel cuadrado, en un marco', () => {
    assert.deepEqual([esRedondo(40, 42, false), esRedondo(20, 90, false), esRedondo(780, 780, true)], [true, false, false]);
  });

  it('las animaciones de la luz son solo de transform y opacity: van fluidas en un móvil', () => {
    for (const nombre of ['tutorial-onda', 'tutorial-logro', 'tutorial-corre']) {
      const [, resto] = css.split(`@keyframes ${nombre} {`);
      assert.ok(resto, nombre);
      const cuerpo = resto.slice(0, resto.search(/\n}/));
      const propiedades = new Set([...cuerpo.matchAll(/([a-z-]+):/g)].map(m => m[1]));
      for (const p of propiedades) assert.ok(['transform', 'opacity'].includes(p), `${nombre}: ${p}`);
    }
  });

  it('a quien pide menos movimiento, sin animación', () => {
    const bloque = css.slice(css.lastIndexOf('@media (prefers-reduced-motion: reduce)'));
    assert.match(bloque, /tutorial-luz__onda[\s\S]*animation: none !important/);
  });
});
