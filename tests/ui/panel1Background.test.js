/**
 * Fondo vectorial del panel 1 (filtros, envolventes, moduladores de anillo,
 * reverberación y eco).
 *
 * Fija lo que se dio por bueno al pasar el panel 1 de la foto al dibujo:
 * - la web inyecta panel1_bg.svg en línea y ya no pinta la foto de fondo;
 * - el service worker lo precachea y ya no precachea la foto;
 * - el SVG está en px del panel (760×760), con clases e ids propios (p1…),
 *   porque al ir en línea su <style> y sus ids son globales en la página;
 * - lleva text-rendering="geometricPrecision" (ver el panel 4);
 * - los adornos de los mandos (▼, flechas curvas, rótulos del selector de
 *   modo, símbolo de envolvente y −/+) van con <use> en el centro de cada
 *   mando del blueprint, más el pequeño desplazamiento de la serigrafía
 *   medido en la foto: si se mueve un mando sin el dibujo, falla;
 * - las flechas grabadas son curvas y con la punta cóncava, como en el 4;
 * - todos los mandos tienen widget en la web: el dibujo no pinta ninguno.
 */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import panel1Blueprint from '../../src/assets/js/panelBlueprints/panel1.blueprint.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const leer = (rel) => readFileSync(path.join(ROOT, rel), 'utf8');

const svg = leer('src/assets/panels/panel1_bg.svg');
const { layout, modules } = panel1Blueprint;

/** Centro (px del panel) de un mando: grupo del layout, módulo y clave. */
function centro(grupo, modulo, mando) {
  const m = grupo ? layout[grupo].modules[modulo] : layout[modulo];
  return [m.box.x + m.centers[mando].x, m.box.y + m.centers[mando].y];
}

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

const FILTROS = ['flp1', 'flp2', 'flp3', 'flp4', 'fhp1', 'fhp2', 'fhp3', 'fhp4'];
const ENV = ['envelopeShaper1', 'envelopeShaper2', 'envelopeShaper3'];

// Con ▼ y dos flechas
const CON_FLECHAS = [
  ...FILTROS.map(m => centro('filters', m, 'frequency')),
  ...FILTROS.map(m => centro('filters', m, 'response')),
  ...ENV.flatMap(e => ['delay', 'attack', 'decay', 'sustain', 'release', 'envelopeLevel']
    .map(k => centro('envelopeShapers', e, k))),
  centro(null, 'reverberation', 'mix'), centro(null, 'echo', 'mix')
];
// Solo con ▼
const SOLO_TRIANGULO = [
  ...FILTROS.map(m => centro('filters', m, 'level')),
  ...ENV.map(e => centro('envelopeShapers', e, 'signalLevel')),
  ...['ringModulator1', 'ringModulator2', 'ringModulator3'].map(m => centro('ringModulators', m, 'level')),
  centro(null, 'reverberation', 'level'),
  centro(null, 'echo', 'delay'), centro(null, 'echo', 'feedback'), centro(null, 'echo', 'level')
];

describe('Panel 1 - fondo vectorial', () => {

  it('la web lo inyecta en línea y ya no usa la foto', () => {
    const app = leer('src/assets/js/app.js');
    assert.match(app, /^\s*injectInlinePanelSvgBackground\('panel-1', '\.\/assets\/panels\/panel1_bg\.svg'\)/m);
    assert.doesNotMatch(app, /setPanelImageBackground\('panel-1'/);
    assert.ok(!existsSync(path.join(ROOT, 'src/assets/panels/panel_1.jpg')),
      'la foto se queda en design/, no en la web');
  });

  it('el service worker lo precachea y no la foto', () => {
    const sw = leer('src/sw.js');
    assert.match(sw, /'\.\/assets\/panels\/panel1_bg\.svg'/);
    assert.doesNotMatch(sw, /panel_1\.jpg/);
  });

  it('el CSS lo coloca debajo de los mandos, ocupando el panel', () => {
    const css = leer('src/assets/css/main.css');
    assert.match(css, /#panel-1 > \.panel-inline-bg,[^{]*\{[^}]*position: absolute;[^}]*inset: 0;[^}]*z-index: 0;/);
  });

  it('está en px del panel (760×760) y con las letras donde dicen sus métricas', () => {
    assert.match(svg, /^<svg width="760" height="760" viewBox="0 0 760 760" text-rendering="geometricPrecision"/);
  });

  it('clases e ids con prefijo propio (van en línea en la página)', () => {
    const clases = [...svg.matchAll(/class="([^"]+)"/g)].flatMap(m => m[1].split(/\s+/));
    assert.ok(clases.length > 0);
    for (const c of clases) assert.match(c, /^p1c\d+$/);
    const ids = [...svg.matchAll(/\sid="([^"]+)"/g)].map(m => m[1]);
    assert.ok(ids.length > 0);
    for (const id of ids) assert.match(id, /^p1-/);
  });

  it('sin imágenes incrustadas y solo con la fuente que carga la web', () => {
    assert.doesNotMatch(svg, /<image/);
    const familias = new Set([...svg.matchAll(/font-family:([^;}]+)/g)].map(m => m[1].trim()));
    assert.deepEqual([...familias], ["'Microgramma Extended'"]);
  });

  it('el ▼ de cada mando, en su mando', () => {
    emparejar('p1-tri', [...CON_FLECHAS, ...SOLO_TRIANGULO], 1.5);
  });

  it('las dos flechas, en los mandos que las llevan', () => {
    emparejar('p1-flecha-izq', CON_FLECHAS, 1.5);
    emparejar('p1-flecha-der', CON_FLECHAS, 1.5);
  });

  it('modos, GATE, símbolo de envolvente y −/+, en cada envolvente', () => {
    emparejar('p1-modo', ENV.map(e => centro('envelopeShapers', e, 'mode')), 0.5);
    const nivel = ENV.map(e => centro('envelopeShapers', e, 'envelopeLevel'));
    emparejar('p1-envolvente', nivel, 0.5);
    emparejar('p1-env-signos', nivel, 0.5);
  });

  it('las flechas grabadas son curvas, con la punta cóncava', () => {
    const num = '(-?[\\d.]+)';
    for (const id of ['p1-flecha-izq', 'p1-flecha-der']) {
      const g = svg.match(new RegExp(`<g id="${id}">(.*?)</g>`))[1];
      // Tallo "M x0 y0 Q cx cy x1 y1": el control, lejos de la cuerda
      const t = g.match(new RegExp(`<path d="M${num}[ ,]${num} ?Q${num}[ ,]${num} ?${num}[ ,]${num}"`));
      assert.ok(t, `${id}: sin tallo curvo`);
      const [x0, y0, cx, cy, x1, y1] = t.slice(1, 7).map(Number);
      const sep = Math.abs((x1 - x0) * (y0 - cy) - (x0 - cx) * (y1 - y0)) / Math.hypot(x1 - x0, y1 - y0);
      assert.ok(sep > 0.5, `${id}: el control a ${sep.toFixed(2)} px de la cuerda; es casi recto`);
      // Punta: vértice, barba, muesca, barba; la muesca metida (cóncava)
      const p = g.match(/<path d="M(-?[\d.]+) (-?[\d.]+) L(-?[\d.]+) (-?[\d.]+) L(-?[\d.]+) (-?[\d.]+) L(-?[\d.]+) (-?[\d.]+) Z"/);
      assert.ok(p, `${id}: sin punta`);
      const [vx, vy, b1x, b1y, qx, qy, b2x, b2y] = p.slice(1).map(Number);
      const largo = Math.hypot((b1x + b2x) / 2 - vx, (b1y + b2y) / 2 - vy);
      const hondo = largo - Math.hypot(qx - vx, qy - vy);
      assert.ok(largo > 3 && largo < 4.5, `${id}: punta de ${largo.toFixed(2)} px`);
      assert.ok(hondo > 0.6, `${id}: muesca de ${hondo.toFixed(2)} px`);
    }
  });

  it('todos los mandos tienen widget visible: el dibujo no pinta ninguno', () => {
    for (const [k, m] of Object.entries(modules)) {
      assert.equal(m.visible, true, `${k} tiene que verse: el fondo no lo dibuja`);
    }
  });
});
