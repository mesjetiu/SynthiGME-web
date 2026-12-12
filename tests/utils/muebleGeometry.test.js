/**
 * Geometría del mueble (utils/muebleGeometry.js): dónde va cada pieza y que
 * la perspectiva del pupitre sea un único plano, la misma cuenta que hace el
 * navegador con las transformaciones CSS que se le dan.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

import {
  calcularMueble, proyectarPupitre, esquinasProyectadas, cssDelMueble,
  normalizarInclinacion, tamanoDesplegado, PANELES_ARMARIO, PANELES_PUPITRE
} from '../../src/assets/js/utils/muebleGeometry.js';
import { PROPORCIONES_MUEBLE } from '../../src/assets/js/utils/muebleProporciones.js';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const cerca = (a, b, tol = 1e-6) => assert.ok(Math.abs(a - b) <= tol, `${a} ≉ ${b}`);

// ── La matriz que aplica CSS: translate(o) · M · translate(-o), en 4×4 ──
// Puntos como vector columna [x, y, z, 1]; se devuelve el punto proyectado.
function mul(a, b) {
  const r = Array.from({ length: 4 }, () => [0, 0, 0, 0]);
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) for (let k = 0; k < 4; k++) r[i][j] += a[i][k] * b[k][j];
  return r;
}
const T = (x, y, z = 0) => [[1, 0, 0, x], [0, 1, 0, y], [0, 0, 1, z], [0, 0, 0, 1]];
const PERSP = (d) => [[1, 0, 0, 0], [0, 1, 0, 0], [0, 0, 1, 0], [0, 0, -1 / d, 1]];
const RX = (g) => {
  const a = g * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
  return [[1, 0, 0, 0], [0, c, -s, 0], [0, s, c, 0], [0, 0, 0, 1]];
};
function aplicarCss(funciones, origen, punto) {
  let m = T(origen[0], origen[1]);
  for (const f of funciones) m = mul(m, f);
  m = mul(m, T(-origen[0], -origen[1]));
  const v = [punto[0], punto[1], 0, 1];
  const r = m.map(fila => fila.reduce((acc, x, i) => acc + x * v[i], 0));
  return { x: r[0] / r[3], y: r[1] / r[3] };
}
const origenLocal = (s) => s.split(' ').map(t => parseFloat(t));

describe('muebleGeometry — proporciones', () => {
  it('la tabla de la web es la de design/mueble/proporciones.json', () => {
    const json = JSON.parse(readFileSync(path.join(RAIZ, 'design/mueble/proporciones.json'), 'utf8'));
    delete json._nota;
    assert.deepEqual(JSON.parse(JSON.stringify(PROPORCIONES_MUEBLE)), json);
  });

  it('los SVG del mueble miden lo que dice la geometría', () => {
    const m = calcularMueble({ inclinacion: 0 });
    for (const nombre of ['armario', 'pupitre', 'reposabrazos']) {
      const svg = readFileSync(path.join(RAIZ, `src/assets/panels/mueble_${nombre}.svg`), 'utf8');
      const ancho = Number(svg.match(/<svg[^>]* width="([\d.]+)"/)[1]);
      const alto = Number(svg.match(/<svg[^>]* height="([\d.]+)"/)[1]);
      assert.equal(ancho, m.piezas[nombre].ancho, `${nombre}: ancho`);
      assert.equal(alto, m.piezas[nombre].alto, `${nombre}: alto`);
      assert.ok(!/inkscape:/.test(svg), `${nombre}: sin atributos de Inkscape (no cargaría como <img>)`);
    }
  });

  it('cuatro paneles, tres separadores y dos costados: 3394 px; riel y regleta, medidos en las fotos', () => {
    const m = calcularMueble({ inclinacion: 0 });
    assert.equal(m.ancho, 3394);
    // tapa 34 + franja 46 + panel 760 + riel 57 (55–60 en la 00) + regleta 214
    // (lo que se ve de las placas: 98 por encima de los recuadros, 98 de
    // recuadro y 18 por debajo; module_research/mueble/pupitre-foto.md)
    assert.equal(m.yPupitre, 34 + 46 + 760 + 57 + 214);
  });
});

describe('muebleGeometry — dónde va cada panel', () => {
  const m = calcularMueble({ inclinacion: 40 });
  const p = PROPORCIONES_MUEBLE;
  const paso = p.panel + p.separador.madera * 2 + p.separador.canal;

  it('los paneles 1–4 van de frente, en fila, bajo la franja', () => {
    PANELES_ARMARIO.forEach((id, col) => {
      const h = m.huecos[id];
      assert.equal(h.pupitre, false);
      cerca(h.x, m.margenX + p.costado + col * paso);
      assert.equal(h.y, p.tapa + p.franja);
    });
  });

  it('5, 6 y 7 van en el pupitre con el cuero en la segunda columna', () => {
    assert.deepEqual(Object.values(PANELES_PUPITRE), [0, 2, 3]);
    for (const [id, col] of Object.entries(PANELES_PUPITRE)) {
      const h = m.huecos[id];
      assert.equal(h.pupitre, true);
      cerca(h.x, m.margenX + p.costado + col * paso);
      assert.equal(h.y, m.yPupitre + p.pupitre.bordeFondo);
    }
  });

  it('el pupitre en perspectiva se ensancha por delante y nada queda fuera', () => {
    assert.ok(m.ensanche > 1);
    const frente = proyectarPupitre(m, m.margenX, m.yPupitre + m.altoPupitre);
    cerca(frente.x, 0, 1e-6);   // el borde de delante toca el borde izquierdo
    const fondo = proyectarPupitre(m, m.margenX, m.yPupitre);
    cerca(fondo.x, m.margenX);  // el de atrás casa con el armario
    cerca(fondo.y, m.yPupitre);
    cerca(m.anchoTotal, m.ancho * m.ensanche);
    assert.ok(m.altoTotal > frente.y);
  });

  it('a 0° no hay perspectiva: todo de frente', () => {
    const plano = calcularMueble({ inclinacion: 0 });
    assert.equal(plano.margenX, 0);
    assert.equal(plano.transformPupitre(0, 0).transform, 'none');
    assert.equal(plano.altoTotal, plano.yPupitre + plano.altoPupitre + p.reposabrazos);
  });
});

describe('muebleGeometry — el pupitre es un único plano (como lo pinta el navegador)', () => {
  for (const inclinacion of [20, 40, 65]) {
    const m = calcularMueble({ inclinacion });
    const funciones = [PERSP(m.perspectiva), RX(m.inclinacion)];

    it(`a ${inclinacion}°, cada panel del pupitre proyecta igual que proyectarPupitre`, () => {
      for (const id of Object.keys(PANELES_PUPITRE)) {
        const h = m.huecos[id];
        const t = m.transformPupitre(h.x, h.y);
        assert.match(t.transform, new RegExp(`perspective\\(${m.perspectiva}px\\) rotateX\\(${inclinacion}deg\\)`));
        const o = origenLocal(t.origin);
        // El origen de todas las piezas es el mismo punto del mueble
        cerca(h.x + o[0], m.origen.x);
        cerca(h.y + o[1], m.origen.y);
        const esq = esquinasProyectadas(m, h);
        const local = [[0, 0], [h.ancho, 0], [h.ancho, h.alto], [0, h.alto]];
        local.forEach(([lx, ly], i) => {
          const css = aplicarCss(funciones, o, [lx, ly]);
          cerca(h.x + css.x, esq[i].x, 1e-6);
          cerca(h.y + css.y, esq[i].y, 1e-6);
        });
      }
    });

    it(`a ${inclinacion}°, el reposabrazos cuelga justo del borde de delante`, () => {
      const r = m.piezas.reposabrazos;
      const t = m.transformReposabrazos();
      const o = origenLocal(t.origin);
      const tr = t.transform.match(/translate3d\(([-\d.]+)px, ([-\d.]+)px, ([-\d.]+)px\)/).slice(1).map(Number);
      const fn = [PERSP(m.perspectiva), T(tr[0], tr[1], tr[2])];
      for (const lx of [0, r.ancho / 3, r.ancho]) {
        const arriba = aplicarCss(fn, o, [lx, 0]);
        const borde = proyectarPupitre(m, r.x + lx, m.yPupitre + m.altoPupitre);
        cerca(r.x + arriba.x, borde.x, 1e-3);
        cerca(r.y + arriba.y, borde.y, 1e-3);
      }
      const abajo = aplicarCss(fn, o, [0, r.alto]);
      cerca(r.y + abajo.y, m.altoTotal, 1e-3);
    });
  }
});

describe('muebleGeometry — hoja de estilos, inclinación y despliegue', () => {
  it('cssDelMueble coloca cada panel y su hueco de PiP', () => {
    const css = cssDelMueble(calcularMueble({ inclinacion: 40 }));
    for (const id of [...PANELES_ARMARIO, ...Object.keys(PANELES_PUPITRE)]) {
      assert.ok(css.includes(`> #${id},`), id);
      assert.ok(css.includes(`> #pip-placeholder-${id}`), `hueco de ${id}`);
    }
    for (const pz of ['armario', 'pupitre', 'reposabrazos']) assert.ok(css.includes(`.mueble-${pz}`));
    assert.equal((css.match(/rotateX\(40deg\)/g) || []).length, 4, 'tres paneles y el pupitre, mismo plano');
  });

  it('normalizarInclinacion recorta a los límites y cae en la de por defecto', () => {
    const { porDefecto, min, max } = PROPORCIONES_MUEBLE.inclinacion;
    assert.equal(normalizarInclinacion('abc'), porDefecto);
    assert.equal(normalizarInclinacion(-20), min);
    assert.equal(normalizarInclinacion(500), max);
    assert.equal(normalizarInclinacion('35.4'), 35);
  });

  it('tamanoDesplegado: centrado, cabe con su marco y no pasa de escalaMax', () => {
    const marco = { izq: 28, der: 28, arriba: 30, abajo: 18 };
    const movil = tamanoDesplegado({ ancho: 915, alto: 412 }, marco);
    assert.equal(movil.width, movil.height);
    assert.equal(movil.height, 412 - 30 - 18 - 32);
    assert.ok(movil.y - marco.arriba >= 16 && movil.y + movil.height + marco.abajo <= 412 - 16 + 1);
    cerca(movil.x + movil.width / 2, (915 - 28 - 28) / 2 + 28, 1);
    const grande = tamanoDesplegado({ ancho: 3840, alto: 2160 }, marco);
    assert.equal(grande.width, Math.floor(760 * 1.4));
    cerca(grande.scale, grande.width / 760);
  });

  it('tamanoDesplegado: un panel que no es cuadrado se despliega con su proporción', () => {
    const marco = { izq: 28, der: 28, arriba: 30, abajo: 18 };
    // más alto que ancho (el 7): lo limita el alto de la ventana
    const alto = tamanoDesplegado({ ancho: 915, alto: 412 }, marco, { altoPanel: 814 });
    // (el ancho va a px enteros: el alto puede quedarse hasta 2 px corto)
    assert.ok(alto.height <= 412 - 30 - 18 - 32 && alto.height >= 412 - 30 - 18 - 32 - 2, `alto ${alto.height}`);
    cerca(alto.height / alto.width, 814 / 760, 0.005);
    cerca(alto.scale, alto.width / 760);
    // más ancho que alto (las matrices), en una ventana alta: lo limita el ancho
    const ancho = tamanoDesplegado({ ancho: 500, alto: 1200 }, marco, { altoPanel: 722 });
    assert.equal(ancho.width, 500 - 28 - 28 - 32);
    cerca(ancho.height / ancho.width, 722 / 760, 0.005);
    // el lado menor no baja del mínimo
    const chico = tamanoDesplegado({ ancho: 100, alto: 100 }, marco, { altoPanel: 722, minimo: 150 });
    assert.ok(chico.height >= 150 && chico.width > chico.height);
  });
});

describe('muebleGeometry — paneles de alto distinto', () => {
  // Proporciones de prueba: la tabla de verdad con altos que no son 760
  const altos = { 'panel-1': 760, 'panel-2': 760, 'panel-3': 780, 'panel-4': 760, 'panel-5': 722, 'panel-6': 722, 'panel-output': 814 };
  const prop = { ...PROPORCIONES_MUEBLE, altos };
  const m = calcularMueble({ inclinacion: 40, proporciones: prop });
  const pp = PROPORCIONES_MUEBLE;

  it('cada hueco mide lo que su panel', () => {
    for (const [id, h] of Object.entries(m.huecos)) {
      assert.equal(h.alto, altos[id], id);
      assert.equal(h.ancho, pp.panel, id);
    }
  });

  it('cada fila mide lo que su panel más alto, y los paneles van arrimados arriba', () => {
    const yPaneles = pp.tapa + pp.franja;
    for (const id of PANELES_ARMARIO) assert.equal(m.huecos[id].y, yPaneles, id);
    assert.equal(m.yPupitre, yPaneles + 780 + pp.riel + pp.regleta);
    assert.equal(m.altoPupitre, pp.pupitre.bordeFondo + 814 + pp.pupitre.bordeFrente);
    for (const id of Object.keys(PANELES_PUPITRE)) assert.equal(m.huecos[id].y, m.yPupitre + pp.pupitre.bordeFondo, id);
  });

  it('sin altos en la tabla, todos son cuadrados (compatibilidad)', () => {
    const { altos: _, ...sinAltos } = PROPORCIONES_MUEBLE;
    const c = calcularMueble({ inclinacion: 40, proporciones: sinAltos });
    for (const h of Object.values(c.huecos)) assert.equal(h.alto, pp.panel);
  });

  it('la tabla generada trae el alto de los siete paneles, el mismo que usa panelBox', async () => {
    const { ALTOS_PANEL } = await import('../../src/assets/js/utils/panelBox.js');
    assert.deepEqual(Object.keys(PROPORCIONES_MUEBLE.altos).sort(), [...PANELES_ARMARIO, ...Object.keys(PANELES_PUPITRE)].sort());
    assert.equal(ALTOS_PANEL, PROPORCIONES_MUEBLE.altos);
  });
});
