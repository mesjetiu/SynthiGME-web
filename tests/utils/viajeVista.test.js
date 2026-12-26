import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { MANERAS, MANERA_DE_SERIE, crearViaje } from '../../src/assets/js/utils/viajeVista.js';
import { APLANADO, aplanadoEnCurso, clavesAplanado } from '../../src/assets/js/utils/muebleGeometry.js';

const V = { w: 1000, h: 800 };
const vista = (scale, cx, cy) => ({ scale, offsetX: V.w / 2 - cx * scale, offsetY: V.h / 2 - cy * scale });
const lejos = vista(0.5, 1000, 800);
const cerca = vista(2, 400, 500);

describe('Los viajes automáticos de la vista (utils/viajeVista.js)', () => {
  it('sale y llega exactamente a donde se le dice', () => {
    for (const m of Object.values(MANERAS)) {
      const v = crearViaje(lejos, cerca, V, m);
      assert.deepEqual(v.en(0), lejos);
      assert.deepEqual(v.en(1), cerca);
      for (const [t, ref] of [[1e-5, lejos], [1 - 1e-5, cerca]]) {
        for (const c of ['scale', 'offsetX', 'offsetY']) assert.ok(Math.abs(v.en(t)[c] - ref[c]) < 0.01, `${c} en ${t}`);
      }
    }
  });

  it('las curvas arrancan y frenan sin tirón, y nunca van hacia atrás', () => {
    for (const { curva } of Object.values(MANERAS)) {
      const h = 1e-3;
      assert.ok(Math.abs(curva(0)) < 1e-12 && Math.abs(curva(1) - 1) < 1e-12);
      assert.ok(curva(h) / h < 1e-4 && (1 - curva(1 - h)) / h < 1e-4, 'velocidad cero en las puntas');
      for (let t = 0; t < 1; t += 0.01) assert.ok(curva(t + 0.01) >= curva(t));
    }
  });

  it('de serie, el tamaño crece como mucho a 5,5 duplicaciones por segundo al acercarse 4 veces (antes, 8,7)', () => {
    const v = crearViaje(lejos, cerca, V, MANERAS[MANERA_DE_SERIE]);
    let pico = 0;
    for (let i = 0; i < 200; i++) pico = Math.max(pico, Math.log2(v.en((i + 1) / 200).scale / v.en(i / 200).scale) * 200 / (v.duracion / 1000));
    assert.ok(pico < 5.5, `${pico}`);
  });

  it('cuanto más lejos, más tarda, entre un mínimo y un máximo', () => {
    for (const m of Object.values(MANERAS)) {
      const d = (x) => crearViaje(vista(2, 0, 0), vista(2, x, 0), V, m).duracion;
      assert.ok(d(5) < d(500) && d(500) < d(1500));
      assert.ok(d(1) >= m.minimo && d(1e6) === m.maximo);
      assert.equal(d(0), 0);
    }
  });

  it('en un viaje largo entre dos sitios de cerca se aleja un poco por el camino; en uno corto, casi nada', () => {
    const menor = (x) => Math.min(...Array.from({ length: 50 }, (_, i) => crearViaje(vista(2, 0, 0), vista(2, x, 0), V).en(i / 50).scale));
    assert.ok(menor(1500) < 1.5 && menor(1500) > 0.6);
    assert.ok(menor(60) > 1.95);
  });

  it('el aplanado sigue la curva del viaje, igual en las claves que en cada fotograma', () => {
    const { curva } = MANERAS[MANERA_DE_SERIE];
    const n = APLANADO.pasosDeViaje;
    for (const c of clavesAplanado(0, 1, n, curva)) assert.ok(Math.abs(c.aplanado - aplanadoEnCurso(0, 1, c.offset, n, curva)) < 1e-9);
    assert.ok(Math.abs(aplanadoEnCurso(0, 1, 0.4, n, curva) - curva(0.4)) < 0.005);
  });
});

describe('Una sola regla para todos los viajes', () => {
  const leer = (f) => readFileSync(new URL(`../../src/assets/js/${f}`, import.meta.url), 'utf8');
  it('nadie pone su propio tiempo al pedir un viaje', () => {
    for (const f of ['ui/regleta.js', 'ui/tecladoEnMueble.js', 'ui/panelD.js', 'estado/ventana.js', 'tutoriales/index.js', 'app.js', 'navigation/viewportNavigation.js', 'ui/contadorVista.js']) {
      assert.doesNotMatch(leer(f), /(?:nimateToPanel(?:\?\.)?|\bir)\([^(){}]*,\s*(?:\d+|[A-Z_]+_MS)/, f);
    }
  });
  it('dedo, rueda, flechas y teclas de zoom paran el viaje; con «reducir movimiento», sin viaje', () => {
    const nav = leer('navigation/viewportNavigation.js');
    assert.match(nav, /outer\.addEventListener\('pointerdown', pararConElDedo, true\)/);
    assert.equal(nav.match(/ {4,}pararConElDedo\(ev\);/g).length, 2);
    assert.ok(nav.match(/pararViaje\(\);/g).length >= 5);
    assert.match(nav, /sinViaje \|\| duracion === 0 \|\| sinMovimiento\(\)/);
  });
});
