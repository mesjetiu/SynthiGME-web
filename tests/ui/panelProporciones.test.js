/**
 * Proporciones de los paneles: cada uno mide 760 de ancho y el alto de su
 * placa real (utils/panelBox.js, que lo lee de design/mueble/proporciones.json).
 *
 * Fija cómo llega ese alto a la página: el panel lo lleva en --panel-height
 * (lo pone ui/panelManager.js), el CSS lo usa para el panel y para el hueco
 * que deja al desplegarse en PiP, y el hueco lo copia del panel.
 * Medidas y porqués: module_research/mueble/pupitre-foto.md, «Fase A» y «Fase B».
 */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { JSDOM } from 'jsdom';

import { ALTOS_PANEL } from '../../src/assets/js/utils/panelBox.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const leer = (rel) => readFileSync(path.join(ROOT, rel), 'utf8');

describe('Proporciones de los paneles: el alto llega a la página', () => {
  it('panelManager pone a cada panel su alto en --panel-height', async () => {
    const dom = new JSDOM('<!doctype html><div id="root"></div>');
    const prev = globalThis.document;
    globalThis.document = dom.window.document;
    try {
      const { PanelManager } = await import('../../src/assets/js/ui/panelManager.js');
      const pm = new PanelManager(dom.window.document.getElementById('root'));
      for (const [id, h] of Object.entries(ALTOS_PANEL)) {
        const p = pm.createPanel({ id });
        assert.equal(p.element.style.getPropertyValue('--panel-height'), `${h}px`, id);
      }
      // un panel que no es del Synthi (p. ej. de prueba) no lleva alto: el CSS cae en el ancho
      assert.equal(pm.createPanel({ id: 'panel-prueba' }).element.style.getPropertyValue('--panel-height'), '');
    } finally {
      globalThis.document = prev;
    }
  });

  it('el CSS mide el panel y su hueco de PiP con --panel-height', () => {
    const css = leer('src/assets/css/main.css');
    assert.match(css, /\n\.panel \{[^}]*width: var\(--panel-width\);[^}]*height: var\(--panel-height, var\(--panel-width\)\);/);
    assert.match(css, /\n\.pip-placeholder \{[^}]*width: var\(--panel-width\);[^}]*height: var\(--panel-height, var\(--panel-width\)\);/);
    assert.doesNotMatch(css, /height: var\(--panel-width\);/, 'ningún alto sale ya del ancho');
  });

  it('el hueco de la PiP copia el alto del panel', () => {
    const pip = leer('src/assets/js/ui/pipManager.js');
    assert.match(pip, /const panelHeight = panelEl\.style\.getPropertyValue\('--panel-height'\);\s*if \(panelHeight\) placeholder\.style\.setProperty\('--panel-height', panelHeight\);/);
  });
});
