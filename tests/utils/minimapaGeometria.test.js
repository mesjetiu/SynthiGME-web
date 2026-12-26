import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { calcularMueble } from '../../src/assets/js/utils/muebleGeometry.js';
import { IDS_DE_PANEL } from '../../src/assets/js/utils/paneles.js';
import {
  ALCANCE, IMAGEN, TAMANO, alcanzar, cajaDelMueble, cajaQueAbarca, enElRecuadro, medioDeLaVista, vistaConElMedioEn, puntoDelMapa, recuadroDeLaVista, tamanoDelMinimapa, vistaEnPunto
} from '../../src/assets/js/utils/minimapaGeometria.js';

const plano = calcularMueble({ inclinacion: 0, margenMinimo: 200, deFrente: 1 });
const caja = cajaDelMueble(plano);
const cerca = (a, b, que) => assert.ok(Math.abs(a - b) < 1e-6, `${que}: ${a} y ${b}`);

describe('minimapa: lo dibujado', () => {
  it('caben todos los paneles y el teclado', () => {
    for (const c of [...IDS_DE_PANEL.map(id => plano.huecos[id]), plano.piezas.teclado]) {
      assert.ok(c.x >= caja.x && c.y >= caja.y && c.x + c.ancho <= caja.x + caja.w && c.y + c.alto <= caja.y + caja.h);
    }
  });

  it('la imagen está', () => {
    assert.ok(existsSync(new URL(`../../src/${IMAGEN.ruta}`, import.meta.url)));
  });

  it('la caja de unos paneles los abarca, y sin ninguno no hay', () => {
    assert.deepEqual(cajaQueAbarca([{ x: 10, y: 5, w: 10, h: 10 }, { x: 30, y: 0, w: 5, h: 8 }]), { x: 10, y: 0, w: 25, h: 15 });
    assert.equal(cajaQueAbarca([]), null);
  });

  it('en una ventana pequeña es más pequeño y nunca pasa de su parte, con la forma de lo dibujado', () => {
    for (const [w, h, pequeno] of [[1280, 800, false], [764, 324, true], [390, 780, true]]) {
      const m = tamanoDelMinimapa(caja, { w, h }, pequeno);
      assert.ok(m.w <= (pequeno ? TAMANO.pequeno : TAMANO.grande));
      assert.ok(m.w <= w * TAMANO.parte + 1 && m.h <= h * TAMANO.parte + 1);
      assert.ok(Math.abs(m.w / m.h - caja.w / caja.h) < 0.02);
    }
  });
});

describe('minimapa: de la vista al recuadro y vuelta', () => {
  const mapa = { w: 200, h: (200 * caja.h) / caja.w };
  const ventana = { w: 1280, h: 800 };

  it('pulsar en un punto lleva el centro del recuadro a él, a cualquier zoom', () => {
    const p = { x: 90, y: 70 };
    for (const s of [0.8, 1.5, 3]) {
      const v = vistaEnPunto(puntoDelMapa(p, caja, mapa), s, ventana);
      const r = recuadroDeLaVista({ s, x: v.offsetX, y: v.offsetY, ...ventana }, caja, mapa);
      cerca(r.x + r.w / 2, p.x, 'x');
      cerca(r.y + r.h / 2, p.y, 'y');
      cerca(r.w, (ventana.w / s) * (mapa.w / caja.w), 'ancho');
    }
  });

  it('con algo que tape parte de la ventana, el punto queda en medio de lo libre', () => {
    const libre = { x: 400, y: 0, w: 880, h: 800 };
    const v = vistaEnPunto({ x: 1000, y: 500 }, 2, ventana, libre);
    assert.deepEqual([1000 * 2 + v.offsetX, 500 * 2 + v.offsetY], [840, 400]);
  });

  it('el recuadro no se sale del dibujo, ni viéndolo entero ni con la vista fuera', () => {
    const entero = recuadroDeLaVista({ s: 0.1, x: 300, y: 200, ...ventana }, caja, mapa);
    cerca(entero.x, 0, 'x');
    cerca(entero.w, mapa.w, 'ancho');
    const fuera = recuadroDeLaVista({ s: 2, x: 5000, y: 5000, ...ventana }, caja, mapa);
    assert.deepEqual(fuera, { x: 0, y: 0, w: 0, h: 0 });
  });

  it('un punto de fuera del dibujo es su borde', () => {
    assert.deepEqual(puntoDelMapa({ x: -5, y: -5 }, caja, mapa), { x: caja.x, y: caja.y });
  });
});

describe('minimapa: arrastrar el recuadro', () => {
  const mapa = { w: 116, h: (116 * caja.h) / caja.w };
  const vista = { s: 2, x: -1500, y: -700, w: 764, h: 324 };

  it('el recuadro se mueve lo que el dedo, a cualquier zoom', () => {
    for (const s of [0.8, 2, 4]) {
      const v = { ...vista, s };
      const medio = medioDeLaVista(v, caja, mapa);
      const quieto = vistaConElMedioEn(medio, v, caja, mapa);
      cerca(quieto.offsetX, v.x, 'sin mover, x');
      cerca(quieto.offsetY, v.y, 'sin mover, y');
      const a = vistaConElMedioEn({ x: medio.x + 7, y: medio.y - 3 }, v, caja, mapa);
      const b = medioDeLaVista({ ...v, x: a.offsetX, y: a.offsetY }, caja, mapa);
      cerca(b.x - medio.x, 7, 'x');
      cerca(b.y - medio.y, -3, 'y');
    }
  });

  it('se coge por dentro, y con aire también un poco por fuera', () => {
    const r = { x: 20, y: 10, w: 30, h: 15 };
    assert.ok(enElRecuadro({ x: 20, y: 25 }, r) && enElRecuadro({ x: 35, y: 15 }, r));
    assert.ok(!enElRecuadro({ x: 15, y: 15 }, r) && enElRecuadro({ x: 15, y: 15 }, r, 10));
    assert.ok(!enElRecuadro({ x: 35, y: 40 }, r, 10));
  });

  it('cogido por fuera, llega al dedo poco a poco y no se pasa', () => {
    let d = { x: 40, y: -20 };
    d = alcanzar(d, ALCANCE / 2);
    assert.deepEqual(d, { x: 20, y: -10 });
    assert.deepEqual([Math.abs(alcanzar(d, ALCANCE * 3).x), Math.abs(alcanzar(d, ALCANCE * 3).y)], [0, 0]);
  });
});
