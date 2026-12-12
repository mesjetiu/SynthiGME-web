/**
 * Fondos de los paneles 5 y 6 (las matrices) como imagen, no en línea.
 *
 * Fija lo que se dio por bueno en el plan «Firefox fluido» (ESTRATEGIA-PLATAFORMAS.md):
 * - el fondo va en una <img> dentro de .panel-inline-bg, no como SVG en línea.
 *   Cada SVG trae más de 2.000 elementos, y Firefox recorre todos los nodos de
 *   la página en cada fotograma; como imagen, el fondo es un solo elemento;
 * - como una imagen no ve las fuentes de la página, el SVG no lleva <text>:
 *   el título (AUDIO SIGNALS / CONTROL VOLTAGES) va a trazos desde el
 *   generador (design/panels/Matrices/generar_matrices.py);
 * - el contenedor conserva la clase panel-inline-bg: la usan el CSS y las PiP;
 *
 * Lo que toca al SVG (sin <text>, título a trazos, service worker) está en
 * matricesBackground.test.js.
 */

import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { JSDOM } from 'jsdom';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const leer = (rel) => readFileSync(path.join(ROOT, rel), 'utf8');

describe('Fondos de las matrices (paneles 5 y 6) como imagen', () => {
  for (const n of [5, 6]) {
    it(`el CSS estira la imagen del panel ${n} a todo el panel`, () => {
      const css = leer('src/assets/css/main.css');
      assert.match(css, new RegExp(`#panel-${n} > \\.panel-inline-bg img[^{]*\\{[^}]*width: 100%;[^}]*height: 100%;[^}]*display: block;`));
    });
  }

  describe('injectPanelSvgImageBackground', () => {
    let inject;
    beforeEach(async () => {
      const dom = new JSDOM('<!doctype html><div id="panel-5"><div class="matrix"></div></div>');
      globalThis.window = dom.window;
      globalThis.document = dom.window.document;
      ({ injectPanelSvgImageBackground: inject } = await import('../../src/assets/js/utils/canvasBackground.js'));
    });

    it('pone una sola <img> al principio del panel, dentro de .panel-inline-bg', () => {
      inject('panel-5', './assets/panels/panel5_bg.svg');
      inject('panel-5', './assets/panels/panel5_bg.svg');
      const panel = document.getElementById('panel-5');
      const hosts = panel.querySelectorAll(':scope > .panel-inline-bg');
      assert.equal(hosts.length, 1);
      assert.equal(panel.firstElementChild, hosts[0]);
      const img = hosts[0].querySelector('img');
      assert.ok(img);
      assert.equal(img.getAttribute('src'), './assets/panels/panel5_bg.svg');
      assert.equal(img.getAttribute('alt'), '');
      assert.equal(img.getAttribute('aria-hidden'), 'true');
      assert.equal(img.draggable, false);
      assert.equal(hosts[0].querySelector('svg'), null);
      assert.ok(panel.classList.contains('has-inline-bg'));
    });

    it('no hace nada si el panel no existe', () => {
      assert.doesNotThrow(() => inject('panel-99', './x.svg'));
    });
  });
});
