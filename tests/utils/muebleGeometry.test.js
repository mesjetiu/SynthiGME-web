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
  filaDelPupitre, escalaDeFila, cajaProyectada, cajaColgada,
  normalizarInclinacion, tamanoDesplegado, PANELES_ARMARIO, PANELES_PUPITRE, PANELES_REGLETA,
  veloDeLuz, normalizarLuzArmario, trasladarPunto,
  APLANADO, planoSegunEscala, suavizarAplanado, clavesAplanado, aplanadoEnCurso, posturaAplanado, desplazamientoAnclado, miraDeLaVista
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
const S = (k) => [[k, 0, 0, 0], [0, k, 0, 0], [0, 0, 1, 0], [0, 0, 0, 1]];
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
    for (const k of Object.keys(json)) if (k.startsWith('_')) delete json[k];
    assert.deepEqual(JSON.parse(JSON.stringify(PROPORCIONES_MUEBLE)), json);
  });

  it('los SVG del mueble miden lo que dice la geometría', () => {
    const m = calcularMueble({ inclinacion: 0 });
    for (const nombre of ['armario', 'pupitre', 'reposabrazos', 'pie']) {
      const svg = readFileSync(path.join(RAIZ, `src/assets/panels/mueble_${nombre}.svg`), 'utf8');
      const ancho = Number(svg.match(/<svg[^>]* width="([\d.]+)"/)[1]);
      const alto = Number(svg.match(/<svg[^>]* height="([\d.]+)"/)[1]);
      assert.equal(ancho, m.piezas[nombre].ancho, `${nombre}: ancho`);
      assert.equal(alto, m.piezas[nombre].alto, `${nombre}: alto`);
      assert.ok(!/inkscape:/.test(svg), `${nombre}: sin atributos de Inkscape (no cargaría como <img>)`);
    }
  });

  it('la regleta va hundida: su plano se encoge hacia el punto de fuga del pupitre', () => {
    const svg = readFileSync(path.join(RAIZ, 'src/assets/panels/mueble_armario.svg'), 'utf8');
    const m = calcularMueble({ inclinacion: 0 });
    const ar = m.piezas.armario;
    const [tx, ty, e] = svg.match(/<g transform="translate\(([\d.]+) ([\d.]+)\) scale\(([\d.]+)\)/).slice(1).map(Number);
    const p = PROPORCIONES_MUEBLE;
    cerca(e, p.perspectiva / (p.perspectiva + p.regletaFondo), 1e-6);
    // Hacia el centro del borde de atrás del pupitre, el mismo punto que su perspectiva
    cerca(tx, ar.ancho / 2, 1e-3);
    cerca(ty, m.yPupitre, 1e-3);
    assert.ok(e < 1 && e > 0.9, 'un poco más pequeña, no otra cosa');
  });

  it('la madera y el cuero son de foto, dentro del SVG, y sólo van las definiciones que se usan', () => {
    const usa = { armario: ['madera'], pupitre: ['madera', 'cuero'], reposabrazos: ['madera', 'cuero'], pie: ['madera'] };
    for (const [nombre, materiales] of Object.entries(usa)) {
      const svg = readFileSync(path.join(RAIZ, `src/assets/panels/mueble_${nombre}.svg`), 'utf8');
      // Un SVG cargado como <img> no puede pedir nada de fuera
      assert.ok(!/href="(?!#|data:)/.test(svg), `${nombre}: sin referencias externas`);
      for (const material of materiales) {
        const patron = new RegExp(`<pattern id="foto-${material}[^"]*0"[^>]*><image href="data:image/jpeg;base64,`);
        assert.ok(patron.test(svg), `${nombre}: ${material} de foto`);
      }
      for (const [, id] of svg.matchAll(/<(?:pattern|linearGradient|radialGradient)[^>]* id="([^"]+)"/g)) {
        assert.ok(svg.includes(`#${id})`) || svg.includes(`"#${id}"`), `${nombre}: #${id} definido y sin usar`);
      }
    }
  });

  it('cuatro paneles, tres separadores y dos costados: 3394 px con las medidas estimadas', () => {
    const m = calcularMueble({ inclinacion: 0 });
    assert.equal(m.ancho, 3394);
    assert.equal(m.yPupitre, 34 + 46 + 760 + 44 + 176);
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

  it('el pupitre no va en columnas: matrices mayores que un panel, cuero más estrecho, 7 junto al 6', () => {
    // Medido en las fotos (estudio.md, «El pupitre no va en columnas»)
    const { matriz, cuero, junta, panel7, bordeFondo } = p.pupitre;
    const dentro = m.margenX + p.costado;
    const [h5, h6, h7] = PANELES_PUPITRE.map(id => m.huecos[id]);
    for (const h of [h5, h6, h7]) assert.equal(h.pupitre, true);
    assert.ok(matriz > p.panel * 1.1, 'las matrices son más grandes que los paneles de arriba');
    assert.ok(cuero < p.panel, 'el cuero entre el 5 y el 6 es más estrecho que un panel');
    assert.ok(junta < 20, 'entre el 6 y el 7 no hay separador de madera');
    cerca(h5.x, dentro);
    assert.equal(h5.ancho, matriz);
    assert.equal(h5.alto, matriz);
    cerca(h6.x, h5.x + matriz + cuero);
    assert.equal(h6.ancho, matriz);
    cerca(h7.x, h6.x + matriz + junta);
    assert.equal(h7.ancho, panel7);
    // De costado a costado, como el armario
    cerca(h7.x + h7.ancho, m.margenX + m.ancho - p.costado);
    // Arriba, las matrices; el 7 es tan alto como ellas: su panel va abajo
    assert.equal(h5.y, m.yPupitre + bordeFondo);
    assert.equal(h6.y, h5.y);
    cerca(h7.y + h7.alto, h5.y + h5.alto);
    assert.equal(m.altoPupitre, bordeFondo + matriz + p.pupitre.bordeFrente);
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
    it(`a ${inclinacion}°, cada panel del pupitre (de 760, escalado a su hueco) proyecta igual que proyectarPupitre`, () => {
      for (const id of PANELES_PUPITRE) {
        const h = m.huecos[id];
        const e = h.ancho / m.panel;
        const t = m.transformPupitre(h.x, h.y, e);
        assert.match(t.transform, new RegExp(`perspective\\(${m.perspectiva}px\\) rotateX\\(${inclinacion}deg\\)`));
        const o = origenLocal(t.origin);
        // El origen de todas las piezas es el mismo punto del mueble
        cerca(h.x + o[0], m.origen.x);
        cerca(h.y + o[1], m.origen.y);
        const funciones = [PERSP(m.perspectiva), RX(m.inclinacion), T(-o[0], -o[1]), S(e), T(o[0], o[1])];
        const esq = esquinasProyectadas(m, h);
        const local = [[0, 0], [m.panel, 0], [m.panel, m.panel], [0, m.panel]];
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

    it(`a ${inclinacion}°, el reposabrazos plano (sin 3D) cae donde el de translate3d`, () => {
      const r = m.piezas.reposabrazos;
      const t3 = m.transformReposabrazos();
      const t2 = m.transformReposabrazosPlano();
      assert.equal(t2.origin, t3.origin);
      assert.doesNotMatch(t2.transform, /3d|perspective/);
      const [, ty, k] = t2.transform.match(/translate\(0px, ([-\d.]+)px\) scale\(([\d.]+)\)/).map(Number);
      const tr = t3.transform.match(/translate3d\(([-\d.]+)px, ([-\d.]+)px, ([-\d.]+)px\)/).slice(1).map(Number);
      const o = origenLocal(t3.origin);
      for (const [lx, ly] of [[0, 0], [r.ancho, 0], [r.ancho / 2, r.alto], [0, r.alto]]) {
        const css3 = aplicarCss([PERSP(m.perspectiva), T(tr[0], tr[1], tr[2])], o, [lx, ly]);
        const css2 = { x: o[0] + (lx - o[0]) * k, y: o[1] + ty + (ly - o[1]) * k };
        cerca(css2.x, css3.x, 1e-2);
        cerca(css2.y, css3.y, 1e-2);
      }
    });

    it(`a ${inclinacion}°, la perspectiva pintada fila a fila es la del navegador`, () => {
      // Cada fila del pupitre va a la fila de pantalla que dice proyectarPupitre,
      // y se agranda en horizontal lo mismo
      const pz = m.piezas.pupitre;
      for (const v of [0, 1, 100, 400, 777, pz.alto]) {
        const p = proyectarPupitre(m, pz.x, pz.y + v);
        cerca(filaDelPupitre(m, p.y - m.origen.y), v, 1e-6);
        const s = escalaDeFila(m, v);
        cerca(p.x, m.origen.x + (pz.x - m.origen.x) * s, 1e-6);
      }
    });

    it(`a ${inclinacion}°, un panel ya en el lienzo ocupa la caja de su trapecio`, () => {
      for (const id of PANELES_PUPITRE) {
        const h = m.huecos[id];
        const c = cajaProyectada(m, h);
        const esq = esquinasProyectadas(m, h);
        cerca(c.x, Math.min(...esq.map(e => e.x)));
        cerca(c.y + c.alto, Math.max(...esq.map(e => e.y)));
      }
      // El lienzo del pupitre ocupa todo lo ancho del mueble proyectado
      const c = cajaProyectada(m, m.piezas.pupitre);
      cerca(c.x, 0, 1e-6);
      cerca(c.ancho, m.anchoTotal, 1e-6);
      cerca(c.y, m.yPupitre, 1e-6);
    });
  }
});

describe('muebleGeometry — el pie, hasta el suelo', () => {
  const p = PROPORCIONES_MUEBLE;

  it('mide las 30 in del folleto de 1977, con las 79 in de largo en el ancho del mueble', () => {
    const m = calcularMueble({ inclinacion: 0 });
    cerca(p.pie.alto, 30 * m.ancho / 79, 0.5);
    assert.equal(m.piezas.pie.alto, p.pie.alto);
    // De costado a costado por dentro, como el cuero del reposabrazos
    assert.equal(m.piezas.pie.ancho, m.ancho - p.costado * 2);
    assert.equal(m.piezas.pie.x, m.margenX + p.costado);
    assert.equal(m.piezas.pie.y, m.piezas.reposabrazos.y + p.reposabrazos);
  });

  it('el frente es el de la foto de 2020: madera corrida en un marco negro, dos tiradores y ruedas', () => {
    const ancho = calcularMueble({ inclinacion: 0 }).piezas.pie.ancho;
    const { marco, cabecero, ruedas, tirador, alto } = p.pie;
    const parte = (v, de, que) => assert.ok(Math.abs(v / ancho - de) <= 0.01, `${que}: ${(v / ancho).toFixed(3)} del ancho, y en la foto ${de}`);
    parte(ancho - marco * 2, 0.89, 'ancho de la madera');
    parte(alto - cabecero - marco - ruedas, 0.26, 'alto de la madera');
    parte(marco, 0.055, 'franja negra bajo la madera');
    parte(ruedas, 0.03, 'rueda que asoma');
    parte(tirador.largo, 0.20, 'largo del tirador');
    parte(tirador.grueso, 0.01, 'grueso del tirador');
    parte(tirador.alBorde, 0.04, 'del borde de la madera al tirador');
    const svg = readFileSync(path.join(RAIZ, 'src/assets/panels/mueble_pie.svg'), 'utf8');
    assert.equal((svg.match(/fill="url\(#tirador\)"/g) || []).length, 2, 'dos tiradores');
    assert.equal((svg.match(/fill="url\(#rueda\)"/g) || []).length, 2, 'dos ruedas delante');
    // Los tiradores, verticales y cada uno a su lado
    const tiradores = [...svg.matchAll(/<rect x="([\d.]+)" y="([\d.]+)" width="([\d.]+)" height="([\d.]+)"[^>]*fill="url\(#tirador\)"/g)].map(t => t.slice(1).map(Number));
    for (const [, , w, h] of tiradores) assert.ok(h > w * 10, 'vertical');
    cerca(tiradores[0][0] + tiradores[0][2] / 2, marco + tirador.alBorde, 0.01);
    cerca(tiradores[1][0] + tiradores[1][2] / 2, ancho - marco - tirador.alBorde, 0.01);
  });

  for (const inclinacion of [0, 40, 67]) {
    const m = calcularMueble({ inclinacion });
    const a = inclinacion * Math.PI / 180;

    it(`a ${inclinacion}°, cuelga bajo el reposabrazos, más atrás que su frente, y llega al suelo`, () => {
      const c = cajaColgada(m, 'pie');
      const zFrente = m.altoPupitre * Math.sin(a);
      const zPie = zFrente - p.pie.metido * (zFrente + p.pie.fondo);
      cerca(m.ensanchePie, p.perspectiva / (p.perspectiva - zPie), 1e-9);
      assert.ok(m.ensanchePie < m.ensanche, 'el reposabrazos vuela por delante');
      // Su borde de arriba, a la altura real de la cara de abajo del reposabrazos
      const bajoReposabrazos = m.altoPupitre * Math.cos(a) + p.reposabrazos;
      cerca(c.y, m.origen.y + bajoReposabrazos * m.ensanchePie, 1e-6);
      cerca(m.suelo, bajoReposabrazos + p.pie.alto, 1e-9);
      cerca(c.y + c.alto, m.origen.y + m.suelo * m.ensanchePie, 1e-6);
      // Las patas del teclado, que apoyan más adelante, aún más abajo
      assert.ok(m.altoConPie > c.y + c.alto);
      // Centrado en quien mira, y más estrecho que el reposabrazos
      cerca(c.x + c.ancho / 2, m.origen.x, 1e-6);
      assert.ok(c.ancho < cajaColgada(m, 'reposabrazos').ancho);
      // El reposabrazos le tapa el borde de arriba: nunca se ve un hueco entre los dos
      assert.ok(c.y <= m.altoTotal + 1e-6, `empieza en ${c.y} y el reposabrazos acaba en ${m.altoTotal}`);
    });

    it(`a ${inclinacion}°, no cuenta para encajar el mueble: el alto es el de antes, y con él, hasta el suelo`, () => {
      const frente = proyectarPupitre(m, m.origen.x, m.yPupitre + m.altoPupitre);
      cerca(m.altoTotal, frente.y + p.reposabrazos * m.ensanche, 1e-6);
      assert.ok(m.altoConPie > m.altoTotal + p.pie.alto * 0.8);
    });

    it(`a ${inclinacion}°, su transformación en CSS (sin 3D) es la caja que pinta el lienzo`, () => {
      const pz = m.piezas.pie;
      const t = m.transformPie({ siempre: true });
      assert.doesNotMatch(t.transform, /3d|perspective|rotate/);
      const [, ty, k] = t.transform.match(/^translate\(0px, ([-\d.]+)px\) scale\(([\d.]+)\)$/).map(Number);
      const o = origenLocal(t.origin);
      cerca(pz.x + o[0], m.origen.x, 1e-3);
      cerca(pz.y + o[1], m.origen.y, 1e-3);
      const c = cajaColgada(m, 'pie');
      cerca(pz.x + o[0] + (0 - o[0]) * k, c.x, 1e-2);
      cerca(pz.y + o[1] + ty + (0 - o[1]) * k, c.y, 1e-2);
      cerca(pz.ancho * k, c.ancho, 1e-2);
      cerca(pz.alto * k, c.alto, 1e-2);
    });
  }

  it('mirado desde un lado, se corre menos que el reposabrazos: está más atrás', () => {
    const centro = calcularMueble({ inclinacion: 67 });
    const lado = calcularMueble({ inclinacion: 67, mira: centro.origen.x - 600 });
    const corre = (nombre) => cajaColgada(lado, nombre).x + cajaColgada(lado, nombre).ancho / 2
      - cajaColgada(centro, nombre).x - cajaColgada(centro, nombre).ancho / 2;
    assert.ok(corre('pie') > 0 && corre('reposabrazos') > corre('pie'), `${corre('pie')} y ${corre('reposabrazos')}`);
  });
});

describe('muebleGeometry — hoja de estilos, inclinación y despliegue', () => {
  it('cssDelMueble coloca cada panel y su hueco de PiP', () => {
    const css = cssDelMueble(calcularMueble({ inclinacion: 40 }));
    for (const id of [...PANELES_ARMARIO, ...PANELES_PUPITRE]) {
      assert.match(css, new RegExp(`> #${id}[ ,]`), id);
      assert.ok(css.includes(`> #pip-placeholder-${id}`), `hueco de ${id}`);
    }
    for (const pz of ['armario', 'pupitre', 'reposabrazos', 'pie']) assert.ok(css.includes(`.mueble-${pz}`));
    assert.equal((css.match(/rotateX\(40deg\)/g) || []).length, 4,
      'los tres paneles del pupitre mientras están vivos y su fondo en SVG (el del modo zoom)');
    assert.match(css, /> \.mueble-pupitre-svg \{[^}]*rotateX\(40deg\)/);
    assert.doesNotMatch(css.split('\n').filter(l => !l.includes('mueble-pupitre-svg') && /mueble-pupitre|mueble-reposabrazos|mueble-pie|en-lienzo|pip-placeholder-panel-(5|6|output) \{/.test(l)).join('\n'),
      /perspective|3d|rotate/, 'el lienzo, el reposabrazos, el pie y los paneles ya pintados van sin 3D');
  });

  it('el velo de la luz del armario: nada con toda la luz, y lo que deja es luz^(1/2,2) en sRGB', () => {
    assert.equal(veloDeLuz(100), 0);
    assert.equal(veloDeLuz(0), 1);
    // Con el 70 % (la B), la placa de los paneles, 232, se queda en unos 200
    cerca(232 * (1 - veloDeLuz(70)), 197, 2);
    // Con el 54 % de la foto, en unos 175-180
    cerca(232 * (1 - veloDeLuz(54)), 176, 2);
    assert.equal(normalizarLuzArmario('x'), PROPORCIONES_MUEBLE.luzArmario.porDefecto);
    assert.equal(normalizarLuzArmario(5), PROPORCIONES_MUEBLE.luzArmario.min);
    // El velo cubre justo la caja del armario
    const m = calcularMueble({ inclinacion: 40 });
    const a = m.piezas.armario;
    const regla = cssDelMueble(m).split('\n').find(l => l.includes('> .mueble-luz'));
    const [x, y, w, h] = regla.match(/left: ([\d.]+)px; top: ([\d.]+)px; width: ([\d.]+)px; height: ([\d.]+)px/).slice(1).map(Number);
    cerca(x, a.x, 1e-3); cerca(y, a.y, 1e-3); cerca(w, a.ancho, 1e-3); cerca(h, a.alto, 1e-3);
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
});

describe('muebleGeometry — la regleta de enchufes', () => {
  const p = PROPORCIONES_MUEBLE;
  const hundida = calcularMueble({ inclinacion: 67 });
  const deFrente = calcularMueble({ inclinacion: 67, deFrente: 1 });

  it('de frente, cada placa cae justo debajo de su panel, y llega hasta el pupitre', () => {
    PANELES_REGLETA.forEach((id, i) => {
      const [h, arriba] = [deFrente.huecos[id], deFrente.huecos[PANELES_ARMARIO[i]]];
      cerca(h.x, arriba.x);
      cerca(h.ancho, p.panel);
      cerca(h.y, arriba.y + p.panel + p.riel);
      cerca(h.y + h.alto, deFrente.yPupitre);
      assert.equal(deFrente.transformRegleta(id).transform, 'none');
    });
  });

  it('hundida, todas se encogen lo mismo hacia el centro, sin despegarse del pupitre ni torcerse', () => {
    const e = hundida.encogeRegleta;
    assert.ok(e > 0.9 && e < 1);
    const centro = hundida.margenX + hundida.ancho / 2;
    for (const id of PANELES_REGLETA) {
      const [h, f] = [hundida.huecos[id], deFrente.huecos[id]];
      cerca(h.x - centro, (f.x - centro) * e);
      cerca(h.alto / h.ancho, p.regleta / p.panel);
      cerca(h.y + h.alto, hundida.yPupitre);
    }
    // La sombra, el hueco entero entre costado y costado
    const s = hundida.piezas['regleta-sombra'];
    cerca(s.x, hundida.huecos['panel-a'].x);
    const d = hundida.huecos['panel-d'];
    cerca(s.x + s.ancho, d.x + d.ancho);
  });

  it('lo que se toca en una placa hundida sigue bajo el dedo al venirse de frente', () => {
    const [h, f] = [hundida.huecos['panel-d'], deFrente.huecos['panel-d']];
    const q = trasladarPunto(hundida, deFrente, h.x + h.ancho * 0.25, h.y + h.alto * 0.5);
    cerca(q.x, f.x + f.ancho * 0.25, 1e-6);
    cerca(q.y, f.y + f.alto * 0.5, 1e-6);
  });

  it('desplegada en su ventana guarda su forma', () => {
    const marco = { izq: 28, der: 28, arriba: 30, abajo: 18 };
    const t = tamanoDesplegado({ ancho: 915, alto: 412 }, marco, { alto: p.regleta });
    cerca(t.height / t.width, p.regleta / p.panel, 0.01);
    assert.ok(t.x - marco.izq >= 0 && t.x + t.width + marco.der <= 915);
  });
});

describe('muebleGeometry — el aplanado del modo zoom', () => {
  const margen = calcularMueble({ inclinacion: 40 }).margenX;
  const a40 = calcularMueble({ inclinacion: 40, margenMinimo: margen });
  const a17 = calcularMueble({ inclinacion: 17.5, margenMinimo: margen });
  const a0 = calcularMueble({ inclinacion: 0, margenMinimo: margen });

  it('admite inclinaciones con decimales y un margen mínimo, que no mueve el armario', () => {
    assert.equal(a17.inclinacion, 17.5);
    assert.equal(a0.margenX, a40.margenX);
    assert.deepEqual(a0.huecos['panel-1'], a40.huecos['panel-1']);
    assert.equal(a0.anchoTotal, a40.anchoTotal);
    assert.ok(a0.altoTotal > a40.altoTotal);
  });

  it('trasladarPunto: en el armario el punto no se mueve', () => {
    assert.deepEqual(trasladarPunto(a40, a0, 1000, 500), { x: 1000, y: 500 });
    const sinMargen = calcularMueble({ inclinacion: 0 });
    const p = trasladarPunto(a40, sinMargen, 1000, 500);
    cerca(p.x, 1000 - a40.margenX, 1e-9);
  });

  it('trasladarPunto: un sitio del pupitre cae donde lo pone el navegador con la otra inclinación', () => {
    // Un pin de la matriz 5, en el pupitre desplegado
    const h = a40.huecos['panel-5'];
    const x = h.x + 300;
    const y = h.y + 500;
    for (const [a, b] of [[a40, a0], [a0, a40], [a40, a17], [a17, a0]]) {
      const pa = proyectarPupitre(a, x, y);
      const pb = trasladarPunto(a, b, pa.x, pa.y);
      const esperado = proyectarPupitre(b, x, y);
      cerca(pb.x, esperado.x, 1e-6);
      cerca(pb.y, esperado.y, 1e-6);
    }
  });

  it('trasladarPunto: el reposabrazos cuelga del borde de delante, ida y vuelta', () => {
    const frente40 = proyectarPupitre(a40, 2000, a40.yPupitre + a40.altoPupitre);
    const p = trasladarPunto(a40, a0, frente40.x + 30, frente40.y + 50);
    cerca(p.y, a0.yPupitre + a0.altoPupitre + 50 / a40.ensanche, 1e-6);
    const vuelta = trasladarPunto(a0, a40, p.x, p.y);
    cerca(vuelta.x, frente40.x + 30, 1e-6);
    cerca(vuelta.y, frente40.y + 50, 1e-6);
  });

  it('planoSegunEscala: perspectiva con todo a la vista, plano al ampliar y, entre los umbrales, se queda como está', () => {
    const { aplanar, volver } = APLANADO;
    assert.ok(volver > 1.04 && volver < aplanar, 'la banda de histéresis por encima del encaje (que llega a ×1,04)');
    assert.equal(planoSegunEscala(1, false), false);
    assert.equal(planoSegunEscala(1, true), false, 'con todo a la vista, siempre la perspectiva');
    assert.equal(planoSegunEscala(aplanar, false), true);
    assert.equal(planoSegunEscala(3, false), true);
    // En la banda, lo que hubiera: un pellizco que tiembla en el umbral no lo hace ir y venir
    const medio = (aplanar + volver) / 2;
    assert.equal(planoSegunEscala(medio, false), false);
    assert.equal(planoSegunEscala(medio, true), true);
    assert.equal(planoSegunEscala(volver, true), false);
    assert.equal(planoSegunEscala(NaN, true), true);
  });

  it('suavizarAplanado: de 0 a 1, sin retroceder, simétrica y suave en los extremos', () => {
    assert.equal(suavizarAplanado(0), 0);
    assert.equal(suavizarAplanado(1), 1);
    assert.equal(suavizarAplanado(-1), 0);
    assert.equal(suavizarAplanado(2), 1);
    cerca(suavizarAplanado(0.5), 0.5, 1e-12);
    let antes = 0;
    for (let p = 0; p <= 1; p += 0.01) {
      const v = suavizarAplanado(p);
      assert.ok(v >= antes);
      antes = v;
      cerca(v + suavizarAplanado(1 - p), 1, 1e-9);
    }
    assert.ok(suavizarAplanado(0.05) < 0.01, 'arranca despacio');
  });

  it('clavesAplanado y aplanadoEnCurso: la navegación sigue las mismas rectas que el compositor', () => {
    const claves = clavesAplanado(1, 0);
    assert.equal(claves.length, APLANADO.pasos + 1);
    assert.deepEqual(claves[0], { offset: 0, aplanado: 1 });
    assert.deepEqual(claves.at(-1), { offset: 1, aplanado: 0 });
    // En cada clave, lo mismo; entre dos, la recta que las une (lo que interpola el navegador)
    for (const c of claves) cerca(aplanadoEnCurso(1, 0, c.offset), c.aplanado, 1e-12);
    for (let i = 0; i + 1 < claves.length; i++) {
      const [a, b] = [claves[i], claves[i + 1]];
      cerca(aplanadoEnCurso(1, 0, (a.offset + b.offset) / 2), (a.aplanado + b.aplanado) / 2, 1e-12);
    }
    // Dar la vuelta a medias: de donde iba
    const vuelta = clavesAplanado(0.6, 0);
    assert.equal(vuelta[0].aplanado, 0.6);
    assert.equal(vuelta.at(-1).aplanado, 0);
    assert.equal(aplanadoEnCurso(0.6, 0, 1.5), 0, 'pasado el tiempo, en el final');
  });

  it('posturaAplanado: la misma lista de funciones en perspectiva y plano (se interpola el ángulo)', () => {
    const margen = calcularMueble({ inclinacion: 40 }).margenX;
    const p40 = posturaAplanado(calcularMueble({ inclinacion: 40, margenMinimo: margen }));
    const p0 = posturaAplanado(calcularMueble({ inclinacion: 0, margenMinimo: margen }));
    const funciones = (t) => t.match(/[a-zA-Z0-9]+\(/g).join(' ');
    assert.deepEqual(Object.keys(p0.paneles).sort(), [...PANELES_PUPITRE, ...PANELES_REGLETA].sort());
    for (const id of PANELES_REGLETA) assert.equal(funciones(p0.paneles[id]), funciones(p40.paneles[id]), id);
    for (const id of PANELES_PUPITRE) {
      assert.equal(funciones(p0.paneles[id]), funciones(p40.paneles[id]), id);
      assert.match(p0.paneles[id], /rotateX\(0deg\)/);
      assert.match(p40.paneles[id], /rotateX\(40deg\)/);
    }
    assert.equal(funciones(p0.fondoPupitre), funciones(p40.fondoPupitre));
    assert.equal(funciones(p0.reposabrazos), funciones(p40.reposabrazos));
    assert.match(p0.reposabrazos, /^translate\(0px, 0px\) scale\(1\)$/);
    assert.equal(funciones(p0.pie), funciones(p40.pie));
  });

  it('al aplanar en el modo zoom solo cambian las transformaciones: sitios y orígenes, quietos', () => {
    // Lo que no se anima (left/top, transform-origin, cajas) ha de valer igual en los dos extremos
    const margen = calcularMueble({ inclinacion: 40 }).margenX;
    const a = calcularMueble({ inclinacion: 40, margenMinimo: margen });
    const b = calcularMueble({ inclinacion: 0, margenMinimo: margen });
    assert.deepEqual(a.huecos, b.huecos);
    assert.deepEqual(a.piezas, b.piezas);
    assert.deepEqual(a.origen, b.origen);
    assert.equal(a.anchoTotal, b.anchoTotal);
    for (const id of PANELES_PUPITRE) {
      const h = a.huecos[id];
      assert.equal(a.transformPupitre(h.x, h.y).origin, b.transformPupitre(h.x, h.y).origin);
    }
    assert.equal(a.transformReposabrazosPlano().origin, b.transformReposabrazosPlano().origin);
  });
});

describe('muebleGeometry — desde donde se mira', () => {
  const lados = [600, 1885, 3200];

  it('el armario no se mueve: es el plano de la imagen; el pupitre, sí', () => {
    const [a, , c] = lados.map(mira => calcularMueble({ inclinacion: 40, mira }));
    for (const id of PANELES_ARMARIO) assert.deepEqual(a.huecos[id], c.huecos[id]);
    assert.deepEqual(a.piezas, c.piezas);
    const frente = (m) => proyectarPupitre(m, 2000, m.yPupitre + m.altoPupitre).x;
    // Al irse a la izquierda, lo de delante se va a la derecha respecto al armario
    assert.ok(frente(a) - frente(c) > 200, `${frente(a)} y ${frente(c)}`);
  });

  it('lo que está enfrente se ve recto: su vertical es vertical', () => {
    for (const mira of lados) {
      const m = calcularMueble({ inclinacion: 40, mira });
      cerca(proyectarPupitre(m, mira, m.yPupitre + 50).x, mira);
      cerca(proyectarPupitre(m, mira, m.yPupitre + 900).x, mira);
    }
  });

  it('sin decirlo, el centro', () => {
    const m = calcularMueble({ inclinacion: 40 });
    cerca(m.origen.x, m.margenX + m.ancho / 2);
    assert.deepEqual(calcularMueble({ inclinacion: 40, mira: null }).origen, m.origen);
  });

  it('la transformación CSS de un panel vivo es la misma cuenta, desde cualquier sitio', () => {
    for (const mira of lados) {
      const m = calcularMueble({ inclinacion: 40, mira });
      for (const id of PANELES_PUPITRE) {
        const h = m.huecos[id];
        const e = h.ancho / m.panel;
        const o = origenLocal(m.transformPupitre(h.x, h.y, e).origin);
        const css = aplicarCss([PERSP(m.perspectiva), RX(40), T(-o[0], -o[1]), S(e), T(o[0], o[1])], o, [m.panel, m.panel]);
        const esq = esquinasProyectadas(m, h)[2];
        // El origen va en milésimas de px
        cerca(h.x + css.x, esq.x, 1e-3);
        cerca(h.y + css.y, esq.y, 1e-3);
      }
    }
  });

  it('trasladarPunto entre dos puntos de vista: el mismo sitio del pupitre y del reposabrazos, ida y vuelta', () => {
    const a = calcularMueble({ inclinacion: 40, mira: 700, margenMinimo: 300 });
    const b = calcularMueble({ inclinacion: 20, mira: 2900, margenMinimo: 300 });
    const p = proyectarPupitre(a, 1500, a.yPupitre + 600);
    const q = trasladarPunto(a, b, p.x, p.y);
    const debe = proyectarPupitre(b, 1500, b.yPupitre + 600);
    cerca(q.x, debe.x); cerca(q.y, debe.y);
    const frente = proyectarPupitre(a, 1500, a.yPupitre + a.altoPupitre);
    const enB = trasladarPunto(a, b, frente.x, frente.y + 1e-9);
    cerca(enB.x, proyectarPupitre(b, 1500, b.yPupitre + b.altoPupitre).x);
    const vuelta = trasladarPunto(b, a, enB.x, enB.y + 10);
    cerca(vuelta.x, frente.x);
  });

  it('al aplanarse, lo que hay bajo el dedo no se mueve aunque el punto de vista vaya con la vista', () => {
    const m = (inclinacion) => (mira) => calcularMueble({ inclinacion, mira, margenMinimo: 300 });
    for (const [de, a] of [[40, 30], [30, 0], [0, 40], [70, 60]]) {
      for (const ancla of [{ x: 120, y: 260 }, { x: 600, y: 210 }, { x: 400, y: 60 }]) {
        const vista = { s: 0.2, x: -40, y: -60, w: 764 };
        const previo = m(de)(miraDeLaVista(vista));
        const v = desplazamientoAnclado(previo, m(a), ancla, vista, true);
        // El mismo sitio del mueble, visto ya desde el centro de la vista corregida
        const p = trasladarPunto(previo, m(a)(miraDeLaVista({ ...vista, x: v.x })), (ancla.x - vista.x) / vista.s, (ancla.y - vista.y) / vista.s);
        cerca(v.x + p.x * vista.s, ancla.x, 0.02);
        cerca(v.y + p.y * vista.s, ancla.y, 0.02);
      }
    }
  });
});
