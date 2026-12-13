/**
 * Fondo vectorial del panel 4 (placa EMS, voltímetros, Sequencer Event Time,
 * Keyboard / Sequencer Output Range, Envelope Followers, Slew Limiters).
 *
 * Fija lo que se dio por bueno al pasar el panel 4 de la foto al dibujo:
 * - la web inyecta panel4_bg.svg en línea y ya no pinta la foto de fondo;
 * - el service worker lo precachea y ya no precachea la foto;
 * - el SVG está en px del panel (760×760), con clases e ids propios (p4…),
 *   porque al ir en línea su <style> y sus ids son globales en la página;
 * - lleva text-rendering="geometricPrecision": sin él Chrome separa las
 *   letras pequeñas más de lo que dicen las métricas de la fuente y los
 *   rótulos se salen de la tinta medida en la foto;
 * - la escala del voltímetro es una dibujada y siete clones en la caja de
 *   cada voltímetro del blueprint, donde gira su aguja;
 * - los adornos de los mandos (▼, flechas, −/+, agujeros de los verniers)
 *   van con <use> en el centro de cada mando del blueprint, más el pequeño
 *   desplazamiento de la serigrafía medido en la foto: si se mueve un mando
 *   sin el dibujo, falla;
 * - todos los mandos tienen widget en la web: el dibujo no pinta ninguno;
 * - se dibuja en lo medido y cada capa lleva la transformación a la placa
 *   real, x' = X0 + KX·x, y' = Y0 + KY·y, la misma que P4
 *   (utils/panelPlaca.js) para los mandos («Paneles 3 y 4, línea a línea»
 *   en module_research/mueble/pupitre-foto.md).
 */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import panel4Blueprint from '../../src/assets/js/panelBlueprints/panel4.blueprint.js';
import { P4 } from '../../src/assets/js/utils/panelPlaca.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const leer = (rel) => readFileSync(path.join(ROOT, rel), 'utf8');

const svg = leer('src/assets/panels/panel4_bg.svg');
const { layout, modules } = panel4Blueprint;

/** Centro (px del panel) del mando i del módulo. */
function centro(modulo, i = 0) {
  const { box, knobs } = layout[modulo];
  return [box.x + knobs[i].x, box.y + knobs[i].y];
}

/** Los desplazamientos de los <use> de un dibujo, tal cual (en lo dibujado). */
function traslados(id) {
  return [...svg.matchAll(new RegExp(`<use href="#${id}" transform="translate\\(([-\\d.]+),([-\\d.]+)\\)"`, 'g'))]
    .map(m => [Number(m[1]), Number(m[2])]);
}

/** Posiciones de los <use> de un dibujo, en la placa real (la transformación de las capas). */
const usos = (id) => traslados(id).map(([x, y]) => [P4.x0 + P4.kx * x, P4.y0 + P4.ky * y]);

/** Cada mando tiene su adorno a menos de tol px, y no sobra ninguno. */
function emparejar(id, centros, tol) {
  const u = usos(id);
  assert.equal(u.length, centros.length, `${id}: ${u.length} usos para ${centros.length} mandos`);
  for (const [cx, cy] of centros) {
    const d = Math.min(...u.map(([x, y]) => Math.hypot(x - cx, y - cy)));
    assert.ok(d <= tol, `${id}: el mando de (${cx}, ${cy}) tiene su adorno a ${d.toFixed(2)} px`);
  }
}

const BIPOLARES = [
  centro('upperKeyboard', 1), centro('lowerKeyboard', 1),     // Key Velocity
  centro('upperKeyboard', 2), centro('lowerKeyboard', 2),     // Env. Control
  centro('seqOutputRangeL1', 2), centro('seqOutputRangeL2', 2), centro('seqOutputRangeL3', 2),
  centro('invertorBuffer', 0), centro('invertorBuffer', 1), centro('key4'),
  centro('envelopeFollower1'), centro('envelopeFollower2')
];
const UNIPOLARES = [centro('seqOutputRangeL1', 1), centro('seqOutputRangeL2', 1), centro('seqOutputRangeL3', 1)];
const SLEWS = [centro('slewLimiter1'), centro('slewLimiter2'), centro('slewLimiter3')];
const VERNIERS = [centro('pitchVoltageConverter'), centro('upperKeyboard'), centro('lowerKeyboard'),
  centro('seqOutputRangeL1'), centro('seqOutputRangeL2'), centro('seqOutputRangeL3')];

describe('Panel 4 - fondo vectorial', () => {

  it('la web lo inyecta en línea y ya no usa la foto', () => {
    const app = leer('src/assets/js/app.js');
    assert.match(app, /^\s*injectInlinePanelSvgBackground\('panel-4', '\.\/assets\/panels\/panel4_bg\.svg'\)/m);
    assert.doesNotMatch(app, /setPanelImageBackground\('panel-4'/);
    assert.ok(!existsSync(path.join(ROOT, 'src/assets/panels/panel_4.jpg')),
      'la foto se queda en design/, no en la web');
  });

  it('el service worker lo precachea y no la foto', () => {
    const sw = leer('src/sw.js');
    assert.match(sw, /'\.\/assets\/panels\/panel4_bg\.svg'/);
    assert.doesNotMatch(sw, /panel_4\.jpg/);
  });

  it('el CSS lo coloca debajo de los mandos, ocupando el panel', () => {
    const css = leer('src/assets/css/main.css');
    assert.match(css, /#panel-4 > \.panel-inline-bg \{[^}]*position: absolute;[^}]*inset: 0;[^}]*z-index: 0;/);
  });

  it('está en px del panel (760×760) y con las letras donde dicen sus métricas', () => {
    assert.match(svg, /^<svg width="760" height="760" viewBox="0 0 760 760" text-rendering="geometricPrecision"/);
  });

  it('cada capa, del panel dibujado a la placa real con la transformación de P4', () => {
    const fuente = leer('design/panels/Panel4/panel4_source.svg');
    const matriz = `matrix(${P4.kx} 0 0 ${P4.ky} ${P4.x0} ${P4.y0})`;
    const capas = [...fuente.matchAll(/<g inkscape:groupmode="layer"[^>]*>/g)].map(m => m[0]);
    assert.equal(capas.length, 5);
    for (const c of capas) assert.ok(c.includes(`transform="${matriz}"`), c);
    assert.equal(svg.split(`<g transform="${matriz}">`).length - 1, 5);
    // el generador usa los mismos; los tornillos, redondos una vez transformados
    const gen = leer('design/panels/Panel4/generar_panel4.py');
    assert.match(gen, new RegExp(`^KX, X0, KY, Y0 = ${P4.kx}, ${P4.x0}, ${P4.ky}, ${P4.y0}$`, 'm'));
    const tornillos = [...fuente.matchAll(/<ellipse [^>]*rx="([\d.]+)" ry="([\d.]+)"[^>]*p4-tornillo/g)];
    assert.equal(tornillos.length, 10);
    for (const [, rx, ry] of tornillos) assert.ok(Math.abs(P4.kx * rx - P4.ky * ry) < 1e-3, `tornillo ${rx} × ${ry}`);
  });

  it('la placa EMS y el recuadro SYNTHI 100, donde están en la foto 04', () => {
    const fuente = leer('design/panels/Panel4/panel4_source.svg');
    // canto derecho de la placa: a 740,5 de la placa real (14 px del centro de
    // sus tornillos, como el izquierdo)
    const placa = fuente.match(/<rect x="24" y="6.5" width="([\d.]+)"/);
    assert.ok(placa, 'falta la placa EMS');
    const derecho = P4.x0 + P4.kx * (24 + Number(placa[1]));
    assert.ok(Math.abs(derecho - 740.5) < 0.5, `canto derecho a ${derecho}`);
    // raya de arriba del recuadro SYNTHI 100: 4,5 px más abajo que en la
    // foto recortada (21); la de abajo, donde estaba (72,1)
    const rec = fuente.match(/<rect x="299.8" y="([\d.]+)" width="383.8" height="([\d.]+)"/);
    assert.ok(rec, 'falta el recuadro SYNTHI 100');
    assert.equal(Number(rec[1]), 25.5);
    assert.ok(Math.abs(Number(rec[1]) + Number(rec[2]) - 72.1) < 1e-9);
  });

  it('clases e ids con prefijo propio (van en línea en la página)', () => {
    const clases = [...svg.matchAll(/class="([^"]+)"/g)].flatMap(m => m[1].split(/\s+/));
    assert.ok(clases.length > 0);
    for (const c of clases) assert.match(c, /^p4c\d+$/);
    const ids = [...svg.matchAll(/\sid="([^"]+)"/g)].map(m => m[1]);
    assert.ok(ids.length > 0);
    for (const id of ids) assert.match(id, /^p4-/);
  });

  it('sin imágenes incrustadas y solo con la fuente que carga la web', () => {
    assert.doesNotMatch(svg, /<image/);
    const familias = new Set([...svg.matchAll(/font-family:([^;}]+)/g)].map(m => m[1].trim()));
    assert.deepEqual([...familias], ["'Microgramma Extended'"]);
  });

  it('la escala del voltímetro: una dibujada y siete clones en las cajas del blueprint', () => {
    const cajas = layout.voltmeters.boxes;
    const clones = traslados('p4-escala');
    assert.equal(clones.length, 7);
    clones.sort((a, b) => a[0] - b[0]).forEach(([dx, dy], i) => {
      // el clon se desplaza en lo dibujado; en la placa real, KX veces eso
      // (las cajas, a 1/64 px)
      const paso = cajas[i + 1].x - cajas[0].x;
      assert.ok(Math.abs(P4.kx * dx - paso) < 1 / 32, `voltímetro ${i + 2}: clon a ${P4.kx * dx} px; la caja está a ${paso}`);
      assert.equal(dy, 0);
      assert.equal(cajas[i + 1].y, cajas[0].y);
    });
  });

  it('los adornos de los bipolares van en sus mandos', () => {
    for (const parte of ['tri', 'izq', 'der', 'menos', 'mas']) {
      emparejar(`p4-bipolar-${parte}`, BIPOLARES, 7);
    }
    // El ▼ y las flechas, sin más holgura que la de la serigrafía
    emparejar('p4-bipolar-tri', BIPOLARES, 3.2);
    emparejar('p4-bipolar-izq', BIPOLARES, 3.2);
    emparejar('p4-bipolar-der', BIPOLARES, 3.2);
  });

  it('el ▼ de Voltage B/D/F, el de los slews y los agujeros de los verniers, en sus mandos', () => {
    emparejar('p4-unipolar-tri', UNIPOLARES, 1.5);
    emparejar('p4-slew', SLEWS, 1.5);
    emparejar('p4-vernier-arriba', VERNIERS, 1.5);
    emparejar('p4-vernier-abajo', VERNIERS, 1.5);
  });

  it('las flechas grabadas son curvas, con la punta larga y cóncava', () => {
    // Tallos: "M x0 y0 Q cx cy x1 y1". En la foto se arquean alrededor del
    // mando: el control queda lejos de la cuerda, no en ella (recta).
    const num = '(-?[\\d.]+)';
    const tallo = new RegExp(`<path d="M${num}[ ,]${num} ?Q${num}[ ,]${num} ?${num}[ ,]${num}"`, 'g');
    const tallos = [...svg.matchAll(tallo)].map(m => m.slice(1, 7).map(Number));
    // 2 bipolares + 2 del slew (en <defs>), 2 de Pitch y la del PVC
    assert.equal(tallos.length, 7, `${tallos.length} tallos curvos`);
    for (const [x0, y0, cx, cy, x1, y1] of tallos) {
      const cuerda = Math.hypot(x1 - x0, y1 - y0);
      const sep = Math.abs((x1 - x0) * (y0 - cy) - (x0 - cx) * (y1 - y0)) / cuerda;
      assert.ok(sep > 0.8, `tallo de (${x0}, ${y0}): el control a ${sep.toFixed(2)} px de la cuerda; es casi recto`);
    }
    // Puntas: vértice, barba, muesca, barba; la muesca bien metida (cóncava)
    for (const id of ['p4-bipolar-izq', 'p4-bipolar-der']) {
      const g = svg.match(new RegExp(`<g id="${id}">(.*?)</g>`))[1];
      const p = g.match(/<path d="M(-?[\d.]+) (-?[\d.]+) L(-?[\d.]+) (-?[\d.]+) L(-?[\d.]+) (-?[\d.]+) L(-?[\d.]+) (-?[\d.]+) Z"/);
      assert.ok(p, `${id}: sin punta`);
      const [vx, vy, b1x, b1y, qx, qy, b2x, b2y] = p.slice(1).map(Number);
      const largo = Math.hypot((b1x + b2x) / 2 - vx, (b1y + b2y) / 2 - vy);
      const hondo = largo - Math.hypot(qx - vx, qy - vy);
      assert.ok(largo > 7 && largo < 9.5, `${id}: punta de ${largo.toFixed(2)} px`);
      assert.ok(hondo > 1.5, `${id}: muesca de ${hondo.toFixed(2)} px`);
    }
  });

  it('todos los mandos tienen widget visible: el dibujo no pinta ninguno', () => {
    for (const [k, m] of Object.entries(modules)) {
      assert.equal(m.visible, true, `${k} tiene que verse: el fondo no lo dibuja`);
    }
  });
});
