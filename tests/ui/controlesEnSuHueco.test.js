/**
 * Lo que el fondo dibuja alrededor de los controles que no son mandos, en su
 * sitio: la esfera del voltímetro en la ventana de la aguja, los marcos y la
 * regleta de botones del Gould, las franjas del secuenciador y la ranura de
 * los deslizadores. Lo mismo, medido en la página, con todos los controles:
 * design/panels/medir/controles.mjs. (Los ▼ de los mandos, en
 * flechasEnElEje.test.js.)
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import panel2 from '../../src/assets/js/panelBlueprints/panel2.blueprint.js';
import panel4 from '../../src/assets/js/panelBlueprints/panel4.blueprint.js';

const TOLERANCIA = 0.06;   // px del panel (760×760)
const fondo = (n) => readFileSync(new URL(`../../src/assets/panels/panel${n}_bg.svg`, import.meta.url), 'utf8');

/** Los <rect> de un fondo, con su centro. */
function rectangulos(n) {
  return [...fondo(n).matchAll(/<rect ([^>]*)>/g)].map(([, a]) => {
    const v = (k) => Number(a.match(new RegExp(`(?:^| )${k}="([^"]*)"`))?.[1] ?? 0);
    const [x, y, w, h] = ['x', 'y', 'width', 'height'].map(v);
    return { x, y, w, h, cx: x + w / 2, cy: y + h / 2 };
  });
}
const cerca = (a, b, que) => assert.ok(Math.abs(a - b) <= TOLERANCIA, `${que}: ${a.toFixed(2)}, y debería ser ${b.toFixed(2)}`);

describe('lo dibujado alrededor de cada control, en su sitio', () => {
  it('panel 4: la esfera de cada voltímetro es la ventana de su aguja', () => {
    const { boxes } = panel4.layout.voltmeters;
    const { left, top, width, height } = panel4.layout.voltmeter.window;
    const x = boxes[0].x + 3 + left, y = boxes[0].y + 3 + top;   // 3 px: borde y relleno del módulo
    const esfera = rectangulos(4).find(r => Math.abs(r.x - x) < 1 && Math.abs(r.y - y) < 1 && r.w > 70);
    assert.ok(esfera, 'hay esfera');
    cerca(esfera.x, x, 'izquierda'); cerca(esfera.y, y, 'arriba');
    cerca(esfera.w, width, 'ancho'); cerca(esfera.h, height, 'alto');
    const clones = [...fondo(4).matchAll(/<use href="#p4-escala" transform="translate\((-?[\d.]+)/g)].map(m => Number(m[1]));
    assert.equal(clones.length, 7);
    clones.forEach((dx, i) => cerca(dx, boxes[i + 1].x - boxes[0].x, `voltímetro ${i + 2}`));
  });

  it('panel 2: la regleta de botones y los marcos de los deslizantes del Gould', () => {
    const { box, buttons, sliders } = panel2.layout.oscilloscope;
    const rs = rectangulos(2);
    const regleta = rs.find(r => Math.abs(r.w - 117.4) < 0.2 && r.h < 13);
    cerca(regleta.cx, box.x + (buttons.brightLine.x + buttons.magnifier.x) / 2, 'regleta de los botones');
    const marcos = rs.filter(r => Math.abs(r.w - 28) < 0.05 && Math.abs(r.h - 12.4) < 0.05);
    assert.equal(marcos.length, 2);
    [sliders.couplingCh1, sliders.couplingCh2].forEach((s, i) => cerca(marcos[i].cx, box.x + s.x + s.w / 2, `deslizante ${i + 1}`));
  });

  it('panel 7: las franjas del secuenciador, iguales y en el eje del panel; la ranura, en el del deslizador', () => {
    const franjas = rectangulos(7).filter(r => Math.abs(r.w - 250.4) < 0.3);
    assert.equal(franjas.length, 4);
    for (const r of franjas) { cerca(r.cx, 380, `franja de y ${r.y}`); cerca(r.w, 250.4, 'ancho'); }
    const ranura = fondo(7).match(/<g id="p7-agujeros">.*?<rect x="(-?[\d.]+)"[^>]*? width="([\d.]+)"/s);
    cerca(Number(ranura[1]) + Number(ranura[2]) / 2, 0, 'ranura');
  });
});
