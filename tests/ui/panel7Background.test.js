/**
 * Fondo vectorial del panel 7 (joysticks, secuenciador y 8 canales de salida).
 *
 * Fija lo que se dio por bueno al pasar el panel 7 de la foto al dibujo:
 * - la web inyecta panel7_bg.svg en línea (como los paneles 3, 5 y 6) y ya
 *   no pinta la foto de fondo;
 * - el service worker lo precachea (si no, offline el panel sale vacío);
 * - el SVG está en px del panel (760 × 814), con clases e ids propios (p7…),
 *   porque al ir en línea su <style> y sus ids son globales en la página;
 * - se dibuja en lo medido (el panel cuadrado de la foto recortada) y cada
 *   capa lleva la transformación al panel real, y' = 60 + 0,952·y, la misma
 *   que P7 (utils/panel7Geometry.js) para los mandos; los tornillos, que son
 *   redondos, van estirados antes para salir redondos (fase B de
 *   module_research/mueble/pupitre-foto.md);
 * - lleva text-rendering="geometricPrecision" (ver el panel 4);
 * - los adornos de cada mando (▼, flechas, rótulos, minúsculas, OFF, LEVEL,
 *   escala) van con <use> en el centro del mando más el desplazamiento de su
 *   serigrafía medido en la foto (que no va al paso de los agujeros): si se
 *   mueven los mandos sin el dibujo, falla. Ranura, piloto y tornillo de
 *   cada canal, en cambio, van justo al paso de las cajas;
 * - las flechas de low/high y left/right son grabadas (tallo curvo y punta
 *   larga y cóncava, como en el 4), y las de los RANGE, dobles y cóncavas.
 */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import panel7Blueprint from '../../src/assets/js/panelBlueprints/panel7.blueprint.js';
import { P7 } from '../../src/assets/js/utils/panel7Geometry.js';
import { altoPanel } from '../../src/assets/js/utils/panelBox.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const leer = (rel) => readFileSync(path.join(ROOT, rel), 'utf8');

const svg = leer('src/assets/panels/panel7_bg.svg');
const { layout } = panel7Blueprint;

/** Del panel cuadrado (lo medido, en lo que se dibuja) al panel real. */
const enREAL = (y) => P7.y0 + P7.k * y;

/** Posiciones de los <use> de un dibujo, en el panel real (todos van en capas con la transformación). */
function usos(id) {
  return [...svg.matchAll(new RegExp(`<use href="#${id}" transform="translate\\(([-\\d.]+),([-\\d.]+)\\)"`, 'g'))]
    .map(m => [Number(m[1]), enREAL(Number(m[2]))]);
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

// Centros de los mandos (px del panel). En x, el eje de cada caja de canal;
// en y, donde los ponía la web en el panel cuadrado (medido con
// design/panels/medir/centros.mjs), llevado al real.
const EJES = layout.outputChannels.boxes.map(b => b.x + b.w / 2);
const FILTER = EJES.map(x => [x, enREAL(386)]);
const PAN = EJES.map(x => [x, enREAL(469)]);
const FADER = EJES.map(x => [x, enREAL(640)]);
// Range de los joysticks: a 52 px del borde exterior de su caja (los dos
// joysticks son simétricos), el de arriba (↕) en y 200,5 y el de abajo (↔) en 283,5.
const jl = layout.joystickLeft.box, jr = layout.joystickRight.box;
const RANGE_X = [jl.x + 52, jr.x + jr.w - 52];
const RANGE_V = RANGE_X.map(x => [x, enREAL(200.5)]);
const RANGE_H = RANGE_X.map(x => [x, enREAL(283.5)]);
// La serigrafía se aparta de su mando hasta 2,6 px (medido: el low del canal 6)
const TOL = 3;

describe('Panel 7 - fondo vectorial', () => {

  it('la web lo inyecta en línea y ya no usa la foto', () => {
    const app = leer('src/assets/js/app.js');
    assert.match(app, /injectInlinePanelSvgBackground\('panel-output', '\.\/assets\/panels\/panel7_bg\.svg'\)/);
    assert.doesNotMatch(app, /setPanelImageBackground\('panel-output'/);
  });

  it('el service worker lo precachea', () => {
    assert.match(leer('src/sw.js'), /'\.\/assets\/panels\/panel7_bg\.svg'/);
  });

  it('el CSS lo coloca debajo de los mandos, ocupando el panel', () => {
    const css = leer('src/assets/css/main.css');
    assert.match(css, /#panel-output > \.panel-inline-bg \{[^}]*position: absolute;[^}]*inset: 0;[^}]*z-index: 0;/);
  });

  it('está en px del panel (760 × 814) y con las letras donde dicen sus métricas', () => {
    assert.equal(altoPanel('panel-output'), P7.alto);
    assert.match(svg, /^<svg width="760" height="814" viewBox="0 0 760 814" text-rendering="geometricPrecision"/);
  });

  it('cada capa, del panel cuadrado al real con la transformación de P7', () => {
    const fuente = leer('design/panels/Panel7/panel7_source.svg');
    const capas = [...fuente.matchAll(/<g inkscape:groupmode="layer"[^>]*>/g)].map(m => m[0]);
    assert.equal(capas.length, 5);
    for (const c of capas) assert.match(c, new RegExp(`transform="matrix\\(1 0 0 ${P7.k} 0 ${P7.y0}\\)"`));
    // en el publicado, las cinco capas siguen con su transformación
    assert.equal(svg.split('<g transform="matrix(1 0 0 0.952 0 60)">').length - 1, 5);
    // el generador usa los mismos K e Y0
    const gen = leer('design/panels/Panel7/generar_panel7.py');
    assert.match(gen, new RegExp(`^K, Y0 = ${P7.k}, ${P7.y0}\\.0$`, 'm'));
  });

  it('los tornillos salen redondos: elipses con ry = r / K, que la transformación deja en círculo', () => {
    const elipses = [...svg.matchAll(/<ellipse [^>]*rx="([\d.]+)" ry="([\d.]+)"/g)];
    assert.ok(elipses.length >= 8, `${elipses.length} tornillos`);
    for (const [, rx, ry] of elipses) assert.ok(Math.abs(Number(ry) * P7.k - Number(rx)) < 0.01, `rx ${rx}, ry ${ry}`);
    assert.doesNotMatch(svg, /<circle /, 'ningún círculo quedaría redondo');
  });

  it('clases e ids con prefijo propio (van en línea en la página)', () => {
    const clases = [...svg.matchAll(/class="([^"]+)"/g)].flatMap(m => m[1].split(/\s+/));
    assert.ok(clases.length > 0);
    for (const c of clases) assert.match(c, /^p7c\d+$/);
    const ids = [...svg.matchAll(/\sid="([^"]+)"/g)].map(m => m[1]);
    for (const id of ids) assert.match(id, /^p7-/);
  });

  it('sin imágenes incrustadas y solo con la fuente que carga la web', () => {
    assert.doesNotMatch(svg, /<image/);
    const familias = new Set([...svg.matchAll(/font-family:([^;}]+)/g)].map(m => m[1].trim()));
    assert.deepEqual([...familias], ["'Microgramma Extended'"]);
  });

  it('▼, flechas, rótulo y minúsculas en cada Filter y cada Pan', () => {
    emparejar('p7-tri', [...FILTER, ...PAN], TOL);
    emparejar('p7-flecha-izq', [...FILTER, ...PAN], TOL);
    emparejar('p7-flecha-der', [...FILTER, ...PAN], TOL);
    emparejar('p7-filter', FILTER, TOL);
    emparejar('p7-low', FILTER, TOL);
    emparejar('p7-high', FILTER, TOL);
    emparejar('p7-pan', PAN, TOL);
    emparejar('p7-left', PAN, TOL);
    emparejar('p7-right', PAN, TOL);
  });

  it('OFF, LEVEL y la escala en cada canal; ranura, piloto y tornillo, al paso', () => {
    for (const id of ['p7-off', 'p7-level', 'p7-escala-izq', 'p7-escala-der']) emparejar(id, FADER, TOL);
    emparejar('p7-agujeros', FADER, 1e-9);
  });

  it('RANGE, ▼ y flecha doble en cada mando Range de los joysticks', () => {
    emparejar('p7-range-tri', [...RANGE_V, ...RANGE_H], TOL);
    emparejar('p7-range', [...RANGE_V, ...RANGE_H], TOL);
    emparejar('p7-doble-v', RANGE_V, TOL);
    emparejar('p7-doble-h', RANGE_H, TOL);
  });

  it('las flechas de los canales son grabadas: tallo curvo y punta larga y cóncava', () => {
    const num = '(-?[\\d.]+)';
    for (const id of ['p7-flecha-izq', 'p7-flecha-der']) {
      const g = svg.match(new RegExp(`<g id="${id}">(.*?)</g>`))[1];
      const t = g.match(new RegExp(`<path d="M${num}[ ,]${num} ?Q${num}[ ,]${num} ?${num}[ ,]${num}"`));
      assert.ok(t, `${id}: sin tallo curvo`);
      const [x0, y0, cx, cy, x1, y1] = t.slice(1, 7).map(Number);
      const sep = Math.abs((x1 - x0) * (y0 - cy) - (x0 - cx) * (y1 - y0)) / Math.hypot(x1 - x0, y1 - y0);
      assert.ok(sep > 0.5, `${id}: el control a ${sep.toFixed(2)} px de la cuerda; es casi recto`);
      const p = g.match(/<path d="M(-?[\d.]+) (-?[\d.]+) L(-?[\d.]+) (-?[\d.]+) L(-?[\d.]+) (-?[\d.]+) L(-?[\d.]+) (-?[\d.]+) Z"/);
      assert.ok(p, `${id}: sin punta`);
      const [vx, vy, b1x, b1y, qx, qy, b2x, b2y] = p.slice(1).map(Number);
      const largo = Math.hypot((b1x + b2x) / 2 - vx, (b1y + b2y) / 2 - vy);
      const hondo = largo - Math.hypot(qx - vx, qy - vy);
      assert.ok(largo > 7 && largo < 9, `${id}: punta de ${largo.toFixed(2)} px (en la foto, ~7,9)`);
      assert.ok(hondo > 1.5, `${id}: muesca de ${hondo.toFixed(2)} px`);
    }
  });

  it('las flechas de los RANGE son dobles, con las dos puntas cóncavas', () => {
    for (const id of ['p7-doble-v', 'p7-doble-h']) {
      const g = svg.match(new RegExp(`<g id="${id}">(.*?)</g>`))[1];
      const puntas = [...g.matchAll(/<path d="M(-?[\d.]+) ?(-?[\d.]+) L(-?[\d.]+) ?(-?[\d.]+) L(-?[\d.]+) ?(-?[\d.]+) L(-?[\d.]+) ?(-?[\d.]+) Z"/g)];
      assert.equal(puntas.length, 2, `${id}: ${puntas.length} puntas`);
      for (const p of puntas) {
        const [vx, vy, b1x, b1y, qx, qy, b2x, b2y] = p.slice(1).map(Number);
        const largo = Math.hypot((b1x + b2x) / 2 - vx, (b1y + b2y) / 2 - vy);
        const hondo = largo - Math.hypot(qx - vx, qy - vy);
        assert.ok(largo > 7 && largo < 9, `${id}: punta de ${largo.toFixed(2)} px`);
        assert.ok(hondo > 1.5, `${id}: muesca de ${hondo.toFixed(2)} px`);
      }
    }
  });

  it('un título por canal, OUTPUT CH.1 … OUTPUT CH.8', () => {
    for (let n = 1; n <= 8; n++) assert.ok(svg.includes(`>OUTPUT CH.${n}<`), `falta OUTPUT CH.${n}`);
  });

});
