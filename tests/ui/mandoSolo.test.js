/**
 * El mando que gira solo, de cerca, en su capa (ui/mandoSolo.js), y la hoja de estilos sin :has() por encima de los paneles:
 * las dos cosas que hacían repintar paneles enteros con una pieza sonando.
 */
import { describe, it, beforeEach, after, mock } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';

const { seMueveSolo: mueve, QUIETO_MS, TOPE } = await import('../../src/assets/js/ui/mandoSolo.js');
const leer = (f) => readFileSync(new URL(`../../src/assets/${f}`, import.meta.url), 'utf8');

describe('El mando que se mueve solo', () => {
  let $, activa = true, moviendo = false;
  const seMueveSolo = (el) => mueve(el, { activa: () => activa, enMovimiento: () => moviendo });
  const antes = globalThis.getComputedStyle, enCapa = (id) => $(id).classList.contains('en-su-capa');
  beforeEach(() => {
    const mandos = Array.from({ length: 20 }, (_, i) => `<div class="knob" id="k${i}"></div>`).join('');
    const { window } = new JSDOM(`<body><div class="panel" id="p"><div>${mandos}</div></div></body>`);
    globalThis.getComputedStyle = window.getComputedStyle.bind(window);
    $ = (id) => window.document.getElementById(id);
    [activa, moviendo] = [true, false];
    mock.timers.enable({ apis: ['setTimeout'] });
  });
  const acaba = () => { mock.timers.tick(QUIETO_MS + 1); mock.timers.reset(); };
  after(() => { globalThis.getComputedStyle = antes; });

  it('mientras se mueve va en su capa, y al quedarse quieto vuelve a la del panel', () => {
    seMueveSolo($('k0'));
    assert.ok(enCapa('k0'));
    mock.timers.tick(QUIETO_MS - 100);
    seMueveSolo($('k0'));
    mock.timers.tick(QUIETO_MS - 100);
    assert.ok(enCapa('k0'), 'otro cambio lo alarga');
    mock.timers.tick(200);
    assert.ok(!enCapa('k0'));
    acaba();
  });

  it('si entre tanto lo enciende la mano, es ella quien lo devuelve', () => {
    seMueveSolo($('k0'));
    $('k0').classList.add('is-tooltip-active');
    mock.timers.tick(QUIETO_MS + 1);
    assert.ok(enCapa('k0'));
    acaba();
  });

  it('de lejos, con la vista en marcha, en la foto o en rendimiento, no hace nada', () => {
    const no = (porque) => { seMueveSolo($('k1')); assert.ok(!enCapa('k1'), porque); };
    activa = false; no('sin la vista híbrida'); activa = true;
    moviendo = true; no('en marcha'); moviendo = false;
    for (const c of ['en-lienzo', 'en-pausa']) { $('p').classList.add(c); no(c); $('p').classList.remove(c); }
    $('p').ownerDocument.body.classList.add('render-performance'); no('rendimiento');
    acaba();
  });

  it('un patch que mueve muchos no llena la tarjeta de capas', () => {
    for (let i = 0; i < 20; i++) seMueveSolo($(`k${i}`));
    assert.equal($('p').querySelectorAll('.en-su-capa').length, TOPE);
    acaba();
  });

  it('el mando lo pide al cambiar sin que nadie lo agarre', () => {
    assert.match(leer('js/ui/knob.js'), /if \(!this\.dragging\) seMueveSolo\(this\.rootEl\);\s+this\._updateVisual\(\)/);
  });
});

describe('La hoja de estilos no mira desde arriba qué hay dentro', () => {
  it('ningún :has() cuelga de algo que contenga los paneles', () => {
    const css = leer('css/main.css').replace(/\/\*[\s\S]*?\*\//g, '');
    const anclas = [...css.matchAll(/([^\s{},>+~]*):has\(/g)].map(m => m[1]);
    assert.ok(anclas.length > 0);
    for (const a of anclas) assert.match(a, /^\.(settings-|tutorial-)/, `«${a}:has(…)» rehace el estilo de todo lo de dentro con cada rótulo que cambia`);
  });
  it('lo que hacían lo dicen dos clases', () => {
    const css = leer('css/main.css');
    assert.match(css, /body\.con-tutorial \.llave-linea/);
    assert.match(css, /\.en-android\.con-pregunta \.toast/);
  });
});
