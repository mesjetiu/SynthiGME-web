/** Lo que cierra «atrás» en Android, y en qué orden (ui/dialogos.js). */
import { describe, it, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';
import { abrirDialogo, apuntarAbierto, cerrarDialogo, cerrarLoAbierto } from '../../src/assets/js/ui/dialogos.js';

const antes = globalThis.document;
beforeEach(() => { globalThis.document = new JSDOM('<body></body>').window.document; });
afterEach(() => { globalThis.document = antes; });

/** Una ventana cualquiera, que apunta cuándo la cierran. */
const cerradas = [];
const ventana = (nombre) => {
  const v = { abierta: false, abrir() { v.abierta = true; apuntarAbierto(v, () => v.abierta, () => { v.abierta = false; cerradas.push(nombre); }); } };
  return v;
};

describe('«atrás» cierra lo abierto', () => {
  beforeEach(() => { cerradas.length = 0; });

  it('lo último que se abrió, de una en una, y sin nada abierto lo dice', () => {
    const [a, b] = [ventana('a'), ventana('b')];
    a.abrir(); b.abrir(); a.abrir();
    assert.equal(cerrarLoAbierto(), true);
    assert.equal(cerrarLoAbierto(), true);
    assert.deepEqual(cerradas, ['a', 'b']);
    assert.equal(cerrarLoAbierto(), false, 'aquí es donde se minimiza');
  });

  it('lo cerrado por otro lado no gasta un «atrás»', () => {
    const [a, b] = [ventana('a'), ventana('b')];
    a.abrir(); b.abrir(); b.abierta = false;
    assert.equal(cerrarLoAbierto(), true);
    assert.deepEqual(cerradas, ['a']);
  });

  it('un diálogo, antes que lo que tiene debajo, aunque se abriera después', () => {
    const el = document.body.appendChild(document.createElement('div'));
    const a = ventana('a');
    abrirDialogo('prueba', el, () => { cerrarDialogo(el); cerradas.push('dialogo'); });
    a.abrir();
    cerrarLoAbierto(); cerrarLoAbierto();
    assert.deepEqual(cerradas, ['dialogo', 'a']);
  });

  it('se apunta todo lo que se abre encima del Synthi', () => {
    for (const f of ['ui/ventanaFlotante', 'ui/patchBrowser', 'ui/cajaDeConexiones', 'ui/pinColorMenu', 'ui/contextMenuManager', 'ui/panelNotes', 'tutoriales/index']) {
      assert.match(readFileSync(`src/assets/js/${f}.js`, 'utf8'), /^\s+apuntarAbierto\(/m, f);
    }
  });
});
