/** Los halos del flujo de señal sobre los paneles que pinta la vista híbrida: de lejos también se ven. */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';
import '../mocks/localStorage.mock.js';

const { HaloLienzo, medidasDelHalo, queHalo } = await import('../../src/assets/js/ui/haloLienzo.js');
const css = readFileSync(new URL('../../src/assets/css/main.css', import.meta.url), 'utf8');
const con = (...clases) => ({ classList: { contains: (c) => clases.includes(c) } });

describe('Halos sobre el lienzo', () => {
  it('cada uno, del color que tendría en el panel vivo', () => {
    assert.deepEqual(queHalo(con('signal-flow-source')), { color: 'fuente', pin: false });
    assert.deepEqual(queHalo(con('signal-flow-dest')), { color: 'destino', pin: false });
    assert.deepEqual(queHalo(con('signal-flow-both')), { color: 'ambos', pin: false });
    assert.deepEqual(queHalo(con('signal-flow-pin-source')), { color: 'fuente', pin: true });
    assert.deepEqual(queHalo(con('signal-flow-pin-dest')), { color: 'destino', pin: true });
    assert.equal(queHalo(con('synth-module')), null);
  });

  it('un aparato, a su tamaño; el halo encoge con la vista, pero de lejos se sigue viendo', () => {
    const caja = { x: 10, y: 20, w: 100, h: 50 };
    assert.deepEqual(medidasDelHalo(caja, 1, false), { ...caja, ancho: 12, difuso: 18 });
    assert.deepEqual(medidasDelHalo(caja, 0.1, false), { ...caja, ancho: 4, difuso: 9 });
  });

  it('un pin de lejos es un punto que se ve, en su mismo centro', () => {
    const m = medidasDelHalo({ x: 100, y: 200, w: 1, h: 1 }, 0.1, true);
    assert.deepEqual([m.x + m.w / 2, m.y + m.h / 2, m.w], [100.5, 200.5, 5]);
  });

  it('sin la vista híbrida no pinta nada: los del panel ya se ven', () => {
    globalThis.document = new JSDOM('').window.document;
    const h = new HaloLienzo();
    h.poner([con('signal-flow-source')]);
    assert.equal(document.querySelector('.flujo-halos'), null);
    h.quitar();
  });

  it('no se lleva el ratón, y cada color tiene su regla', () => {
    assert.match(css, /\.flujo-halos \{[^}]*pointer-events: none/);
    for (const c of ['fuente', 'destino', 'ambos']) assert.ok(css.includes(`.flujo-halo--${c}`), c);
  });
});
