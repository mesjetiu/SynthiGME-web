/**
 * El dibujo dentro del rótulo de un mando: sale si se quiere, se mueve gire quien gire, y sin rótulo no corre nada.
 */
import { describe, it, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import '../mocks/localStorage.mock.js';

const dom = new JSDOM('<!DOCTYPE html><body></body>', { pretendToBeVisual: true });
for (const k of ['window', 'document', 'HTMLElement', 'CustomEvent', 'Event']) globalThis[k] = k === 'window' ? dom.window : dom.window[k];
let cola = [];
globalThis.requestAnimationFrame = (f) => cola.push(f);
globalThis.cancelAnimationFrame = (n) => { cola[n - 1] = null; };
const fotograma = () => { const ya = cola; cola = []; ya.forEach(f => f?.()); };

const { Knob } = await import('../../src/assets/js/ui/knob.js');
const { sitioDelRotulo } = await import('../../src/assets/js/ui/tooltipManager.js');
const { STORAGE_KEYS } = await import('../../src/assets/js/utils/constants.js');

let mandos, pintados;
const conDibujo = (dar, mirilla) => {
  const el = document.body.appendChild(document.createElement('div'));
  el.innerHTML = '<div class="knob-inner"></div>';
  const mando = new Knob(el, { min: 0, max: 10, initial: 5, getTooltipInfo: () => 'algo', getDibujo: dar, mirilla });
  mandos.push(mando);
  return mando;
};
const elDibujo = () => document.querySelector('.knob-tooltip svg');
const trazo = () => elDibujo()?.querySelector('path').getAttribute('d');

describe('el dibujo del rótulo', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
    localStorage.removeItem(STORAGE_KEYS.TOOLTIP_DRAWINGS);
    [mandos, pintados, cola] = [[], 0, []];
  });
  afterEach(() => mandos.forEach(m => m._hideTooltip()));

  /** Dos mandos de un mismo módulo: el dibujo depende de los dos. */
  const modulo = () => {
    const dar = () => {
      pintados++;
      return { clase: 'onda', ancho: 10, alto: 10, texto: `va a ${a.getValue()} y ${b.getValue()}`, piezas: [['path', 'trazo', { d: `M${a.getValue()} ${b.getValue()}` }]] };
    };
    const [a, b] = [conDibujo(dar), conDibujo(dar)];
    return [a, b];
  };

  it('sale con su texto, y el mando lo tiene de descripción', () => {
    const [a] = modulo();
    a._showTooltip();
    assert.equal(trazo(), 'M5 5');
    assert.equal(elDibujo().getAttribute('role'), 'img');
    assert.equal(elDibujo().getAttribute('aria-label'), 'va a 5 y 5');
    assert.equal(document.getElementById(a.rootEl.getAttribute('aria-describedby')), elDibujo());
    a._hideTooltip();
    assert.equal(a.rootEl.hasAttribute('aria-describedby'), false);
  });

  it('se mueve si lo gira MIDI, y si lo que gira es otro mando del módulo; una vez por fotograma', () => {
    const [a, b] = modulo();
    a._showTooltip();
    const antes = pintados;
    for (let v = 1; v <= 8; v++) b.setValue(v);
    fotograma();
    assert.equal(trazo(), 'M5 8');
    assert.equal(pintados - antes, 1);
    a.setValue(7);
    fotograma();
    assert.equal(trazo(), 'M7 8');
    assert.match(a.tooltip.querySelector('.knob-tooltip__main').textContent, /7/, 'y la cifra');
  });

  it('sin rótulo a la vista no se dibuja ni se pide ningún fotograma', () => {
    const [a, b] = modulo();
    a.setValue(2);
    b.setValue(3);
    assert.equal(pintados, 0);
    assert.equal(cola.length, 0);
    a._showTooltip();
    b.setValue(4);
    a._hideTooltip();
    const antes = pintados;
    fotograma();
    a.setValue(9);
    assert.equal(pintados, antes);
    assert.equal(cola.length, 0);
  });

  it('quitado en Ajustes, el rótulo es el de siempre, girar no calcula nada, y el lector de pantalla lo sigue contando', () => {
    localStorage.setItem(STORAGE_KEYS.TOOLTIP_DRAWINGS, 'false');
    const [a] = modulo();
    a._showTooltip();
    a.setValue(7);
    fotograma();
    assert.equal(elDibujo(), null);
    assert.equal(pintados, 1, 'una vez, al encenderse');
    assert.equal(a.rootEl.hasAttribute('aria-describedby'), false);
    assert.match(a.rootEl.getAttribute('aria-description'), /^va a /);
    a._hideTooltip();
    assert.equal(a.rootEl.hasAttribute('aria-description'), false);
  });

  it('con una mirilla lleva un punto: se mira solo con el dibujo a la vista, y al moverse no se dibuja nada más', () => {
    const mirilla = { lo: null, avisa: null, mirar(f) { this.avisa = f; }, dejar() { this.avisa = this.lo = null; } };
    const a = conDibujo(() => {
      pintados++;
      return { clase: 'envolvente', ancho: 10, alto: 10, texto: 'va', piezas: [['path', 'trazo', { d: 'M0 0' }]], punto: ({ v }) => ({ x: v, y: 2 * v }) };
    }, mirilla);
    assert.equal(mirilla.avisa, null);
    a._showTooltip();
    const punto = elDibujo().querySelector('.punto');
    assert.equal(punto.getAttribute('visibility'), 'hidden', 'sin saber por dónde va, no hay punto');
    const antes = pintados;
    for (const v of [1, 2, 3]) { mirilla.lo = { v }; mirilla.avisa(); }
    assert.equal(cola.length, 1);
    fotograma();
    assert.deepEqual(['visibility', 'cx', 'cy'].map(k => punto.getAttribute(k)), ['visible', '3', '6']);
    assert.equal(pintados, antes);
    mirilla.lo = null;
    mirilla.avisa();
    fotograma();
    assert.equal(punto.getAttribute('visibility'), 'hidden');
    a._hideTooltip();
    assert.equal(mirilla.avisa, null);

    localStorage.setItem(STORAGE_KEYS.TOOLTIP_DRAWINGS, 'false');
    a._showTooltip();
    assert.equal(mirilla.avisa, null, 'sin dibujo no se mira');
  });

  it('sigue ahí si el rótulo cambia de forma', () => {
    const [a] = modulo();
    a._showTooltip();
    a.getTooltipInfo = () => null;
    a.setValue(6);
    fotograma();
    assert.equal(trazo(), 'M6 5');
  });
});

describe('dónde va el rótulo', () => {
  const rect = (left, top, lado) => ({ left, top, width: lado, height: lado, right: left + lado, bottom: top + lado });
  const seTocan = (m, r, { left, top }) => left < m.right && left + r.width > m.left && top < m.bottom && top + r.height > m.top;
  const rotulo = { width: 210, height: 150 };

  it('ni tapa el mando ni se sale, con el móvil de pie y tumbado', () => {
    for (const pantalla of [{ width: 390, height: 844 }, { width: 844, height: 390 }, { width: 740, height: 360 }]) {
      for (const lado of [30, 60, 110]) for (let x = 0; x + lado <= pantalla.width; x += 20) for (let y = 0; y + lado <= pantalla.height; y += 20) {
        const mando = rect(x, y, lado);
        const sitio = sitioDelRotulo(mando, rotulo, pantalla);
        const donde = JSON.stringify({ pantalla, mando, sitio });
        assert.ok(!seTocan(mando, rotulo, sitio), `lo tapa: ${donde}`);
        assert.ok(sitio.left >= 0 && sitio.top >= 0 && sitio.left + rotulo.width <= pantalla.width && sitio.top + rotulo.height <= pantalla.height, `se sale: ${donde}`);
      }
    }
  });

  it('encima mientras quepa, y si no, debajo', () => {
    const pantalla = { width: 1280, height: 720 };
    assert.deepEqual(sitioDelRotulo(rect(600, 400, 40), rotulo, pantalla), { left: 515, top: 242 });
    assert.deepEqual(sitioDelRotulo(rect(600, 20, 40), rotulo, pantalla), { left: 515, top: 68 });
  });
});
