/**
 * Fondo vectorial del panel 2 (osciloscopio, frecuencímetro, banco de
 * octavas, Input Amplifier Level y External Treatment Devices).
 *
 * Fija lo que se dio por bueno al pasar el panel 2 de la foto al dibujo:
 * - la web inyecta panel2_bg.svg en línea y ya no pinta la foto de fondo;
 * - el service worker lo precachea y ya no precachea la foto;
 * - el SVG está en px del panel (760×760), con clases e ids propios (p2…),
 *   porque al ir en línea su <style> y sus ids son globales en la página;
 * - lleva text-rendering="geometricPrecision" (ver el panel 4);
 * - los adornos de cada mando de las tres filas (▼, CHANNEL y las cifras)
 *   van con <use> en el centro del mando del blueprint más el
 *   desplazamiento de su serigrafía medido en la foto (la fila sube hacia
 *   la derecha, la foto está girada): si se mueven los mandos sin el
 *   dibujo, falla. Los ▼, con la forma medida en la foto;
 * - los mandos sin audio (FUNCTION, RANGE y los ocho de los envíos y
 *   retornos) existen en la web: el dibujo no los pinta y sin ellos
 *   desaparecerían con la foto.
 */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import panel2Blueprint from '../../src/assets/js/panelBlueprints/panel2.blueprint.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const leer = (rel) => readFileSync(path.join(ROOT, rel), 'utf8');

const svg = leer('src/assets/panels/panel2_bg.svg');
const { layout, modules } = panel2Blueprint;

/** Posiciones de los <use> de un dibujo. */
function usos(id) {
  return [...svg.matchAll(new RegExp(`<use href="#${id}" transform="translate\\(([-\\d.]+),([-\\d.]+)\\)"`, 'g'))]
    .map(m => [Number(m[1]), Number(m[2])]);
}

/** Cada mando tiene su adorno a menos de tol px, y no sobra ninguno. */
function emparejar(id, centros, tol) {
  const u = usos(id);
  assert.equal(u.length, centros.length, `${id}: ${u.length} usos para ${centros.length} mandos`);
  for (const [cx, cy] of centros) {
    const d = Math.min(...u.map(([x, y]) => Math.hypot(x - cx, y - cy)));
    assert.ok(d <= tol, `${id}: el mando de (${cx}, ${cy}) tiene su adorno a ${d.toFixed(2)} px`);
  }
}

/** Centro x (px del panel) del mando i de una fila de 8 del blueprint. */
function centroFila(fila, i) {
  const ancho = 8 * fila.knobSize + 7 * fila.knobGap;
  const x0 = fila.box.x + (fila.box.w - ancho) / 2 + (fila.knobsRowOffset?.x ?? 0);
  return x0 + fila.knobSize / 2 + i * (fila.knobSize + fila.knobGap);
}

describe('Panel 2 - fondo vectorial', () => {

  it('la web lo inyecta en línea y ya no usa la foto', () => {
    const app = leer('src/assets/js/app.js');
    assert.match(app, /^\s*injectInlinePanelSvgBackground\('panel-2', '\.\/assets\/panels\/panel2_bg\.svg'\)/m);
    assert.doesNotMatch(app, /setPanelImageBackground\('panel-2'/);
    assert.ok(!existsSync(path.join(ROOT, 'src/assets/panels/panel_2.jpg')),
      'la foto se queda en design/, no en la web');
  });

  it('el service worker lo precachea y no la foto', () => {
    const sw = leer('src/sw.js');
    assert.match(sw, /'\.\/assets\/panels\/panel2_bg\.svg'/);
    assert.doesNotMatch(sw, /panel_2\.jpg/);
  });

  it('el CSS lo coloca debajo de los mandos, ocupando el panel', () => {
    const css = leer('src/assets/css/main.css');
    assert.match(css, /#panel-2 > \.panel-inline-bg[^{]*\{[^}]*position: absolute;[^}]*inset: 0;[^}]*z-index: 0;/);
  });

  it('está en px del panel: 760×760', () => {
    assert.match(svg, /^<svg width="760" height="760" viewBox="0 0 760 760"/);
  });

  it('clases e ids con prefijo propio (van en línea en la página)', () => {
    const clases = [...svg.matchAll(/class="([^"]+)"/g)].flatMap(m => m[1].split(/\s+/));
    assert.ok(clases.length > 0);
    for (const c of clases) assert.match(c, /^p2c\d+$/);
    const ids = [...svg.matchAll(/\sid="([^"]+)"/g)].map(m => m[1]);
    assert.ok(ids.length > 0);
    for (const id of ids) assert.match(id, /^p2-/);
  });

  it('sin imágenes incrustadas y solo con la fuente que carga la web', () => {
    assert.doesNotMatch(svg, /<image/);
    const familias = new Set([...svg.matchAll(/font-family:([^;}]+)/g)].map(m => m[1].trim()));
    assert.deepEqual([...familias], ["'Microgramma Extended'"]);
  });

  it('está en px del panel y con las letras donde dicen sus métricas', () => {
    assert.match(svg, /^<svg width="760" height="760" viewBox="0 0 760 760" text-rendering="geometricPrecision"/);
  });

  // Centros de los mandos. En x, las columnas del blueprint; en y, donde los
  // pone la web (tests/visual/baseline/panel-2.geom.json) en las dos filas
  // de Input Amplifier y, en los envíos y retornos, los del blueprint.
  const fila = (clave, y) => [0, 1, 2, 3, 4, 5, 6, 7].map(i => [centroFila(layout[clave], i), y]);
  const OCTAVAS = fila('octaveFilterBank', 525.5);
  const ENTRADAS = fila('inputAmplifierLevel', 618.5);
  const ENVIOS = ['extTreatmentSend', 'extTreatmentReturn']
    .flatMap(k => layout[k].knobs.map(c => [layout[k].box.x + c.x, layout[k].box.y + c.y]));
  // La serigrafía se aparta de su mando hasta 1,65 px (el ▼ de 8000)
  const TOL = 2;

  it('▼ en cada mando de las tres filas', () => {
    emparejar('p2-tri-octavas', OCTAVAS, TOL);
    emparejar('p2-tri-entradas', ENTRADAS, TOL);
    emparejar('p2-tri-envios', ENVIOS, TOL);
  });

  it('los ▼ tienen la forma medida en la foto (más anchos que antes, de 6,4 a 6,7)', () => {
    for (const f of ['octavas', 'entradas', 'envios']) {
      const m = svg.match(new RegExp(`<g id="p2-tri-${f}"><path d="M(-?[\\d.]+) ?(-?[\\d.]+) L(-?[\\d.]+) ?(-?[\\d.]+) L(-?[\\d.]+) ?(-?[\\d.]+) Z"`));
      assert.ok(m, `p2-tri-${f}: no es un triángulo`);
      const [x0, y0, x1, y1, , y2] = m.slice(1).map(Number);
      const ancho = x1 - x0, alto = y2 - y0;
      assert.ok(y0 === y1 && ancho > 6.3 && ancho < 6.8, `p2-tri-${f}: ancho ${ancho.toFixed(2)}`);
      assert.ok(alto > 5.4 && alto < 5.9, `p2-tri-${f}: alto ${alto.toFixed(2)}`);
    }
  });

  it('cada frecuencia sobre su mando del banco de octavas', () => {
    ['63', '125', '250', '500', '1000', '2000', '4000', '8000']
      .forEach((s, i) => emparejar(`p2-frec-${s}`, [OCTAVAS[i]], TOL));
  });

  it('CHANNEL y su número sobre cada mando de las entradas', () => {
    emparejar('p2-channel', ENTRADAS, TOL);
    for (let n = 1; n <= 8; n++) emparejar(`p2-canal-${n}`, [ENTRADAS[n - 1]], TOL);
  });

  it('el número de cada envío y cada retorno, sobre su mando', () => {
    for (let n = 1; n <= 4; n++) emparejar(`p2-envio-${n}`, [ENVIOS[n - 1], ENVIOS[n + 3]], TOL);
  });

  it('los mandos de envíos y retornos van en las columnas de Input Amplifier Level', () => {
    const ia = layout.inputAmplifierLevel;
    const centros = ['extTreatmentSend', 'extTreatmentReturn']
      .flatMap(k => layout[k].knobs.map(c => layout[k].box.x + c.x));
    assert.equal(centros.length, 8);
    centros.forEach((x, i) => assert.ok(Math.abs(x - centroFila(ia, i)) < 1e-9,
      `mando ${i + 1}: x=${x}; la columna está en ${centroFila(ia, i)}`));
    for (const k of ['frequencyMeter', 'extTreatmentSend', 'extTreatmentReturn']) {
      assert.equal(modules[k].visible, true, `${k} tiene que verse: el dibujo no pinta sus mandos`);
    }
  });

  it('los selectores del frecuencímetro: seis funciones y cuatro rangos', () => {
    const { function: fn, range } = layout.frequencyMeter.selectors;
    assert.equal(fn.labels.length, 6);
    assert.equal(range.labels.length, 4);
    for (const s of [fn, range]) {
      assert.ok(s.minAngle < 360 && s.maxAngle > 360, 'el arco pasa por las 12');
      assert.ok(s.initial >= 0 && s.initial < s.labels.length);
    }
  });
});
