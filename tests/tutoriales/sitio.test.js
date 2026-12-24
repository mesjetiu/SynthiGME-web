/** Dónde cae el aro, y adónde se lleva la vista. En la imagen de verdad: design/tutoriales/probar_sitio.mjs. */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { esquinasEnElLienzo, cajaDe, conSuRelieve, cajaEnPanel, LADO } from '../../src/assets/js/tutoriales/sitio.js';
import { vistaDeDetalle, vistaEnLoLibre, topesEnLoLibre } from '../../src/assets/js/navigation/detalle.js';
import { escenaMueble, planosDe, enVentana } from '../../src/assets/js/utils/escenaMueble.js';
import { calcularMueble } from '../../src/assets/js/utils/muebleGeometry.js';

const cerca = (a, b, que = '') => assert.ok(Math.abs(a - b) < 0.01, `${que} ${a} ≠ ${b}`);
const vista = { s: 0.4, x: -50, y: 20, w: 1280, h: 720 };
const caja = { x: 100, y: 600, w: 40, h: 120 };

describe('Tutoriales: dónde se ve algo de un panel', () => {
  it('los planos son los mismos con los que se pinta la escena', () => {
    const g = calcularMueble({ inclinacion: 40 });
    const { origen, planos, alzado } = escenaMueble(g);
    assert.deepEqual(planosDe(g), { origen, planos, alzado });
  });

  it('en un panel de frente, una caja recta a la escala de la vista', () => {
    const g = calcularMueble({ inclinacion: 40 });
    const h = g.huecos['panel-3'];
    const c = cajaDe(esquinasEnElLienzo(g, 'panel-3', { x: 0, y: 0, w: LADO, h: LADO }, vista));
    cerca(c.x, vista.x + h.x * vista.s, 'x');
    cerca(c.y, vista.y + h.y * vista.s, 'y');
    cerca(c.w, h.ancho * vista.s, 'ancho');
  });

  it('en el pupitre, cuatro esquinas en perspectiva, donde las pinta el lienzo', () => {
    const g = calcularMueble({ inclinacion: 67 });
    const h = g.huecos['panel-5'];
    const k = h.ancho / LADO;
    const e = esquinasEnElLienzo(g, 'panel-5', caja, vista);
    const p = enVentana(escenaMueble(g), 'pupitre', h.x + caja.x * k, h.y + caja.y * k, vista);
    cerca(e[0].x, p.x); cerca(e[0].y, p.y);
    assert.ok(e[2].x - e[3].x > e[1].x - e[0].x, 'lo de delante se ve más ancho');
  });

  it('lo que sobresale del panel 7 cuenta también por arriba; plano, o en otro panel, no', () => {
    const g = calcularMueble({ inclinacion: 67 });
    const alto = { alto: 14, aplanado: 0 };
    const base = cajaDe(conSuRelieve(g, 'panel-output', caja, vista));
    const entera = cajaDe(conSuRelieve(g, 'panel-output', caja, vista, alto));
    assert.ok(entera.y < base.y && entera.h > base.h);
    assert.equal(conSuRelieve(g, 'panel-output', caja, vista, { alto: 14, aplanado: 1 }).length, 4);
    assert.equal(conSuRelieve(g, 'panel-5', caja, vista, alto).length, 4);
  });

  it('un panel del pupitre se mide sin su postura, y se le devuelve', () => {
    const { document } = new JSDOM('<div id="panel-5" style="transform: rotateX(60deg)"><i></i></div>').window;
    const panel = document.getElementById('panel-5');
    const el = panel.firstChild;
    const rect = (left, top, width, height) => () => {
      assert.equal(panel.style.transform, 'none');
      return { left, top, width, height };
    };
    panel.getBoundingClientRect = rect(10, 10, 380, 380);
    el.getBoundingClientRect = rect(60, 110, 20, 10);
    assert.deepEqual(cajaEnPanel(panel, el), { x: 100, y: 200, w: 40, h: 20 });
    assert.equal(panel.style.transform, 'rotateX(60deg)');
    panel.getBoundingClientRect = rect(0, 0, 0, 0);
    assert.equal(cajaEnPanel(panel, el), null);
  });
});

describe('Navegación: llevar la vista a un detalle', () => {
  const panel = { x: 1000, y: 200, w: 760, h: 760 };
  const ventana = { w: 1440, h: 810 };
  const libre = { x: 300, y: 0, w: 1140, h: 810 };
  const ir = (o) => vistaDeDetalle({ panel, escala: 1, maxima: 6, ventana, libre, zona: { x: 300, y: 300, w: 40, h: 40 }, lado: 28, ...o });
  /** Dónde queda el centro del detalle, y su lado. */
  const queda = ({ s, x, y }, zona = { x: 300, y: 300, w: 40, h: 40 }) => ({
    x: (panel.x + zona.x + zona.w / 2) * s + x, y: (panel.y + zona.y + zona.h / 2) * s + y, lado: Math.min(zona.w, zona.h) * s
  });
  const dentro = (p, l) => p.x > l.x && p.x < l.x + l.w && p.y > l.y && p.y < l.y + l.h;

  it('si ya se ve bastante grande, el panel entero y centrado', () => {
    const v = ir();
    assert.equal(v.s, 1);
    cerca(v.x, (1440 - 760) / 2 - 1000);
    cerca(v.y, (810 - 760) / 2 - 200);
  });

  it('si no, se acerca hasta el tamaño pedido, con el detalle en lo libre', () => {
    const v = ir({ lado: 80 });
    assert.equal(v.s, 2);
    const q = queda(v);
    assert.equal(q.lado, 80);
    assert.ok(dentro(q, libre), JSON.stringify(q));
  });

  it('nunca queda debajo de la tarjeta, ni en las esquinas del panel', () => {
    const movil = { w: 764, h: 324 };
    const suLibre = { x: 250, y: 0, w: 514, h: 324 };
    for (const x of [0, 380, 730]) for (const y of [0, 380, 730]) {
      const zona = { x, y, w: 30, h: 30 };
      const q = queda(ir({ zona, lado: 40, escala: 0.42, ventana: movil, libre: suLibre }), zona);
      assert.ok(dentro(q, suLibre), `${x},${y}: ${JSON.stringify(q)}`);
    }
  });

  it('no se acerca más de lo que cabe, ni pasa de la escala máxima', () => {
    const fader = { x: 10, y: 400, w: 20, h: 300 };
    assert.ok(ir({ zona: fader, lado: 200 }).s * 300 < 810);
    assert.equal(ir({ zona: { x: 1, y: 1, w: 2, h: 2 }, lado: 500 }).s, 6);
  });
});

describe('Navegación: el Synthi entero al lado de lo que tape', () => {
  const abierta = { scale: 0.25, offsetX: 20, offsetY: -30 };
  const mueble = { x: 1000, y: 0, w: 3600, h: 1500 };

  it('mismo zoom, y el mueble en el centro de lo libre', () => {
    const v = vistaEnLoLibre(abierta, mueble, { x: 360, y: 0, w: 1080, h: 810 }, { w: 1440, h: 810 });
    assert.equal(v.scale, 0.25);
    assert.equal(1000 * 0.25 + v.offsetX, 360 + (1080 - 900) / 2);
    assert.equal(v.offsetY, -30, 'de alto no lo tapa nada: como estaba');
  });

  it('si no cabe, pegado al borde contrario a la tarjeta', () => {
    const v = vistaEnLoLibre(abierta, mueble, { x: 360, y: 0, w: 840, h: 810 }, { w: 1200, h: 810 });
    assert.equal((1000 + 3600) * 0.25 + v.offsetX, 1200);
  });

  it('con la tarjeta abajo, sube', () => {
    const v = vistaEnLoLibre(abierta, mueble, { x: 0, y: 0, w: 820, h: 600 }, { w: 820, h: 1180 });
    assert.equal(v.offsetX, 20);
    assert.equal(v.offsetY, (600 - 375) / 2);
  });

  it('de pie, el teclado (lo último del mueble) puede subir por encima de la tarjeta', () => {
    // Medido en 390 × 780: sin esto quedaba en y = 306, con la tarjeta desde 368
    const alto = 880;
    const [min, max] = topesEnLoLibre([780 - 195 - alto, 195], alto, { y: 0, h: 368 }, 195);
    assert.equal(min + alto, 368 - 195, 'su borde de abajo, hasta un margen por encima de la tarjeta');
    assert.equal(max, 195, 'hacia abajo, como estaba');
  });
});
