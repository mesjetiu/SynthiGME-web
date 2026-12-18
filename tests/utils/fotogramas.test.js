/**
 * El contador de fotogramas de la vista general (utils/fotogramas.js y
 * ui/contadorVista.js, `?contador=1`): tiene que dar los mismos números que las
 * páginas de prueba de techo, que son las que decidieron pasar a WebGL, y
 * partir bien los gestos mirando solo si la vista cambia.
 */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import * as app from '../../src/assets/js/utils/fotogramas.js';
import * as techo from '../../src/pruebas/techo/nucleo.js';
import { contadorPedido } from '../../src/assets/js/ui/contadorVista.js';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

describe('Contador: las mismas cuentas que las páginas de techo', () => {
  const casos = [
    [],
    [0, 8],
    [0, 8, 16, 25, 33, 41],
    [0, 8, 16, 60, 68, 77, 85, 120, 128],
    Array.from({ length: 200 }, (_, i) => i * 16.7 + (i % 37 === 0 ? 9 : 0))
  ];
  it('resumen y línea iguales, con periodo medido y sin él', () => {
    assert.equal(app.LARGO, techo.LARGO);
    for (const c of casos) {
      for (const periodo of [0, 8.3, 16.7]) {
        const a = app.resumirFotogramas(c, periodo);
        const b = techo.resumirFotogramas(c, periodo);
        assert.deepEqual(a, b);
        if (!a) continue;
        const quien = { tipo: 'dedos', de: 1, a: 5.94 };
        assert.equal(app.lineaDeResumen({ ...a, ...quien }), techo.lineaDeResumen({ ...b, ...quien }));
      }
    }
  });
});

describe('Contador: parte los gestos', () => {
  const PASO = 10;
  /** Corre fotogramas; `vista(i)` da { firma, veces, dedos }. `dt(i)`, lo que tarda en llegar el i. */
  function correr(m, n, vista, { t = 1000, dt = () => PASO } = {}) {
    const salen = [];
    for (let i = 0; i < n; i++) {
      t += dt(i);
      const r = m.fotograma(t, { tipo: 'dedos', dedos: false, veces: 1, ...vista(i) });
      if (r) salen.push(r);
    }
    return { t, salen };
  }

  it('en reposo mide la pantalla y no saca nada', () => {
    const m = app.crearMedidor();
    const { salen } = correr(m, 100, () => ({ firma: 'a' }));
    assert.deepEqual(salen, []);
    assert.equal(m.periodo(), PASO);
  });

  it('un gesto: del fotograma anterior al primer cambio al siguiente al último, de una escala a otra', () => {
    const m = app.crearMedidor();
    const { t } = correr(m, 30, () => ({ firma: 'a' }));
    // El primer fotograma del gesto tarda 50 ms (el trabajo de empezar): tiene que contar
    const { salen } = correr(m, 60, i => ({ firma: i < 20 ? `g${i}` : 'g19', veces: i < 20 ? 1 + (i + 1) * 0.1 : 3 }),
      { t, dt: i => (i === 0 ? 50 : PASO) });
    assert.equal(salen.length, 1);
    const g = salen[0];
    assert.equal(g.de, 1);
    assert.ok(Math.abs(g.a - 3) < 1e-9);
    assert.equal(g.peor, 50);
    assert.equal(g.largos, 1);
    assert.equal(g.n, 21, 'ni la espera para darlo por acabado, ni lo de después');
  });

  it('lo que se atasca ya parado no cuenta en el gesto', () => {
    const m = app.crearMedidor();
    const { t } = correr(m, 30, () => ({ firma: 'a' }));
    const { salen } = correr(m, 40, i => ({ firma: `g${Math.min(i, 10)}` }), { t, dt: i => (i === 20 ? 90 : PASO) });
    assert.equal(salen.length, 1);
    assert.equal(salen[0].peor, PASO);
  });

  it('con un dedo puesto y quieto, el gesto sigue', () => {
    const m = app.crearMedidor();
    const { t } = correr(m, 30, () => ({ firma: 'a' }));
    const quieto = (i) => ({ firma: i < 10 ? `g${i}` : i < 60 ? 'g9' : `h${Math.min(i, 70)}`, dedos: i < 75 });
    const { salen } = correr(m, 120, quieto, { t });
    assert.equal(salen.length, 1);
    assert.ok(salen[0].n > 60);
  });

  it('con la pestaña oculta a medias, se tira', () => {
    const m = app.crearMedidor();
    const { t } = correr(m, 30, () => ({ firma: 'a' }));
    correr(m, 5, i => ({ firma: `g${i}` }), { t });
    m.cortar();
    const { salen } = correr(m, 40, () => ({ firma: 'z' }), { t: t + 60000 });
    assert.deepEqual(salen, []);
    assert.equal(m.enGesto(), false);
  });

  it('un salto suelto (el encaje al arrancar) no es un gesto', () => {
    const m = app.crearMedidor();
    const { salen } = correr(m, 80, i => ({ firma: i < 30 ? 'a' : 'b' }));
    assert.deepEqual(salen, []);
  });

  it('la prueba automática se junta en una línea', () => {
    const r = (x) => ({ tipo: 'auto', de: 1, a: 3, n: 100, dur: 1000, fps: 100, peor: 12, p95: 11, largos: 1, periodo: 10, ...x });
    const j = app.juntarTramos([r({}), r({ a: 5, peor: 40, largos: 4, dur: 3000 })]);
    assert.deepEqual([j.n, j.dur, j.fps, j.peor, j.largos, j.a], [200, 4000, 50, 40, 5, 5]);
    assert.equal(app.juntarTramos([]), null);
  });
});

describe('Contador: solo si se pide', () => {
  const almacen = () => {
    const m = new Map();
    return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: k => m.delete(k) };
  };

  it('?contador=1 lo pone y se recuerda; ?contador=0 lo quita', () => {
    const a = almacen();
    assert.equal(contadorPedido({ busqueda: '', almacen: a }), false);
    assert.equal(contadorPedido({ busqueda: '?contador=1', almacen: a }), true);
    assert.equal(contadorPedido({ busqueda: '', almacen: a }), true);
    assert.equal(contadorPedido({ busqueda: '?hibrida=0&contador=0', almacen: a }), false);
    assert.equal(contadorPedido({ busqueda: '', almacen: a }), false);
    assert.equal(contadorPedido({ busqueda: '?contador=1', almacen: null }), true);
  });

  it('la aplicación solo lo monta si se pidió, tras la navegación', () => {
    const js = readFileSync(path.join(RAIZ, 'src/assets/js/app.js'), 'utf8');
    assert.match(js, /initViewportNavigation\(\);\s*(\/\/[^\n]*\n\s*)*if \(contadorPedido\(\)\) iniciarContadorVista\(\);/);
  });
});
