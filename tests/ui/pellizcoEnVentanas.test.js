/**
 * Con una ventana o una tarjeta delante, dos dedos no agrandan la página: la agrandaba el navegador, y con ella el sonido se
 * cortaba. Con dedos de verdad lo prueba design/zoom-general/pellizco_ventanas.mjs; aquí, lo que lo sostiene.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';
import { vigilarPaginaAgrandada } from '../../src/assets/js/navigation/paginaAgrandada.js';

const leer = (f) => readFileSync(new URL(`../../src/${f}`, import.meta.url), 'utf8');

describe('el pellizco no agranda la página', () => {
  const css = leer('assets/css/main.css');

  it('en todo el documento, solo desplazar; agrandada ya, se deja todo', () => {
    assert.match(css, /\nhtml \{\n {2}touch-action: pan-x pan-y;\n\}/);
    assert.match(css, /\nhtml\.pagina-agrandada \{\n {2}touch-action: auto;\n\}/);
  });

  it('la aplicación lo vigila', () => assert.match(leer('assets/js/app.js'), /\n +vigilarPaginaAgrandada\(\);/));

  it('se suelta con la página agrandada, y se sujeta al volver', () => {
    const raiz = new JSDOM('').window.document.documentElement;
    const vista = Object.assign(new EventTarget(), { scale: 2 });
    const suelta = () => raiz.classList.contains('pagina-agrandada');
    const poner = (scale) => { vista.scale = scale; vista.dispatchEvent(new Event('resize')); };
    const dejar = vigilarPaginaAgrandada(vista, raiz);
    assert.equal(suelta(), true, 'recargada con la escala de antes');
    poner(1.0001);
    assert.equal(suelta(), false);
    poner(1.3);
    assert.equal(suelta(), true);
    poner(1);
    dejar();
    poner(3);
    assert.equal(suelta(), false);
  });

  it('sin visualViewport no falla', () => assert.doesNotThrow(() => vigilarPaginaAgrandada(null)()));
});
