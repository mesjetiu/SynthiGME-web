/**
 * Fondo vectorial del panel 3 (12 osciladores, Noise Generators y Random
 * Control Voltage Generator).
 *
 * Fija lo que se dio por bueno al pasar el panel 3 del SVG hecho a mano en
 * Inkscape al generador (design/panels/Panel3/generar_panel3.py):
 * - la web inyecta panel3_bg.svg en línea y el service worker lo precachea;
 * - el SVG está en px del panel (760×760), con clases e ids propios (p3…),
 *   porque al ir en línea su <style> y sus ids son globales en la página;
 * - lleva text-rendering="geometricPrecision" (ver el panel 4);
 * - normalizado «como los planos del constructor»: los 12 osciladores son el
 *   MISMO dibujo, puesto con <use> en el mando 1 de cada uno más un
 *   desplazamiento común; los adornos de los nueve mandos de abajo, con <use>
 *   en el centro de cada mando. Si se mueven los mandos sin el dibujo, falla;
 * - los ▼ y los quesitos, con la forma medida en la foto;
 * - se dibuja en lo medido y cada capa lleva la transformación a la placa
 *   real, y' = Y0 + KY·y, la misma que P3 (utils/panelPlaca.js) para los
 *   mandos («Paneles 3 y 4, línea a línea» en
 *   module_research/mueble/pupitre-foto.md).
 *
 * Los centros de los mandos salen del blueprint (caja del slot) más la
 * posición del mando dentro de la caja según la geometría de la web
 * (tests/visual/baseline/panel-3.geom.json, la que captura visual:compare).
 */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import panel3Blueprint from '../../src/assets/js/panelBlueprints/panel3.blueprint.js';
import { P3 } from '../../src/assets/js/utils/panelPlaca.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const leer = (rel) => readFileSync(path.join(ROOT, rel), 'utf8');

const svg = leer('src/assets/panels/panel3_bg.svg');
const geom = JSON.parse(leer('tests/visual/baseline/panel-3.geom.json'));
const { oscillatorSlots, layout, noiseUI, randomCVUI } = panel3Blueprint;

/** Un punto del dibujo (lo medido), en la placa real: la transformación de las capas. */
const enPlaca = ([x, y]) => [P3.x0 + P3.kx * x, P3.y0 + P3.ky * y];

/** Posiciones de los <use> de un dibujo, en la placa real. */
function usos(id) {
  return [...svg.matchAll(new RegExp(`<use href="#${id}" transform="translate\\(([-\\d.]+),([-\\d.]+)\\)"`, 'g'))]
    .map(m => enPlaca([Number(m[1]), Number(m[2])]));
}

/** Centro de un elemento de la web capturado en geom.json. */
function centroWeb(clave) {
  const e = geom.find(g => g.k.endsWith(clave));
  assert.ok(e, `no está en geom.json: ${clave}`);
  const [x, y, w, h] = e.r;
  return [x + w / 2, y + h / 2];
}

// ─── Centros de los mandos ──────────────────────────────────────────────────

// Mando 1 de cada oscilador: donde se midió en el panel dibujado (el mismo
// sitio de su caja en los doce: 32,02 de la columna, 93 + 103,3 por fila;
// OSC_K1 en generar_panel3.py), llevado a la placa real.
const MANDO1 = oscillatorSlots.map((s, i) => enPlaca([32.02 + (i >= 6 ? 375 : 0), 93 + 103.3 * (i % 6)]));

/** Centros de los mandos de un módulo de abajo, con la geometría de la web:
 *  borde de 1 px, relleno, desplazamiento de la fila y la fila centrada. */
function filaAbajo(box, ui, n) {
  const pad = ui.padding;
  const interior = box.w - 2 - pad.left - pad.right;
  const fila = n * ui.knobSize + ui.knobGap.reduce((a, b) => a + b, 0);
  let x = box.x + 1 + pad.left + ui.knobRowOffsetX + (interior - fila) / 2 + ui.knobSize / 2;
  const y = box.y + 1 + pad.top + ui.knobRowOffsetY + ui.knobSize / 2;
  const c = [];
  for (let i = 0; i < n; i++) {
    c.push([x, y]);
    x += ui.knobSize + (ui.knobGap[i] ?? 0);
  }
  return c;
}
const [N1_COLOUR, N1_LEVEL] = filaAbajo(layout.noise1.box, noiseUI, 2);
const [N2_COLOUR, N2_LEVEL] = filaAbajo(layout.noise2.box, noiseUI, 2);
const [MEAN, VARIANCE, V1, V2, KEY] = filaAbajo(layout.randomCV.box, randomCVUI, 5);

const cerca = (a, b, tol) => Math.hypot(a[0] - b[0], a[1] - b[1]) <= tol;

/** Cada mando tiene su adorno exactamente en su centro, y no sobra ninguno.
 *  (0,05 px: Chromium coloca en unidades de 1/64 px, y el hueco de 12,9 entre
 *  mandos del Random CV le queda en 12,89; el SVG sigue a la web.) */
function emparejar(id, centros, tol = 0.05) {
  const u = usos(id);
  assert.equal(u.length, centros.length, `${id}: ${u.length} usos para ${centros.length} mandos`);
  for (const c of centros) {
    assert.ok(u.some(p => cerca(p, c, tol)),
      `${id}: el mando de (${c[0].toFixed(2)}, ${c[1].toFixed(2)}) no tiene su adorno`);
  }
}

describe('Panel 3 - fondo vectorial', () => {

  it('la web lo inyecta en línea y ya no usa el SVG hecho a mano', () => {
    const app = leer('src/assets/js/app.js');
    assert.match(app, /^\s*injectInlinePanelSvgBackground\('panel-3', '\.\/assets\/panels\/panel3_bg\.svg'\)/m);
    assert.doesNotMatch(app, /panel_3\.svg/);
    assert.ok(!existsSync(path.join(ROOT, 'src/assets/panels/panel_3.svg')),
      'el SVG de Inkscape se queda en design/, no en la web');
  });

  it('el service worker lo precachea', () => {
    const sw = leer('src/sw.js');
    assert.match(sw, /'\.\/assets\/panels\/panel3_bg\.svg'/);
    assert.doesNotMatch(sw, /panel_3\.svg/);
  });

  it('el CSS lo coloca debajo de los mandos, ocupando el panel', () => {
    const css = leer('src/assets/css/main.css');
    assert.match(css, /#panel-3 > \.panel-inline-bg[^{]*\{[^}]*position: absolute;[^}]*inset: 0;[^}]*z-index: 0;/);
  });

  it('está en px del panel y con las letras donde dicen sus métricas', () => {
    assert.match(svg, /^<svg width="760" height="760" viewBox="0 0 760 760" text-rendering="geometricPrecision"/);
  });

  it('cada capa, del panel dibujado a la placa real con la transformación de P3', () => {
    const fuente = leer('design/panels/Panel3/panel3_source.svg');
    const matriz = `matrix(${P3.kx} 0 0 ${P3.ky} ${P3.x0} ${P3.y0})`;
    const capas = [...fuente.matchAll(/<g inkscape:groupmode="layer"[^>]*>/g)].map(m => m[0]);
    assert.equal(capas.length, 4);
    for (const c of capas) assert.ok(c.includes(`transform="${matriz}"`), c);
    // en el publicado, las cuatro capas siguen con su transformación
    assert.equal(svg.split(`<g transform="${matriz}">`).length - 1, 4);
    // el generador usa los mismos KY e Y0
    const gen = leer('design/panels/Panel3/generar_panel3.py');
    assert.match(gen, new RegExp(`^KY, Y0 = ${P3.ky}, ${P3.y0}$`, 'm'));
  });

  it('lo impreso deja en la placa los márgenes medidos en la foto 14', () => {
    // primera raya de arriba (y 19 en lo dibujado) y última de abajo (745,5):
    // en la foto 14 enderezada, a 36 y 749,3 px de la placa de 760 (±1)
    const [, arriba] = enPlaca([0, 19]);
    const [, abajo] = enPlaca([0, 745.5]);
    assert.ok(Math.abs(arriba - 36) < 1, `raya de arriba a ${arriba}`);
    assert.ok(Math.abs(abajo - 749.3) < 1, `raya de abajo a ${abajo}`);
  });

  it('clases e ids con prefijo propio (van en línea en la página)', () => {
    const clases = [...svg.matchAll(/class="([^"]+)"/g)].flatMap(m => m[1].split(/\s+/));
    assert.ok(clases.length > 0);
    for (const c of clases) assert.match(c, /^p3c\d+$/);
    const ids = [...svg.matchAll(/\sid="([^"]+)"/g)].map(m => m[1]);
    assert.ok(ids.length > 0);
    for (const id of ids) assert.match(id, /^p3-/);
  });

  it('sin imágenes incrustadas y solo con la fuente que carga la web', () => {
    assert.doesNotMatch(svg, /<image/);
    const familias = new Set([...svg.matchAll(/font-family:([^;}]+)/g)].map(m => m[1].trim()));
    assert.deepEqual([...familias], ["'Microgramma Extended'"]);
  });

  it('los mandos 1 de los doce osciladores están en el mismo sitio de su caja', () => {
    for (let n = 1; n <= 12; n++) {
      const web = centroWeb(`#panel3-osc-${n}[1]>div.sgme-osc__bottom[1]>div.sgme-osc__knobs[1]>div.sgme-osc__knob-shell[1]`);
      // (0,03 px: las cajas van a 1/64 px y geom.json, a dos decimales)
      assert.ok(cerca(web, MANDO1[n - 1], 0.03), `oscilador ${n}: la web lo pone en (${web})`);
    }
  });

  it('los centros de abajo, calculados del blueprint, son los de la web', () => {
    const web = (m, i) => centroWeb(`#panel3-${m}[1]>div.${m.startsWith('noise') ? 'noise-generator' : 'random-cv'}__knobs[1]>div.${m.startsWith('noise') ? 'noise-generator' : 'random-cv'}__knob-shell[${i}]`);
    const pares = [[N1_COLOUR, 'noise-1', 1], [N1_LEVEL, 'noise-1', 2], [N2_COLOUR, 'noise-2', 1], [N2_LEVEL, 'noise-2', 2]];
    for (const [c, m, i] of pares) assert.ok(cerca(c, web(m, i), 0.05), `${m} mando ${i}`);
    // Random CV: los centros de la web, a menos de 0,05 px
    const random = geom.filter(g => /random.*knob-shell\[\d\]$/i.test(g.k)).map(g => [g.r[0] + g.r[2] / 2, g.r[1] + g.r[3] / 2]);
    assert.equal(random.length, 5);
    [MEAN, VARIANCE, V1, V2, KEY].forEach((c, i) => assert.ok(cerca(c, random[i], 0.05), `Random CV mando ${i + 1}`));
  });

  it('los doce osciladores son el mismo dibujo, en su mando 1 más un desplazamiento común', () => {
    const u = usos('p3-oscilador');
    assert.equal(u.length, 12);
    const despl = u.map((p, i) => [p[0] - MANDO1[i][0], p[1] - MANDO1[i][1]]);
    for (const d of despl) {
      assert.ok(cerca(d, despl[0], 0.01), `el desplazamiento no es común: ${d} frente a ${despl[0]}`);
    }
    // La media de la serigrafía de los 12 en la foto: medio píxel a la derecha
    assert.ok(Math.hypot(...despl[0]) < 1, `desplazamiento ${despl[0]}`);
  });

  it('cada oscilador tiene su barra OSCILLATOR con su número', () => {
    for (let n = 1; n <= 12; n++) {
      const m = svg.match(new RegExp(`<mask id="p3-mascara-osc${n}"[^>]*>(.*?)</mask>`));
      assert.ok(m, `falta la barra del oscilador ${n}`);
      assert.match(m[1], />OSCILLATOR</);
      assert.match(m[1], new RegExp(`>${n}<`));
    }
  });

  it('el dibujo del oscilador: seis ▼ y seis quesitos con la forma medida', () => {
    const osc = svg.match(/<g id="p3-oscilador">(.*?)<\/g>/)[1];
    // (el optimizador quita el espacio delante de los negativos)
    const tris = [...osc.matchAll(/<path d="(M[^"A]*?Z)"/g)]
      .filter(m => /^M[^A-Z]*L[^A-Z]*L[^A-Z]*Z$/.test(m[1]))
      .map(m => m[1].match(/-?\d*\.?\d+/g).map(Number));
    assert.equal(tris.length, 6);
    tris.forEach(([x0, y0, x1, y1, xp, yp], k) => {
      assert.ok(y0 === y1 && Math.abs(x1 - x0 - 5.83) < 0.02, `▼ ${k + 1}: ancho ${x1 - x0}`);
      assert.ok(Math.abs(yp - y0 - 5.01) < 0.02, `▼ ${k + 1}: alto ${yp - y0}`);
      // al paso de la serigrafía, 54,117 (los mandos de la web van a 54,296)
      assert.ok(Math.abs(xp - (-1.01 + 54.117 * k)) < 0.01, `▼ ${k + 1} en x=${xp}`);
    });
    const quesos = [...osc.matchAll(/A22\.6 22\.6 0 0 1/g)];
    assert.equal(quesos.length, 6);
  });

  it('▼, quesito y rótulo en cada mando de abajo', () => {
    const todos = [N1_COLOUR, N1_LEVEL, N2_COLOUR, N2_LEVEL, MEAN, VARIANCE, V1, V2, KEY];
    emparejar('p3-tri-fila', todos);
    emparejar('p3-quesito-fila', todos);
    emparejar('p3-rotulo-colour', [N1_COLOUR, N2_COLOUR]);
    emparejar('p3-rotulo-level', [N1_LEVEL, N2_LEVEL]);
    emparejar('p3-rotulo-mean', [MEAN]);
    emparejar('p3-rotulo-variance', [VARIANCE]);
    emparejar('p3-rotulo-v1', [V1]);
    emparejar('p3-rotulo-v2', [V2]);
    emparejar('p3-rotulo-key', [KEY]);
    const tri = svg.match(/<g id="p3-tri-fila"><path d="(M[^"A]*?Z)"/);
    assert.ok(tri, 'p3-tri-fila: no es un triángulo');
    const [x0, y0, x1, , , yp] = tri[1].match(/-?\d*\.?\d+/g).map(Number);
    assert.ok(Math.abs(x1 - x0 - 7.21) < 0.02 && Math.abs(yp - y0 - 6.46) < 0.02);
    assert.match(svg, /<g id="p3-quesito-fila"><path d="[^"]*A30\.56 30\.56 0 0 1/);
  });

  it('flechas curvas: Low/High en los COLOUR, −/+ en MEAN y VARIANCE; KEY sin el «+» (no se ve en la foto)', () => {
    emparejar('p3-flecha-ruido-izq', [N1_COLOUR, N2_COLOUR]);
    emparejar('p3-flecha-ruido-der', [N1_COLOUR, N2_COLOUR]);
    emparejar('p3-low', [N1_COLOUR, N2_COLOUR]);
    emparejar('p3-high', [N1_COLOUR, N2_COLOUR]);
    emparejar('p3-flecha-random-izq', [MEAN, VARIANCE, KEY]);
    emparejar('p3-flecha-random-der', [MEAN, VARIANCE, KEY]);
    emparejar('p3-menos', [MEAN, VARIANCE, KEY]);
    emparejar('p3-mas', [MEAN, VARIANCE]);
  });

  it('la chapa dice TIME BETWEEN SELECTIONS (no CONNECTIONS)', () => {
    assert.match(svg, />SELECTIONS</);
    assert.doesNotMatch(svg, /CONNECTIONS/);
  });
});
