/**
 * Instantánea de un panel (utils/instantaneaPanel.js): las piezas puras que
 * arman el SVG con el panel dentro. Que la instantánea sea idéntica al panel
 * vivo se comprobó en Chromium y Firefox (design/mueble/prueba_instantanea.mjs).
 */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { urlsDeCss, escaparXml, svgConPanel } from '../../src/assets/js/utils/instantaneaPanel.js';

describe('urlsDeCss', () => {
  it('saca las url() que apuntan fuera, sin repetir y con o sin comillas', () => {
    const css = `
      @font-face { src: url('../fonts/a.woff2'); }
      .x { background: url("../panels/b.svg"); }
      .y { background: url(../panels/c.svg); }
      .z { background: url('../fonts/a.woff2'); }`;
    assert.deepEqual(urlsDeCss(css), ['../fonts/a.woff2', '../panels/b.svg', '../panels/c.svg']);
  });

  it('deja las data: como están', () => {
    const css = `.a { background: url("data:image/svg+xml,%3Csvg%3E%3C/svg%3E"); } .b { background: url(d.png); }`;
    assert.deepEqual(urlsDeCss(css), ['d.png']);
  });
});

describe('svgConPanel', () => {
  it('es XML válido aunque la hoja de estilos tenga < y & (selectores, contenidos)', () => {
    const css = '.a > .b::after { content: "<&>"; } @media (width < 600px) { .c { color: red; } }';
    const xhtml = '<div xmlns="http://www.w3.org/1999/xhtml" class="panel" id="panel-5"><span>hola</span></div>';
    const svg = svgConPanel(xhtml, css, 760, 760);
    const { window } = new JSDOM('');
    const doc = new window.DOMParser().parseFromString(svg, 'image/svg+xml');
    assert.equal(doc.getElementsByTagName('parsererror').length, 0, 'el SVG no se puede leer como XML');
    const style = doc.getElementsByTagName('style')[0];
    assert.equal(style.textContent, css, 'la hoja de estilos llega intacta');
    assert.equal(doc.documentElement.getAttribute('width'), '760');
    assert.ok(doc.getElementById('panel-5'), 'el panel va dentro');
  });

  it('escaparXml escapa lo que rompe un elemento XML', () => {
    assert.equal(escaparXml('a < b && c > d'), 'a &lt; b &amp;&amp; c &gt; d');
  });
});

describe('copiarEstadoDeControles', () => {
  it('la instantánea lleva el valor actual de los sliders, no el de partida (el mueble enseña los valores reales)', async () => {
    const { copiarEstadoDeControles } = await import('../../src/assets/js/utils/instantaneaPanel.js');
    const { document } = new JSDOM(`<div id="p">
      <input type="range" min="0" max="10" value="5">
      <input type="range" min="0" max="10" value="5">
      <input type="checkbox">
      <select><option>a</option><option>b</option></select>
    </div>`).window;
    const p = document.getElementById('p');
    const [r1, r2, cb] = p.querySelectorAll('input');
    r1.value = '0';
    r2.value = '9.5';
    cb.checked = true;
    p.querySelector('select').selectedIndex = 1;
    const clon = p.cloneNode(true);
    copiarEstadoDeControles(p, clon);
    const html = clon.outerHTML;
    // Lo que se serializa es el atributo: es lo que verá la imagen SVG
    assert.match(html, /value="0"/);
    assert.match(html, /value="9.5"/);
    assert.doesNotMatch(html, /value="5"/);
    assert.match(html, /<input type="checkbox" checked="">/);
    assert.match(html, /<option selected="">b<\/option>/);
  });
});
