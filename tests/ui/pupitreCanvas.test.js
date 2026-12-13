/**
 * El pupitre pintado en un lienzo (fase C, paso 2: module_research/mueble/
 * pupitre-foto.md, «Decidido: cómo se monta» y «Paso 2: el lienzo»).
 *
 * Aquí, lo que se puede fijar sin navegador: la geometría del lienzo, la
 * lectura de los valores CSS computados (transformaciones, degradados,
 * sombras, radios), los SVG sin tamaño propio, el aviso de los faders movidos
 * por programa y el enganche en la vista (CSS y muebleView). El parecido con
 * el panel vivo se mide en el navegador (tests/visual/pupitre-lienzo.mjs).
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { JSDOM } from 'jsdom';

import { pupitreEnUnidades } from '../../src/assets/js/utils/muebleGeometry.js';
import {
  geometriaLienzo, rectHueco, leerMatriz, transformacionPropia, multiplicar,
  leerDegradado, leerParadas, leerSombras, leerRadios, partirNivel, svgSinTamano,
  encajar, avisarValor, TEXTURA_PUPITRE, CLASE_ACTIVO
} from '../../src/assets/js/ui/pupitreCanvas.js';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const leer = (f) => readFileSync(path.join(RAIZ, f), 'utf8');
const cerca = (a, b, tol = 1e-6) => assert.ok(Math.abs(a - b) <= tol, `${a} ≠ ${b}`);
const aplicar = (m, x, y) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];

describe('pupitreCanvas: geometría del lienzo', () => {
  const pu = pupitreEnUnidades();
  const g = geometriaLienzo(pu);

  it('1,2 px por unidad de matriz: la escala del pupitre (escala 1 de la web)', () => {
    assert.equal(g.r, pu.escala);
    cerca(g.r, 1.2);
    assert.equal(g.ancho, Math.round(pu.ancho * 1.2));
    assert.equal(g.alto, Math.round(pu.alto * 1.2));
  });

  it('los huecos de los tres paneles, donde los pone el pupitre (el 7 a su escala)', () => {
    assert.deepEqual(Object.keys(g.huecos), ['panel-5', 'panel-6', 'panel-output']);
    for (const [id, h] of Object.entries(pu.huecos)) assert.deepEqual(g.huecos[id], h);
    cerca(g.huecos['panel-output'].escala, 0.925);
  });

  it('el rectángulo que se limpia cubre el hueco entero, en px enteros', () => {
    for (const h of Object.values(g.huecos)) {
      const c = rectHueco(h, g.r);
      for (const v of Object.values(c)) assert.ok(Number.isInteger(v));
      assert.ok(c.x < h.x * g.r && c.y < h.y * g.r);
      assert.ok(c.x + c.ancho > (h.x + h.ancho) * g.r && c.y + c.alto > (h.y + h.alto) * g.r);
    }
  });
});

describe('pupitreCanvas: transformaciones computadas', () => {
  it('matrix() y matrix3d() a matriz 2D; none, null', () => {
    assert.equal(leerMatriz('none'), null);
    assert.deepEqual(leerMatriz('matrix(1, 0, 0, 1, 15, 38.4)'), [1, 0, 0, 1, 15, 38.4]);
    assert.deepEqual(leerMatriz('matrix3d(2, 0, 0, 0, 0, 3, 0, 0, 0, 0, 1, 0, 5, 6, 0, 1)'), [2, 0, 0, 3, 5, 6]);
  });

  it('un giro alrededor del centro deja el centro en su sitio', () => {
    const cs = { transform: 'matrix(0, 1, -1, 0, 0, 0)', transformOrigin: '30px 30px', translate: 'none', rotate: 'none', scale: 'none' };
    const m = transformacionPropia(cs);
    const [x, y] = aplicar(m, 30, 30);
    cerca(x, 30); cerca(y, 30);
    const [x2, y2] = aplicar(m, 60, 30);   // el borde derecho pasa abajo
    cerca(x2, 30); cerca(y2, 60);
  });

  it('las propiedades sueltas (translate, rotate, scale) van antes que transform', () => {
    const cs = { translate: '10px 5px', rotate: 'none', scale: '2', transform: 'none', transformOrigin: '0px 0px' };
    assert.deepEqual(aplicar(transformacionPropia(cs), 1, 1), [12, 7]);
    assert.equal(transformacionPropia({ transform: 'none', translate: 'none', rotate: 'none', scale: 'none', transformOrigin: '0px 0px' }), null);
  });

  it('multiplicar compone como DOMMatrix (primero la de la derecha)', () => {
    const m = multiplicar([1, 0, 0, 1, 10, 0], [2, 0, 0, 2, 0, 0]);
    assert.deepEqual(aplicar(m, 1, 1), [12, 2]);
  });
});

describe('pupitreCanvas: degradados, sombras y radios', () => {
  it('parte por comas de primer nivel, sin romper los colores', () => {
    assert.deepEqual(partirNivel('rgb(1, 2, 3) 10%, rgba(0, 0, 0, 0) 40%'), ['rgb(1, 2, 3) 10%', 'rgba(0, 0, 0, 0) 40%']);
  });

  it('paradas sin posición: la primera en 0, la última en 1 y las de en medio repartidas', () => {
    const p = leerParadas(['red', 'green', 'blue 80%', 'black']);
    assert.deepEqual(p.map(x => x.pos), [0, 0.4, 0.8, 1]);
  });

  it('linear-gradient sin dirección: de arriba abajo, a lo alto de la caja', () => {
    const g = leerDegradado('linear-gradient(rgba(255, 255, 255, 0.1) 0%, rgba(0, 0, 0, 0) 40%, rgba(0, 0, 0, 0.08) 100%)', 30, 20);
    assert.equal(g.tipo, 'linear');
    cerca(g.x0, 15); cerca(g.y0, 0); cerca(g.x1, 15); cerca(g.y1, 20);
    assert.deepEqual(g.paradas.map(p => p.pos), [0, 0.4, 1]);
  });

  it('radial-gradient(circle at 40% 40%, …): centro y radio hasta la esquina más lejana', () => {
    const g = leerDegradado('radial-gradient(circle at 40% 40%, rgb(85, 85, 85), rgb(17, 17, 17) 70%)', 100, 100);
    assert.equal(g.tipo, 'radial');
    cerca(g.cx, 40); cerca(g.cy, 40);
    cerca(g.rx, Math.hypot(60, 60)); cerca(g.ry, g.rx);
    assert.deepEqual(g.paradas.map(p => p.pos), [0, 0.7]);
  });

  it('radial-gradient(circle, transparent 60%, …): círculo centrado', () => {
    const g = leerDegradado('radial-gradient(circle, rgba(0, 0, 0, 0) 60%, rgba(0, 0, 0, 0.18) 100%)', 30, 30);
    cerca(g.cx, 15); cerca(g.rx, Math.hypot(15, 15));
  });

  it('elipse farthest-corner: la proporción de farthest-side, por √2', () => {
    const g = leerDegradado('radial-gradient(red, blue)', 40, 20);
    cerca(g.rx, 20 * Math.SQRT2); cerca(g.ry, 10 * Math.SQRT2);
  });

  it('sombras: varias, de dentro y de fuera; las transparentes fuera', () => {
    const s = leerSombras('rgba(255, 255, 255, 0.18) 0px 2px 3px 0px inset, rgba(0, 0, 0, 0.22) 0px 0px 6px 2px inset, rgba(0, 0, 0, 0) 0px 0px 3px 0px, rgba(0, 0, 0, 0.6) 1px 2px 10px 0px');
    assert.equal(s.length, 3);
    assert.deepEqual(s[1], { inset: true, color: 'rgba(0, 0, 0, 0.22)', x: 0, y: 0, blur: 6, spread: 2 });
    assert.equal(s[2].inset, false);
    assert.deepEqual(leerSombras('none'), []);
  });

  it('radios: 50% es un círculo; 0 en todas, ninguno', () => {
    const r = leerRadios({ borderTopLeftRadius: '50%', borderTopRightRadius: '50%', borderBottomRightRadius: '50%', borderBottomLeftRadius: '50%' }, 30, 20);
    assert.deepEqual(r[0], { x: 15, y: 10 });
    assert.equal(leerRadios({ borderTopLeftRadius: '0px', borderTopRightRadius: '0px', borderBottomRightRadius: '0px', borderBottomLeftRadius: '0px' }, 10, 10), null);
  });
});

describe('pupitreCanvas: imágenes', () => {
  it('un SVG sin tamaño propio (la rejilla de las matrices) se reconoce', () => {
    assert.equal(svgSinTamano('<svg xmlns="http://www.w3.org/2000/svg" width="100%" height="100%"><g/></svg>'), true);
    assert.equal(svgSinTamano('<svg xmlns="http://www.w3.org/2000/svg"><g/></svg>'), true);
    assert.equal(svgSinTamano('<svg width="760" height="814" viewBox="0 0 760 814">'), false);
  });

  it('la rejilla de las matrices es de esas (si no, el lienzo la pintaría a 300 × 150)', async () => {
    const { svgRejillaPines } = await import('../../src/assets/js/ui/largeMatrix.js');
    assert.equal(svgSinTamano(svgRejillaPines({ rows: 2, cols: 2, estado: () => 'lleno' })), true);
  });

  it('object-fit: contain encaja y centra', () => {
    assert.deepEqual(encajar('contain', 100, 50, 40, 40), { x: 0, y: 10, w: 40, h: 20 });
    assert.deepEqual(encajar('fill', 100, 50, 40, 40), { x: 0, y: 0, w: 40, h: 40 });
  });
});

describe('pupitreCanvas: faders movidos por programa', () => {
  it('asignar input.value avisa (solo si cambia) y el valor queda puesto', () => {
    const { window } = new JSDOM('<input type="range" min="0" max="10" value="2">');
    globalThis.HTMLInputElement = window.HTMLInputElement;
    const input = window.document.querySelector('input');
    let avisos = 0;
    avisarValor(input, () => avisos++);
    input.value = '7';
    assert.equal(input.value, '7');
    assert.equal(avisos, 1);
    input.value = '7';
    assert.equal(avisos, 1);
    delete globalThis.HTMLInputElement;
  });
});

describe('pupitreCanvas: enganche en la vista de mueble', () => {
  it('muebleView pone el lienzo en lugar de la <img> del pupitre, con la textura de las fotos', () => {
    const vista = leer('src/assets/js/ui/muebleView.js');
    assert.match(vista, /crearLienzoPupitre\(/);
    assert.match(vista, /\['pupitre', TEXTURA_PUPITRE\]/);
    assert.equal(TEXTURA_PUPITRE, './assets/panels/mueble_pupitre_foto.webp');
    assert.match(leer('src/assets/js/ui/pupitreCanvas.js'), /className = 'mueble-pieza mueble-pupitre'/);
  });

  it('con el lienzo puesto, los tres paneles vivos del pupitre no se ven ni se pintan (solo el toque)', () => {
    const css = leer('src/assets/css/main.css');
    const m = new RegExp(`body\\.vista-mueble\\.${CLASE_ACTIVO} #viewportInner > :is\\(#panel-5, #panel-6, #panel-output\\) \\{([^}]*)\\}`).exec(css);
    assert.ok(m, 'falta la regla de los paneles del pupitre');
    assert.match(m[1], /opacity:\s*0;/);
    assert.match(m[1], /content-visibility:\s*hidden;/);
    assert.doesNotMatch(m[1], /pointer-events|display:\s*none|(^|[\s;])visibility:/);
  });
});
