/** Lo que hacen los cables, en el rótulo de un mando: dibujo y cifras, sin que nada corra cuando no hace falta. */
import { describe, it, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import '../mocks/localStorage.mock.js';

const dom = new JSDOM('<!DOCTYPE html><body></body>', { pretendToBeVisual: true });
for (const k of ['window', 'document', 'HTMLElement', 'CustomEvent', 'Event']) globalThis[k] = k === 'window' ? dom.window : dom.window[k];
const deVerdad = { ahora: performance.now, espera: globalThis.setTimeout, quita: globalThis.clearTimeout };
let hora, cola, esperas;
globalThis.requestAnimationFrame = (f) => cola.push(f);
globalThis.cancelAnimationFrame = (n) => { if (n) cola[n - 1] = null; };

const { Knob } = await import('../../src/assets/js/ui/knob.js');
const { Mirilla } = await import('../../src/assets/js/utils/mirilla.js');
const { STORAGE_KEYS: K } = await import('../../src/assets/js/utils/constants.js');
const { setLocale } = await import('../../src/assets/js/i18n/index.js');
const { filterConfig } = await import('../../src/assets/js/configs/index.js');
const { voltiosDeFrecuencia, polo } = await import('../../src/assets/js/utils/filtroD100.js');
const { formatFrequencyHz, getFilterFrequencyTooltipInfo } = await import('../../src/assets/js/utils/tooltipUtils.js');
const { CATALOGO } = await import('../../src/assets/js/ui/ajustes/catalogo.js');
const { dibujoDePasoBajo, dibujoDePasoBajoReal, cifrasDelCorteReal, textoDelCorteReal } = await import('../../src/assets/js/ui/dibujosDeMandos.js');
await setLocale('es', false);

const banco = filterConfig.lowPass;
const CLAVES = [K.TOOLTIPS, K.TOOLTIP_SHOW_POSITION, K.TOOLTIP_SHOW_VOLTAGE, K.TOOLTIP_SHOW_AUDIO_VALUES, K.TOOLTIP_DRAWINGS, K.TOOLTIP_CABLES];
const quitar = (...claves) => claves.forEach(k => localStorage.setItem(k, 'false'));

let mandos, pedidos, oye, sonido;
/** El mando de corte de un filtro, con su worklet de mentira. */
function filtro({ conDibujo = true } = {}) {
  const mirilla = new Mirilla();
  sonido = { state: 'running', addEventListener: (_, f) => { sonido.cambia = f; }, removeEventListener() {} };
  mirilla.enchufar(sonido, { port: { addEventListener: (_, f) => { oye = f; }, removeEventListener() {}, postMessage: (m) => pedidos.push(m.value) } });
  const el = document.body.appendChild(document.createElement('div'));
  el.innerHTML = '<div class="knob-inner"></div>';
  const mando = new Knob(el, {
    min: 0, max: 10, initial: 5, getTooltipInfo: getFilterFrequencyTooltipInfo(banco),
    getDibujo: conDibujo ? () => dibujoDePasoBajo(banco, { frecuencia: mando.getValue(), response: 3 }) : null,
    cables: {
      mirilla, marca: () => voltiosDeFrecuencia(mando.getValue()),
      dibujo: conDibujo ? (desde, hasta) => dibujoDePasoBajoReal(banco, { desde, hasta, response: 3 }) : null,
      cifras: (desde, hasta) => cifrasDelCorteReal(banco, desde, hasta),
      texto: (desde, hasta) => textoDelCorteReal(banco, desde, hasta)
    }
  });
  mandos.push(mando);
  return mando;
}
const fotograma = () => {
  hora += 16;
  for (const [n, e] of esperas) if (e.a <= hora) { esperas.delete(n); e.f(); }
  const ya = cola;
  cola = [];
  ya.forEach(f => f?.());
};
/** El worklet cuenta esto en cada fotograma; con un número, una vez y calla. */
function suena(v, ms = 1000) {
  const de = (x) => (typeof v === 'function' ? v(x) : v);
  for (let t = 0; t < ms; t += 16) {
    if (typeof v === 'function' || t === 0) oye({ data: { type: 'aqui', min: de(hora), max: de(hora) } });
    fotograma();
  }
}
const linea = () => document.querySelector('.knob-tooltip__cables');
const renglones = () => [...(linea()?.children ?? [])].map(x => x.textContent);
const pieza = (clase) => document.querySelector(`.knob-tooltip svg .${clase}`)?.getAttribute('d') ?? null;
const hz = (v) => formatFrequencyHz(polo(banco, 5, v));

describe('los cables en el rótulo de un mando', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
    CLAVES.forEach(k => localStorage.removeItem(k));
    quitar(K.TOOLTIP_SHOW_VOLTAGE);
    localStorage.setItem(K.TOOLTIP_CABLES, 'true');
    [mandos, pedidos, cola, esperas, hora] = [[], [], [], new Map(), 1000];
    performance.now = () => hora;
    let n = 0;
    globalThis.setTimeout = (f, ms = 0, ...con) => { esperas.set(++n, { f: () => f(...con), a: hora + ms }); return n; };
    globalThis.clearTimeout = (k) => esperas.delete(k);
  });
  afterEach(() => {
    mandos.forEach(m => m._hideTooltip());
    Object.assign(performance, { now: deVerdad.ahora });
    Object.assign(globalThis, { setTimeout: deVerdad.espera, clearTimeout: deVerdad.quita });
  });

  it('de fábrica, apagado, también en Ajustes: no sale nada ni se le pide nada al sonido', () => {
    localStorage.removeItem(K.TOOLTIP_CABLES);
    const busca = (x) => (x?.id === 'tooltipCablesCheckbox' ? x : x && typeof x === 'object' ? Object.values(x).map(busca).find(Boolean) : undefined);
    assert.equal(busca(CATALOGO).leer(), false);
    const m = filtro();
    m._showTooltip();
    assert.deepEqual(pedidos, []);
    assert.equal(linea(), null);
    assert.equal(pieza('real'), null);
  });

  it('sin cable, el rótulo es idéntico al de tenerlo quitado en Ajustes, también al girar', () => {
    const sale = (con) => {
      document.body.innerHTML = '';
      localStorage.setItem(K.TOOLTIP_CABLES, String(con));
      const m = filtro();
      m._showTooltip();
      suena(0);
      m.setValue(6);
      suena(voltiosDeFrecuencia(6));
      const html = m.tooltip.outerHTML;
      m._hideTooltip();
      return html;
    };
    assert.equal(sale(true), sale(false));
  });

  it('con un cable quieto: la curva del mando se queda, y la de verdad y su cifra, aparte', () => {
    const m = filtro();
    m._showTooltip();
    const [trazo, principal] = [pieza('trazo'), m.tooltip.querySelector('.knob-tooltip__info').textContent];
    suena(2);
    assert.equal(pieza('trazo'), trazo);
    assert.equal(m.tooltip.querySelector('.knob-tooltip__info').textContent, principal);
    assert.equal(pieza('real'), dibujoDePasoBajoReal(banco, { desde: 2, hasta: 2, response: 3 })[2][2].d);
    assert.equal(pieza('franja'), '');
    assert.deepEqual(renglones(), [`de verdad: ${hz(2)}`]);
    assert.equal(linea().nextElementSibling, m.tooltip.querySelector('svg'), 'entre las cifras y el dibujo');
    assert.match(m.tooltip.querySelector('svg').getAttribute('aria-label'), new RegExp(`^Dibujo: .*\\. Con los cables, el corte está en ${hz(2)}$`));
    // Y se sigue viendo bien al girar
    m.setValue(5.5);
    suena(2 + voltiosDeFrecuencia(5.5));
    assert.deepEqual(renglones(), [`de verdad: ${hz(2 + voltiosDeFrecuencia(5.5))}`]);
  });

  it('deprisa: una franja, de cuánto a cuánto, y el rótulo guarda el sitio del renglón más largo', () => {
    const m = filtro();
    m._showTooltip();
    suena(t => 2 * Math.sin(t / 1000 * 2 * Math.PI * 3), 1500);
    assert.ok(pieza('franja').endsWith('Z'));
    assert.equal(pieza('real'), '');
    assert.match(renglones()[0], /^de \d+ Hz a [\d.]+ kHz$/);
    assert.ok(linea().firstChild.dataset.ancho.length >= renglones()[0].length);
    m._hideTooltip();
  });

  it('a quien no ve se lo cuenta, y no a cada paso', () => {
    const m = filtro();
    m._showTooltip();
    const textos = new Set();
    for (let i = 0; i < 40; i++) {
      suena(t => 2 * Math.sin(t / 1000 * 2 * Math.PI * 0.3), 100);
      textos.add(m.tooltip.querySelector('svg').getAttribute('aria-label'));
    }
    assert.ok(textos.size <= 4, `${textos.size} textos en cuatro segundos`);
    assert.match([...textos].at(-1), /Con los cables, el corte va de .* a /);
  });

  it('con el dibujo quitado valen las cifras, con las que haya; y el que no lleva dibujo lo cuenta igual', () => {
    for (const conDibujo of [true, false]) {
      quitar(K.TOOLTIP_DRAWINGS);
      localStorage.removeItem(K.TOOLTIP_SHOW_VOLTAGE);
      const m = filtro({ conDibujo });
      m._showTooltip();
      suena(2);
      assert.deepEqual(renglones(), [`de verdad: ${hz(2)}`, 'de verdad: 2.0 V']);
      assert.equal(m.tooltip.querySelector('svg'), null);
      assert.match(m.rootEl.getAttribute('aria-description'), /Con los cables, el corte está en/);
      m._hideTooltip();
      assert.equal(m.rootEl.hasAttribute('aria-description'), false);
      assert.deepEqual(pedidos.splice(0), [true, false]);
      document.body.innerHTML = '';
    }
  });

  it('sin nada que contar no se mira: quitado, sin cifras ni dibujo, o con los rótulos quitados', () => {
    for (const claves of [[K.TOOLTIP_CABLES], [K.TOOLTIP_DRAWINGS, K.TOOLTIP_SHOW_AUDIO_VALUES], [K.TOOLTIPS]]) {
      CLAVES.forEach(k => localStorage.removeItem(k));
      quitar(K.TOOLTIP_SHOW_VOLTAGE, ...claves);
      const m = filtro();
      m._showTooltip();
      assert.deepEqual(pedidos, []);
      m._hideTooltip();
    }
  });

  it('al quitar el cable, al parar el sonido o al apagarlo en Ajustes, el de siempre', () => {
    const m = filtro();
    const limpio = () => !linea() && !m.tooltip.querySelector('.de-verdad') && !/cables/.test(m.tooltip.querySelector('svg').getAttribute('aria-label'));
    m._showTooltip();
    suena(2);
    assert.ok(!limpio());
    suena(0, 1600);
    assert.ok(limpio(), 'sin cable');
    suena(2);
    sonido.state = 'suspended';
    sonido.cambia();
    fotograma();
    assert.ok(limpio(), 'parado');
    sonido.state = 'running';
    suena(2);
    assert.ok(!limpio());
    quitar(K.TOOLTIP_CABLES);
    m._rehacerRotulo();
    assert.ok(limpio(), 'apagado');
  });

  it('por mucho que se mueva no se piden más de veinticinco fotogramas por segundo, y lo último se pinta aunque nadie avise más', () => {
    const m = filtro();
    m._showTooltip();
    suena(1);
    let pedidosDeFotograma = 0;
    const pedir = globalThis.requestAnimationFrame;
    globalThis.requestAnimationFrame = (f) => { pedidosDeFotograma++; return pedir(f); };
    try {
      const vistas = new Set();
      for (let i = 0; i < 62; i++) {
        suena(t => 2 * Math.sin(t / 1000 * 2 * Math.PI * 0.3), 16);
        vistas.add(pieza('real'));
      }
      assert.ok(pedidosDeFotograma <= 25, `${pedidosDeFotograma} en un segundo`);
      assert.ok(vistas.size >= 15, `la curva, viva: ${vistas.size} distintas en un segundo`);
    } finally { globalThis.requestAnimationFrame = pedir; }
    suena(2, 3000);
    suena(2.03, 16);
    suena(2, 16);
    for (let i = 0; i < 4; i++) fotograma();
    assert.equal(pieza('real'), dibujoDePasoBajoReal(banco, { desde: 2, hasta: 2, response: 3 })[2][2].d);
    m._hideTooltip();
  });

  it('se va el rótulo y no queda nada corriendo', () => {
    const m = filtro();
    m._showTooltip();
    suena(t => 2 * Math.sin(t / 20));
    m._hideTooltip();
    hora += 200;
    for (const [n, e] of esperas) if (e.a <= hora) { esperas.delete(n); e.f(); }
    assert.deepEqual([cola.filter(Boolean).length, esperas.size, pedidos.at(-1)], [0, 0, false]);
    oye({ data: { type: 'aqui', min: 1, max: 2 } });
    assert.equal(cola.filter(Boolean).length, 0);
  });
});
