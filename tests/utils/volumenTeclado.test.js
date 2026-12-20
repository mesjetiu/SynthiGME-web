/**
 * El teclado doble en volumen delante del pie (utils/volumenTeclado.js) y su sitio en el mueble
 * (muebleGeometry). Lo que no puede fallar: con todo plano es el dibujo de keyboards.svg en su caja,
 * porque al parar aparece encima el SVG vivo y no puede saltar; y las teclas del dibujo y las de la
 * malla son las mismas, con los nombres que usa el resto de la aplicación.
 */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { MM, POR_VERTICE, TECLADO, mallaTeclado } from '../../src/assets/js/utils/volumenTeclado.js';
import { cajaColgada, cajaDelTeclado, calcularMueble, cssDelMueble, desplazamientoAnclado, trasladarPunto } from '../../src/assets/js/utils/muebleGeometry.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const svg = readFileSync(path.join(ROOT, 'src/assets/panels/keyboards.svg'), 'utf8');
const cerca = (a, b, tol = 1e-6, que = '') => assert.ok(Math.abs(a - b) <= tol, `${que} ${a} ≉ ${b}`);
const plano = calcularMueble({ inclinacion: 0, margenMinimo: 300 });
const inclinado = calcularMueble({ inclinacion: 67, margenMinimo: 300 });

/** Los vértices de la malla, con nombre. */
function vertices(o) {
  const v = mallaTeclado({ arribaPlano: plano.teclado.arribaPlano, ...o });
  return Array.from({ length: v.length / POR_VERTICE }, (_, i) => {
    const [x, alto, z, altoPlano, zPlano, u, w, r, g, b, tinta, mancha, luz, luzPlana] = v.subarray(i * POR_VERTICE, (i + 1) * POR_VERTICE);
    return { x, alto, z, altoPlano, zPlano, u, v: w, color: [r, g, b], tinta, mancha, luz, luzPlana };
  });
}

describe('El teclado en el mueble: su sitio', () => {
  it('plano, del tamaño del dibujo, centrado y justo debajo del reposabrazos', () => {
    const c = plano.piezas.teclado;
    const [, w, h] = /viewBox="0 0 (\d+) (\d+)"/.exec(svg).map(Number);
    assert.deepEqual([w, h], [TECLADO.ancho, TECLADO.alto]);
    cerca(c.ancho, w * MM);
    cerca(c.alto, h * MM);
    cerca(c.x + c.ancho / 2, plano.margenX + plano.ancho / 2);
    const rb = cajaColgada(plano, 'reposabrazos');
    cerca(c.y, rb.y + rb.alto + TECLADO.hueco * MM);
    const caja = cajaDelTeclado(plano);
    for (const k of ['x', 'y', 'ancho', 'alto']) cerca(caja[k], c[k], 1e-6, k);
  });

  it('en perspectiva asoma por debajo del reposabrazos, por delante de él y más estrecho que el mueble', () => {
    const c = cajaDelTeclado(inclinado);
    const rb = cajaColgada(inclinado, 'reposabrazos');
    assert.ok(c.y < rb.y + rb.alto, 'el reposabrazos le tapa la tapa');
    assert.ok(c.y + c.alto > rb.y + rb.alto + 150, 'y se ven los dos teclados');
    assert.ok(c.ancho > plano.piezas.teclado.ancho && c.ancho < rb.ancho * .7);
  });

  it('las patas apoyan en el suelo, y caben al alejar del todo', () => {
    for (const g of [plano, inclinado]) {
      const patas = vertices().filter(p => p.alto === 0 && !p.mancha);
      const t = g.teclado.plano;
      const abajo = patas.map(p => g.origen.y + g.suelo / (1 - (TECLADO.z + p.z) * MM * (1 - t) / g.perspectiva));
      cerca(Math.max(...abajo), g.altoConPie, 1e-3);
      assert.ok(patas.every(p => p.altoPlano === 0));
    }
  });

  it('la hoja del mueble pone su caja donde se ve', () => {
    for (const g of [plano, inclinado]) {
      const c = cajaDelTeclado(g);
      const r = cssDelMueble(g).split('\n').find(l => l.includes('> .mueble-teclado '));
      const [x, y, w, h] = /left: ([-\d.]+)px; top: ([-\d.]+)px; width: ([-\d.]+)px; height: ([-\d.]+)px/.exec(r).slice(1).map(Number);
      cerca(x, c.x, .01); cerca(y, c.y, .01); cerca(w, c.ancho, .01); cerca(h, c.alto, .01);
    }
  });

  it('al aplanar, la tecla que está bajo el dedo no se mueve', () => {
    const c = cajaDelTeclado(inclinado);
    const [x, y] = [c.x + c.ancho * .3, c.y + c.alto * .8];
    const p = trasladarPunto(inclinado, plano, x, y);
    const d = plano.piezas.teclado;
    cerca((p.x - d.x) / d.ancho, .3);
    cerca((p.y - d.y) / d.alto, .8);
    // También con quien mira yendo con la vista
    const vista = { s: .4, x: 20, y: -300, w: 900 };
    const ancla = { x: vista.x + x * vista.s, y: vista.y + y * vista.s };
    const hacia = (mira) => calcularMueble({ inclinacion: 30, margenMinimo: 300, mira });
    const v = desplazamientoAnclado(inclinado, hacia, ancla, vista, true);
    const b = cajaDelTeclado(hacia((vista.w / 2 - v.x) / vista.s));
    cerca((ancla.x - v.x) / vista.s, b.x + b.ancho * .3, 1);
  });
});

describe('El teclado en el mueble: la malla', () => {
  it('plano es el dibujo: cada punto, donde dice su textura, y nada se adelanta', () => {
    for (const p of vertices({ pulsadas: ['upper-C4', 'lower-As5'] })) {
      if (p.mancha) continue;
      assert.equal(p.zPlano, 0);
      if (p.tinta === 1 && p.u === 0 && p.v === 0) continue;                      // las patas
      cerca(p.u, (p.x + TECLADO.ancho / 2) / TECLADO.ancho, 1e-5);
      cerca(p.v, (plano.teclado.arribaPlano - p.altoPlano) / TECLADO.alto, 1e-5);
    }
  });

  it('las teclas, con los nombres de las del dibujo', () => {
    const ids = [...svg.matchAll(/id="((?:upper|lower)-[A-G]s?\d)" class="(white|black)-key"/g)];
    assert.equal(ids.length, 122);
    const sin = mallaTeclado({ arribaPlano: 746 });
    for (const [, id] of ids) {
      const con = mallaTeclado({ arribaPlano: 746, pulsadas: [id] });
      assert.ok(con.length !== sin.length || con.some((n, i) => n !== sin[i]), `${id} no baja`);
    }
    assert.deepEqual(mallaTeclado({ arribaPlano: 746, pulsadas: ['upper-H9'] }), sin);
  });

  it('una pulsada cambia donde está en el dibujo, y solo ella', () => {
    // El do central de arriba, en su sitio del SVG
    const [, x0, y0] = /id="upper-C4"[^>]* d="M([\d.]+),([\d.]+) h([\d.]+)/.exec(svg).map(Number);
    const tecla = vertices({ pulsadas: ['upper-C4'] }).filter(p => p.luzPlana !== 1 && p.luzPlana !== .75);
    assert.equal(tecla.length, 6);
    cerca(Math.min(...tecla.map(p => p.u)) * TECLADO.ancho, x0, 1);
    cerca(Math.min(...tecla.map(p => p.v)) * TECLADO.alto, y0, 1);
  });

  it('en su ventana, quedan las patas y su sombra', () => {
    const queda = vertices({ fuera: true, pulsadas: ['upper-C4'] });
    assert.ok(queda.length > 0 && queda.every(p => p.mancha || (p.u === 0 && p.v === 0)));
  });
});

describe('El dibujo del teclado (keyboards.svg)', () => {
  it('tiene las zonas por las que se arrastra su ventana', () => {
    const ventana = readFileSync(path.join(ROOT, 'src/assets/js/ui/keyboardWindow.js'), 'utf8');
    const zonas = /DRAG_SELECTORS = \[([^\]]+)\]/.exec(ventana)[1].match(/#[\w-]+/g);
    assert.ok(zonas.length >= 5);
    for (const z of [...zonas, '#keyboard-upper', '#keyboard-lower']) assert.ok(svg.includes(`<g id="${z.slice(1)}"`), z);
    const [w, h] = /ASPECT_RATIO = (\d+) \/ (\d+)/.exec(ventana).slice(1).map(Number);
    assert.deepEqual([w, h], [TECLADO.ancho, TECLADO.alto]);
  });

  it('va dentro de la página: sus degradados no se llaman como los de otro dibujo', () => {
    for (const [, id] of svg.matchAll(/<(?:pattern|linearGradient|radialGradient) id="([^"]+)"/g)) assert.match(id, /^tec-/);
    for (const [, id] of svg.matchAll(/url\(#([^)]+)\)/g)) assert.ok(svg.includes(`id="${id}"`), id);
  });
});
