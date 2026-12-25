/** Si la carga se queda a medias, se dice: el splash no se queda puesto para siempre. */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';
import { SUPPORTED_LOCALES } from '../../src/assets/js/i18n/locales/_meta.js';

const FUENTE = readFileSync('src/assets/js/arranque.js', 'utf8');
function montar(idioma = 'es-ES') {
  const dom = new JSDOM('<!DOCTYPE html><head></head><body><div id="splash"><div class="splash__barra" aria-label="Cargando"></div></div></body>', { url: 'https://ejemplo.test/', runScripts: 'outside-only', pretendToBeVisual: true });
  const { window } = dom; const relojes = [];
  Object.defineProperty(window.navigator, 'language', { value: idioma });
  window.setTimeout = (f, ms) => { relojes.push({ f, ms }); return 1; }; let vigia; window.setInterval = f => { vigia = f; return 1; }; window.clearInterval = () => {};
  window.eval(FUENTE);
  const fallar = (etiqueta, attrs) => { const el = Object.assign(window.document.createElement(etiqueta), attrs); window.document.head.appendChild(el); el.dispatchEvent(new window.Event('error')); };
  return { window, fallar, pasarElTiempo: () => relojes.forEach(r => r.f()), vigilar: () => vigia(), aviso: () => window.document.getElementById('avisoArranque')?.textContent };
}
describe('arranque.js', () => {
  it('app.js no llega: lo dice y ofrece reintentar', () => { const m = montar(); m.fallar('script', { src: './assets/js/app.js' }); assert.match(m.aviso(), /No se ha podido cargar.*Reintentar/); });
  it('sin hoja de estilos el aviso se queda aunque la aplicación arranque', () => { const m = montar(); m.fallar('link', { rel: 'stylesheet', href: 'main.css' }); m.window._synthApp = {}; m.vigilar(); assert.ok(m.aviso()); });
  it('si tarda, avisa, y el aviso se va cuando arranca', () => { const m = montar('en-GB'); m.pasarElTiempo(); assert.match(m.aviso(), /longer than usual/); m.window._synthApp = {}; m.vigilar(); assert.equal(m.aviso(), undefined); });
  it('en cuanto está el HTML, sin esperar a app.js, la barra se anuncia en su idioma y se dice qué se carga', () => {
    const m = montar('cs-CZ'); const { document: d } = m.window;
    d.querySelector('#splash').insertAdjacentHTML('beforeend', '<p class="splash__paso"></p>');
    Object.defineProperty(d, 'readyState', { value: 'interactive', configurable: true });
    d.dispatchEvent(new m.window.Event('readystatechange'));
    assert.equal(d.querySelector('.splash__barra').getAttribute('aria-label'), 'Načítání');
    assert.equal(d.querySelector('.splash__paso').textContent, 'Načítá se program');
  });
  it('el aviso hace sitio al subir el icono y la barra, y al irse lo devuelve', () => {
    const m = montar(); const sitio = () => m.window.document.getElementById('splash').style.paddingBottom;
    m.pasarElTiempo(); assert.equal(sitio(), '0px'); m.window._synthApp = {}; m.vigilar(); assert.equal(sitio(), '');
  });
  it('arrancada, no dice nada', () => { const m = montar(); m.window._synthApp = {}; m.pasarElTiempo(); m.fallar('script', { src: 'app.js' }); assert.equal(m.aviso(), undefined); });
  it('habla los mismos idiomas que la aplicación, y va el primero en la página', () => {
    for (const l of SUPPORTED_LOCALES) assert.match(FUENTE, new RegExp(`\\b${l}: \\[`));
    const html = readFileSync('src/index.html', 'utf8'); assert.ok(html.indexOf('arranque.js') < html.indexOf('main.css'));
  });
});
