/**
 * Lo del pupitre que va vivo en HTML mientras la vista se mueve (ui/posturaViva.js): tiene que
 * llevar la postura del lienzo, no la de la hoja, y devolverla al parar. Con navegador:
 * design/mueble/probar_mirada.mjs.
 */

import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { JSDOM } from 'jsdom';
import { calcularMueble } from '../../src/assets/js/utils/muebleGeometry.js';
import { crearPosturaViva } from '../../src/assets/js/ui/posturaViva.js';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const g = (inclinacion, mira) => calcularMueble({ inclinacion, mira, margenMinimo: 300 });

describe('Postura de lo vivo, con la del lienzo', () => {
  let doc, inner, panel, pupitre, reposabrazos, pie, hoja, postura;
  beforeEach(() => {
    doc = new JSDOM(`<div id="inner" class="solo-lienzo"><img id="pie"><img id="pu"><img id="rb">
      <div id="panel-5"></div><div id="panel-6" class="en-lienzo"></div></div><div id="pip"><div id="panel-output"></div></div>`).window.document;
    inner = doc.getElementById('inner');
    panel = (id) => doc.getElementById(id);
    pupitre = doc.getElementById('pu');
    reposabrazos = doc.getElementById('rb');
    pie = doc.getElementById('pie');
    hoja = g(40, 1885);
    postura = crearPosturaViva({ inner, deLaHoja: () => hoja, piezas: () => ({ pupitre, reposabrazos, pie }), doc });
  });
  const suya = (id, m) => { const h = m.huecos[id]; return m.transformPupitre(h.x, h.y, h.ancho / m.panel); };

  it('mirado desde otro sitio, el panel vivo lo sigue; el del lienzo y el de una ventana, no se tocan', () => {
    const m = g(40, 1200);
    postura.seguir(m);
    // jsdom no entiende transform-origin con calc, pero sí con px
    assert.equal(panel('panel-5').style.transform, suya('panel-5', m).transform);
    assert.equal(panel('panel-5').style.transformOrigin, suya('panel-5', m).origin);
    assert.notEqual(suya('panel-5', m).origin, suya('panel-5', hoja).origin);
    for (const el of [panel('panel-6'), panel('panel-output'), pupitre, reposabrazos, pie]) assert.equal(el.style.transform, '', el.id);
  });

  it('a medio aplanar, con su inclinación; y si se esconde, vuelve a la caja de la hoja', () => {
    postura.seguir(g(17.5, 1200));
    assert.match(panel('panel-5').style.transform, /rotateX\(17\.5deg\)/);
    panel('panel-5').classList.add('en-lienzo');
    postura.seguir(g(12, 1200));
    assert.equal(panel('panel-5').style.transform, '');
  });

  it('mientras faltan sus texturas, también las piezas', () => {
    inner.classList.remove('solo-lienzo');
    const m = g(40, 2600);
    postura.seguir(m);
    const { x, y } = m.piezas.pupitre;
    assert.equal(pupitre.style.transformOrigin, m.transformPupitre(x, y).origin);
    assert.equal(reposabrazos.style.transform, m.transformReposabrazosPlano().transform);
    assert.equal(pie.style.transform, m.transformPie().transform);
    assert.equal(pie.style.transformOrigin, m.transformPie().origin);
  });

  it('lo que ya dice la hoja no se repite; y al ponerse ella al día, no queda nada puesto', () => {
    postura.seguir(g(40, 1885.2));
    assert.equal(panel('panel-5').style.transform, '');
    postura.seguir(g(40, 1200));
    postura.soltar();
    assert.equal(panel('panel-5').style.transform, '');
    assert.equal(panel('panel-5').style.transformOrigin, '');
    // Plano, da igual desde dónde se mire
    hoja = g(0, 1885);
    postura.seguir(g(0, 300));
    assert.equal(panel('panel-5').style.transform, '');
  });
});

describe('La vista del mueble, al parar', () => {
  it('pone la hoja al día si se mira desde otro sitio: de ella salen las cajas que reciben los toques', () => {
    const js = readFileSync(path.join(RAIZ, 'src/assets/js/ui/muebleView.js'), 'utf8');
    assert.match(js, /const enSuPostura = \(\) => !aplazado && \(!geometria \|\| mismaPostura\(geometria, geometriaVista\(\)\.g\)\);/);
    assert.match(js, /function alParar\(\) \{[\s\S]{0,260}!enSuPostura\(\)\) ponerHoja\(\);/);
    assert.match(js, /alPintar: \(g\) => posturaViva\.seguir\(g\)/);
    assert.match(js, /hojaEstilo\.textContent = cssDelMueble\([^;]+;\s*posturaViva\.soltar\(\);/);
  });
});
