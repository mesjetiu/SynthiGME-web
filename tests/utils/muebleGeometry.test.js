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
  normalizarInclinacion, tamanoDesplegado, pupitreEnUnidades, anchoArmario,
  PANELES_ARMARIO, PANELES_PUPITRE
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
const S = (e) => [[e, 0, 0, 0], [0, e, 0, 0], [0, 0, 1, 0], [0, 0, 0, 1]];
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

  it('cuatro paneles, tres separadores y a cada lado costado 31 + canal 32 + madera 18 + rendija 4: 3450 px', () => {
    const m = calcularMueble({ inclinacion: 0 });
    // Por dentro de los costados, 3388 (foto 03; module_research/mueble/
    // pupitre-foto.md, «Pupitre: el ancho, sin cinta métrica»)
    assert.equal(m.ancho, 3450);
    assert.equal(m.ancho - 2 * PROPORCIONES_MUEBLE.costado, 3388);
    assert.deepEqual(PROPORCIONES_MUEBLE.tramoLado, { canal: 32, madera: 18, rendija: 4 });
    assert.equal(anchoArmario(), m.ancho);
  });

  it('de arriba abajo: tapa 34, franja 59, panel 760, riel 57 y regleta 214, medidos en las fotos', () => {
    // franja: 63 (03), 54 (04), 61 (14); riel 55–60 en la 00; regleta, lo que
    // se ve de las placas: 98 por encima de los recuadros, 98 de recuadro y 18
    // por debajo
    assert.equal(calcularMueble({ inclinacion: 0 }).yPupitre, 34 + 59 + 760 + 57 + 214);
  });
});

describe('muebleGeometry — dónde va cada panel', () => {
  const m = calcularMueble({ inclinacion: 40 });
  const p = PROPORCIONES_MUEBLE;
  const paso = p.panel + p.separador.madera * 2 + p.separador.canal;
  const lado = p.costado + p.tramoLado.canal + p.tramoLado.madera + p.tramoLado.rendija;

  it('los paneles 1–4 van de frente, en fila, bajo la franja y pasado el tramo de junto al costado', () => {
    assert.equal(lado, 85);
    PANELES_ARMARIO.forEach((id, col) => {
      const h = m.huecos[id];
      assert.equal(h.pupitre, false);
      cerca(h.x, m.margenX + lado + col * paso);
      assert.equal(h.y, p.tapa + p.franja);
    });
  });

  it('el pupitre se dibuja en unidades de matriz y se pone a 1,20 placas de arriba', () => {
    assert.equal(p.pupitre.escala, 1.2);
    assert.equal(m.escalaPupitre, 1.2);
    // 3388 por dentro de los costados del armario / 2824,5 por dentro de los listones
    const pu = pupitreEnUnidades();
    cerca(pu.ancho - 2 * p.pupitre.liston, 2824.5);
    cerca(3388 / 2824.5, p.pupitre.escala, 0.001);
    assert.equal(m.piezas.pupitre.ancho, pu.ancho);
    assert.equal(m.piezas.pupitre.alto, pu.alto);
    assert.equal(m.altoPupitre, pu.alto);
  });

  it('el ancho entero sale igual arriba y abajo una vez escalado (3450 ± 5)', () => {
    const pu = pupitreEnUnidades();
    assert.ok(Math.abs(pu.ancho * pu.escala - m.ancho) <= 5, `${pu.ancho * pu.escala} contra ${m.ancho}`);
    // y el pupitre, centrado en el armario
    const c = calcularMueble({ inclinacion: 0 });
    cerca(c.piezas.pupitre.x + c.piezas.pupitre.ancho / 2, c.piezas.armario.x + c.ancho / 2);
  });

  it('5, 6 y 7, de izquierda a derecha, donde se midieron: listón, rendija, matriz, cuero, matriz, rendija, 7, rendija, listón', () => {
    assert.deepEqual(Object.keys(PANELES_PUPITRE), ['panel-5', 'panel-6', 'panel-output']);
    const { huecos, ancho } = pupitreEnUnidades();
    assert.equal(huecos['panel-5'].x, 27 + 4);
    assert.equal(huecos['panel-6'].x, 27 + 4 + 760 + 577.5);
    assert.equal(huecos['panel-output'].x, 27 + 4 + 760 + 577.5 + 760 + 5);
    cerca(ancho - (huecos['panel-output'].x + huecos['panel-output'].ancho), 15 + 27);
    const x0 = m.piezas.pupitre.x;
    for (const id of Object.keys(PANELES_PUPITRE)) {
      const h = m.huecos[id];
      assert.equal(h.pupitre, true);
      cerca(h.x, x0 + huecos[id].x);
      cerca(h.y, m.yPupitre + huecos[id].y);
    }
  });

  it('las matrices miden 760 × 722 en el pupitre; el 7, 0,925 de ellas (703 × 753)', () => {
    for (const id of ['panel-5', 'panel-6']) {
      assert.equal(m.huecos[id].ancho, 760);
      assert.equal(m.huecos[id].alto, 722);
      assert.equal(m.huecos[id].escala, 1);
    }
    const h7 = m.huecos['panel-output'];
    assert.equal(h7.escala, 0.925);
    cerca(h7.ancho, 703);
    cerca(h7.alto, 753, 0.1);
  });

  it('el 7, enrasado abajo con las matrices: asoma 31 por arriba', () => {
    const h5 = m.huecos['panel-5'], h6 = m.huecos['panel-6'], h7 = m.huecos['panel-output'];
    cerca(h5.y + h5.alto, h7.y + h7.alto, 1e-9);
    cerca(h6.y + h6.alto, h7.y + h7.alto, 1e-9);
    cerca(h5.y - h7.y, 31, 0.1);
    cerca(h7.y, m.yPupitre + p.pupitre.bordeFondo);
  });

  it('sin listón entre la 6 y el 7: solo la rendija de 5', () => {
    const h6 = m.huecos['panel-6'], h7 = m.huecos['panel-output'];
    cerca(h7.x - (h6.x + h6.ancho), 5);
  });

  it('el pupitre en perspectiva se ensancha por delante y nada queda fuera', () => {
    assert.ok(m.ensanche > 1);
    const pz = m.piezas.pupitre;
    const frente = proyectarPupitre(m, pz.x, m.yPupitre + m.altoPupitre);
    cerca(frente.x, 0, 1e-6);   // el borde de delante toca el borde izquierdo
    const fondo = proyectarPupitre(m, pz.x, m.yPupitre);
    // el de atrás, a su escala: lo que sobra sobre el armario, la mitad a cada lado
    cerca(fondo.x, m.margenX - (pz.ancho * m.escalaPupitre - m.ancho) / 2);
    cerca(fondo.y, m.yPupitre);
    cerca(m.anchoTotal, pz.ancho * m.escalaPupitre * m.ensanche);
    assert.ok(m.altoTotal > frente.y);
  });

  it('a 0° no hay perspectiva: todo de frente, el pupitre a su escala', () => {
    const plano = calcularMueble({ inclinacion: 0 });
    cerca(plano.margenX, (pupitreEnUnidades().ancho * 1.2 - plano.ancho) / 2);
    assert.equal(plano.transformPupitre(0, 0).transform, 'scale(1.2)');
    assert.equal(plano.transformReposabrazos().transform, 'scale(1.2)');
    cerca(plano.altoTotal, plano.yPupitre + (plano.altoPupitre + p.reposabrazos) * 1.2);
    // sin escala (proporciones antiguas), ninguna transformación
    const sin = calcularMueble({ inclinacion: 0, proporciones: { ...p, pupitre: { ...p.pupitre, escala: 1, escala7: 1 } } });
    assert.equal(sin.transformPupitre(0, 0).transform, 'none');
  });
});

describe('muebleGeometry — el pupitre es un único plano (como lo pinta el navegador)', () => {
  for (const inclinacion of [20, 40, 65]) {
    const m = calcularMueble({ inclinacion });

    it(`a ${inclinacion}°, cada panel del pupitre (760 de ancho en el DOM) proyecta igual que proyectarPupitre`, () => {
      for (const id of Object.keys(PANELES_PUPITRE)) {
        const h = m.huecos[id];
        const t = m.transformPupitre(h.x, h.y, h.escala);
        const e = m.escalaPupitre * h.escala;
        assert.equal(t.transform, `perspective(${m.perspectiva}px) rotateX(${inclinacion}deg) scale(${Math.round(e * 1000) / 1000})`);
        const funciones = [PERSP(m.perspectiva), RX(m.inclinacion), S(e)];
        const o = origenLocal(t.origin);
        // El origen de todas las piezas es el mismo punto del mueble (la hoja
        // de estilos va a milésimas de px: el 7 no cae en px enteros)
        cerca(t.left + o[0], m.origen.x, 1e-3);
        cerca(t.top + o[1], m.origen.y, 1e-3);
        const esq = esquinasProyectadas(m, h);
        // el panel mide en el DOM 760 × su alto; en el pupitre, eso por su escala
        const w = h.ancho / h.escala, al = h.alto / h.escala;
        assert.equal(w, PROPORCIONES_MUEBLE.panel);
        const local = [[0, 0], [w, 0], [w, al], [0, al]];
        local.forEach(([lx, ly], i) => {
          const css = aplicarCss(funciones, o, [lx, ly]);
          cerca(t.left + css.x, esq[i].x, 2e-3);
          cerca(t.top + css.y, esq[i].y, 2e-3);
        });
      }
    });

    it(`a ${inclinacion}°, el SVG del pupitre proyecta igual que proyectarPupitre`, () => {
      const pz = m.piezas.pupitre;
      const t = m.transformPupitre(pz.x, pz.y);
      assert.equal(t.left, pz.x);
      const funciones = [PERSP(m.perspectiva), RX(m.inclinacion), S(m.escalaPupitre)];
      const o = origenLocal(t.origin);
      for (const [lx, ly] of [[0, 0], [pz.ancho, 0], [pz.ancho, pz.alto], [0, pz.alto]]) {
        const css = aplicarCss(funciones, o, [lx, ly]);
        const pr = proyectarPupitre(m, pz.x + lx, pz.y + ly);
        cerca(pz.x + css.x, pr.x, 1e-6);
        cerca(pz.y + css.y, pr.y, 1e-6);
      }
    });

    it(`a ${inclinacion}°, el reposabrazos cuelga justo del borde de delante`, () => {
      const r = m.piezas.reposabrazos;
      const t = m.transformReposabrazos();
      const o = origenLocal(t.origin);
      const tr = t.transform.match(/translate3d\(([-\d.]+)px, ([-\d.]+)px, ([-\d.]+)px\) scale\(([\d.]+)\)/).slice(1).map(Number);
      assert.equal(tr[3], m.escalaPupitre);
      const fn = [PERSP(m.perspectiva), T(tr[0], tr[1], tr[2]), S(tr[3])];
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

  it('cada hueco mide lo que su panel (por su escala en el pupitre)', () => {
    for (const [id, h] of Object.entries(m.huecos)) {
      cerca(h.alto, altos[id] * h.escala);
      cerca(h.ancho, pp.panel * h.escala);
    }
  });

  it('el armario va arrimado arriba; el pupitre, enrasado abajo y la fila, lo de su panel más alto', () => {
    const yPaneles = pp.tapa + pp.franja;
    for (const id of PANELES_ARMARIO) assert.equal(m.huecos[id].y, yPaneles, id);
    assert.equal(m.yPupitre, yPaneles + 780 + pp.riel + pp.regleta);
    const fila = Math.max(722, 814 * pp.pupitre.escala7);
    cerca(m.altoPupitre, pp.pupitre.bordeFondo + fila + pp.pupitre.bordeFrente);
    for (const id of Object.keys(PANELES_PUPITRE)) {
      cerca(m.huecos[id].y + m.huecos[id].alto, m.yPupitre + pp.pupitre.bordeFondo + fila);
    }
  });

  it('sin altos en la tabla, todos son cuadrados (compatibilidad)', () => {
    const { altos: _, ...sinAltos } = PROPORCIONES_MUEBLE;
    const c = calcularMueble({ inclinacion: 40, proporciones: sinAltos });
    for (const h of Object.values(c.huecos)) cerca(h.alto, h.ancho);
  });

  it('la tabla generada trae el alto de los siete paneles, el mismo que usa panelBox', async () => {
    const { ALTOS_PANEL } = await import('../../src/assets/js/utils/panelBox.js');
    assert.deepEqual(Object.keys(PROPORCIONES_MUEBLE.altos).sort(), [...PANELES_ARMARIO, ...Object.keys(PANELES_PUPITRE)].sort());
    assert.equal(ALTOS_PANEL, PROPORCIONES_MUEBLE.altos);
  });
});
