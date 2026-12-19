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

describe('compartirImagenes', () => {
  it('cada imagen va una sola vez, y cada <img> dice cuál es la suya (el panel 3 repetía 6 dibujos en 129 mandos: 9 MB)', async () => {
    const { compartirImagenes } = await import('../../src/assets/js/utils/instantaneaPanel.js');
    const a = `data:image/png;base64,${'A'.repeat(4000)}`;
    const b = `data:image/png;base64,${'B'.repeat(4000)}`;
    const corta = 'data:image/svg+xml,%3Csvg/%3E';
    const conComillas = `data:image/svg+xml,<svg a="1">${'x'.repeat(4000)}</svg>`;
    const { document } = new JSDOM('<div id="p"></div>').window;
    const p = document.getElementById('p');
    for (const src of [a, b, a, a, corta, conComillas, 'fuera.png']) {
      const img = document.createElement('img');
      img.setAttribute('src', src);
      p.appendChild(img);
    }
    const reglas = compartirImagenes(p);
    const todo = reglas + p.outerHTML;
    assert.equal(todo.split(a).length - 1, 1, 'la repetida, una vez');
    assert.equal(todo.split(b).length - 1, 1);
    const imgs = [...p.querySelectorAll('img')];
    const deQuien = (i) => reglas.match(new RegExp(`img\\[data-foto="${i.getAttribute('data-foto')}"\\]\\{content:url\\("([^"]+)"`))?.[1];
    assert.deepEqual(imgs.slice(0, 4).map(deQuien), [a, b, a, a], 'cada una, la suya');
    assert.deepEqual(imgs.slice(4).map(i => i.getAttribute('src')), [corta, conComillas, 'fuera.png'], 'las demás, como estaban');
    // Dentro del SVG la hoja tiene que seguir leyéndose
    assert.ok(svgConPanel('<b/>', reglas, 1, 1).includes('content:url('));
  });
});

describe('la foto por franjas', () => {
  /** Lo justo del navegador para que crearFotografo llegue a dibujar. */
  async function fotografiarCon(opciones, alDibujar) {
    const { crearFotografo } = await import('../../src/assets/js/utils/instantaneaPanel.js');
    const { window } = new JSDOM('<div id="panel-1" class="panel"><i></i></div>', { url: 'http://localhost/' });
    const p = window.document.getElementById('panel-1');
    Object.defineProperty(p, 'offsetWidth', { value: 300 });
    Object.defineProperty(p, 'offsetHeight', { value: 500 });
    const franjas = [];
    const aparte = franjas.aparte = [];
    let puesto = 0;
    window.HTMLCanvasElement.prototype.getContext = () => {
      return {
        clearRect() {},
        drawImage(que, ...n) {
          if (n.length === 4 && n[2] === 1) { aparte.push(franjas.length); return; }        // maquetarla
          if (n.length === 4 && n[1] === 0) franjas.push({ en: n });                        // entera
          else if (n.length === 4) { puesto = n[1]; assert.deepEqual([n[0], ...n.slice(2)], [0, 600, 1000]); }
          // De la tira, sin el margen, a su sitio: donde estaba en la imagen
          else franjas.push({ y: n[5], alto: n[7], cuadra: n[1] - puesto === n[5] && n[1] > 0 && que.height >= n[1] + n[3] + n[1] });
          if (n.length !== 4) alDibujar?.(franjas.length);
        }
      };
    };
    const antes = { fetch: globalThis.fetch, Image: globalThis.Image, XMLSerializer: globalThis.XMLSerializer, FileReader: globalThis.FileReader };
    globalThis.fetch = async () => ({ ok: true, text: async () => '.a{}', blob: async () => new Blob(['']) });
    globalThis.Image = class { set src(_) { setTimeout(() => this.onload(), 0); } };
    globalThis.XMLSerializer = window.XMLSerializer;
    globalThis.FileReader = class { readAsDataURL() { this.result = 'data:,'; setTimeout(() => this.onload(), 0); } };
    try {
      await crearFotografo({ doc: window.document }).fotografiar(p, 2, { paraTextura: true, ...opciones });
    } finally {
      Object.assign(globalThis, antes);
    }
    return franjas;
  }

  it('con `esperar`, se dibuja en franjas que la cubren entera y sin pisarse, y entre ellas pasan los dedos', async () => {
    let otros = 0;
    let contando = true;
    (function otro() { otros++; if (contando) setImmediate(otro); })();
    const alEmpezar = [];
    let enMedio = 0;
    let dedo = null;
    const franjas = await fotografiarCon({ esperar: () => dedo }, (n) => {
      // Un dedo a mitad de la foto: no se dibuja nada más hasta que se levanta
      if (n === 3) { dedo = new Promise(r => setTimeout(() => { enMedio = franjasHastaAhora; dedo = null; r(); }, 60)); }
      franjasHastaAhora = n;
      alEmpezar.push(otros);
    });
    contando = false;
    assert.ok(franjas.length >= 6, `${franjas.length} franjas`);
    let y = 0;
    for (const f of franjas) {
      assert.equal(f.y, y, 'seguidas, sin pisarse');
      assert.ok(f.cuadra, 'cada una en su sitio y con margen a los dos lados');
      y += f.alto;
    }
    assert.ok(y >= 1000, 'llega hasta abajo');
    assert.equal(enMedio, 3, 'con el dedo puesto, parada');
    assert.ok(alEmpezar.every((v, i) => !i || v > alEmpezar[i - 1]), 'entre franja y franja pasa lo que esté esperando');
  });

  it('sin `esperar`, de una vez, como siempre', async () => {
    assert.equal((await fotografiarCon({})).length, 1);
  });
  let franjasHastaAhora = 0;

  it('maquetarla va aparte de la primera franja, y un toque que aún no ha llegado a la página también la para', async () => {
    const antes = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
    let miradas = 0;
    const alDibujar = [];
    // El navegador tiene un toque por entregar las cinco primeras veces que se le pregunta
    Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { scheduling: { isInputPending: () => ++miradas <= 5 } } });
    try {
      const franjas = await fotografiarCon({ esperar: () => {} }, () => alDibujar.push(miradas));
      assert.deepEqual(franjas.aparte, [0], 'una vez, antes de la primera');
    } finally {
      if (antes) Object.defineProperty(globalThis, 'navigator', antes); else delete globalThis.navigator;
    }
    assert.equal(alDibujar[0], 6, 'la primera franja espera a que se entregue');
  });
});
