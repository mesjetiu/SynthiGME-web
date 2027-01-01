/** El destello de un pin, de cerca: en una pieza aparte, solo con opacidad y escala; y donde no se puede, la clase de siempre. */
import { describe, it, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';
import '../mocks/localStorage.mock.js';

const dom = new JSDOM('<!DOCTYPE html><body></body>', { pretendToBeVisual: true });
Object.assign(globalThis, { window: dom.window, document: dom.window.document, CustomEvent: dom.window.CustomEvent });
const { HTMLElement } = dom.window;
HTMLElement.prototype.animate = function (curva, opciones) { return (this.animada = { curva, opciones, cancel() { this.cancelada = true; } }); };
Object.defineProperty(HTMLElement.prototype, 'offsetWidth', { get() { return Number(this.dataset.lado ?? 0); } });
HTMLElement.prototype.getBoundingClientRect = function () {
  const [left, top, width, height] = (this.dataset.caja ?? '0,0,0,0').split(',').map(Number);
  return { left, top, width, height, right: left + width, bottom: top + height };
};

const { DestelloPin, recorte, TOPE, APARTE } = await import('../../src/assets/js/ui/destelloPin.js');
const { flashPinGlow, alDestellarPin, getDestello, setGlowPreset } = await import('../../src/assets/js/ui/glowManager.js');
const leer = (f) => readFileSync(new URL(`../../src/assets/${f}`, import.meta.url), 'utf8');

const CLASE = 'glow-flash-pin';
let d, cola, oyentes, vista, plano, capa, panel, fuera;
const fotograma = () => { for (const f of cola.splice(0)) f(); };
const piezas = () => [...document.querySelectorAll('.destello-pin')];
/** Un pin puesto: 10 px de lado, ampliado a 20, con el centro donde se diga (px de la ventana). */
const pin = (x = 300, y = 300) => {
  const b = document.createElement('button');
  b.className = 'pin-btn active';
  Object.assign(b.dataset, { lado: 10, caja: `${x - 10},${y - 10},20,20` });
  capa.append(b);
  return b;
};

describe('El destello de un pin, de cerca', () => {
  beforeEach(() => {
    document.body.className = '';
    document.body.innerHTML = '<div id="viewportOuter" data-caja="0,0,1000,800"><div id="viewportInner"><div class="panel"><div class="matrix-container" data-caja="100,100,600,600"><div class="matrix-pines"></div></div></div></div></div>';
    fuera = document.getElementById('viewportOuter'); panel = fuera.querySelector('.panel'); capa = fuera.querySelector('.matrix-pines');
    cola = []; oyentes = new Set(); plano = true;
    vista = { mueve: false, enMovimiento: () => vista.mueve, escuchar: (que, f) => { assert.equal(que, 'empezar'); oyentes.add(f); return () => oyentes.delete(f); } };
    d = new DestelloPin({ doc: document, vista: () => vista, plano: () => plano, pedir: (f) => cola.push(f) });
    alDestellarPin((p, f) => d.coger(p, f));
    setGlowPreset('standard');
  });
  afterEach(() => alDestellarPin(null));

  it('va en una pieza fuera del panel, y solo cambian su opacidad y su escala', () => {
    const p = pin();
    flashPinGlow(p);
    fotograma();
    assert.ok(!p.classList.contains(CLASE));
    assert.equal(p.animada, undefined, 'el pin no se anima');
    assert.equal(piezas().length, 1);
    assert.equal(piezas()[0].parentElement, fuera);
    assert.ok(!panel.querySelector('.destello-pin, .destello-pin__luz'));
    const { curva, opciones } = piezas()[0].firstElementChild.animada;
    for (const paso of curva) assert.deepEqual(Object.keys(paso).sort(), ['opacity', 'transform']);
    assert.deepEqual([opciones.duration, opciones.easing], [500, 'ease-out'], 'dura y va como antes');
    // Acaba del tamaño del pin
    const { sale } = getDestello();
    assert.equal(curva[1].transform, `scale(${5 / (5 + sale)})`);
    assert.match(piezas()[0].style.transform, /translate\(290px, 290px\) scale\(2\)/);
  });

  it('la sombra que se pinta es la de siempre', () => {
    const { sale, difumina } = getDestello();
    assert.ok(document.documentElement.style.getPropertyValue('--glow-flash-shadow').startsWith(`0 0 ${difumina}px ${sale}px `));
    assert.match(leer('css/main.css'), /\.destello-pin__luz \{[^}]*box-shadow: var\(--glow-flash-shadow\)/);
  });

  it('al acabar no queda nada: ni pieza, ni marca, ni quien escuche a la vista', () => {
    const p = pin();
    flashPinGlow(p); fotograma();
    assert.ok(p.classList.contains(APARTE), 'mientras dura, la matriz no retira el pin');
    piezas()[0].firstElementChild.animada.onfinish();
    assert.equal(piezas().length, 0);
    assert.ok(!p.classList.contains(APARTE));
    assert.equal(oyentes.size, 0);
  });

  it('el mismo pin otra vez: empieza de nuevo, y hay una sola luz', () => {
    const p = pin();
    flashPinGlow(p); fotograma();
    const antes = piezas()[0].firstElementChild.animada;
    flashPinGlow(p); flashPinGlow(p); fotograma();
    assert.ok(antes.cancelada);
    assert.equal(piezas().length, 1);
  });

  it('se quita al moverse la vista y cuando el pin enseña su cartelito', () => {
    flashPinGlow(pin()); flashPinGlow(pin(400)); fotograma();
    assert.equal(piezas().length, 2);
    for (const f of [...oyentes]) f();
    assert.equal(piezas().length, 0);
    const p = pin(500);
    flashPinGlow(p);
    d.quitar(p);
    fotograma();
    assert.equal(piezas().length, 0);
    assert.match(leer('js/ui/brilloMando.js'), /if \(si\) quitarDestello\(el\);/);
  });

  it('donde no se puede, la clase de siempre', () => {
    const casos = {
      'sin vista general': () => { vista = null; }, 'en perspectiva': () => { plano = false; }, 'la vista en marcha': () => { vista.mueve = true; },
      'el panel en el lienzo': () => panel.classList.add('en-lienzo'), 'el panel en pausa': () => panel.classList.add('en-pausa'),
      'con el telón': () => fuera.classList.add('con-telon'), 'en una ventana suelta': () => document.body.append(panel), 'en rendimiento': () => document.body.classList.add('render-performance')
    };
    const antes = { vista };
    for (const [que, poner] of Object.entries(casos)) {
      const p = pin();
      poner();
      flashPinGlow(p);
      assert.ok(p.classList.contains(CLASE), que);
      fotograma();
      assert.equal(piezas().length, 0, que);
      ({ vista } = antes); vista.mueve = false; plano = true; panel.classList.remove('en-lienzo', 'en-pausa'); fuera.className = ''; document.body.className = '';
      fuera.firstElementChild.append(panel);
    }
  });

  it('si deja de poderse antes del fotograma, también la clase, y el pin no se queda sin marca entre medias', () => {
    const p = pin();
    flashPinGlow(p);
    vista.mueve = true;
    fotograma();
    assert.ok(p.classList.contains(CLASE));
    assert.ok(!p.classList.contains(APARTE));
  });

  it('un patch que cambia muchos a la vez: todos con la clase, sin crear ninguna pieza', () => {
    const pines = Array.from({ length: TOPE + 8 }, (_, i) => pin(120 + i * 28));
    pines.forEach(flashPinGlow);
    assert.ok(pines.every(p => p.classList.contains(CLASE) && !p.classList.contains(APARTE)));
    fotograma();
    assert.equal(piezas().length, 0);
    // Y el siguiente, suelto, vuelve a ir aparte, sin la clase que le quedara
    flashPinGlow(pines[0]); fotograma();
    assert.equal(piezas().length, 1);
    assert.ok(!pines[0].classList.contains(CLASE));
  });

  it('nunca hay más piezas que el tope', () => {
    for (let i = 0; i < TOPE + 3; i++) { flashPinGlow(pin(120 + i * 28)); fotograma(); }
    assert.equal(piezas().length, TOPE);
    assert.equal(document.querySelectorAll(`.${CLASE}`).length, 3);
  });

  it('no tapa los pines que van detrás, y la corta el borde de la matriz', () => {
    const antes = pin(300 - 28), p = pin(110, 300), detras = pin(110 + 28, 300);
    assert.ok(antes && detras);
    const { camino } = d._medir(p);
    // Su hueco y el del que va detrás; el de delante, que hoy ya queda debajo de la luz, no
    assert.equal(camino.match(/Z/g).length, 3);
    assert.match(camino, /^M0 /, 'empieza en el borde de la matriz');
  });

  it('donde se pisan dos huecos no vuelve a haber luz', () => {
    const v = { x0: -50, y0: -50, x1: 50, y1: 50 }, n = (h) => recorte(v, h).match(/Z/g).length;
    assert.equal(n([{ x: 0, y: 0, r: 8 }, { x: 20, y: 0, r: 8 }]), 3);
    assert.equal(n([{ x: 0, y: 0, r: 8 }, { x: 14, y: 0, r: 8 }]), 4);
  });

  it('la aplicación lo pone en marcha', () => {
    assert.match(leer('js/app.js'), /iniciarDestelloPin\(\);/);
  });
});
