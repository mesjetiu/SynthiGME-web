/**
 * La ventana de las sesiones (ui/sesionVentana.js) y el aviso de irse sin guardar (sesion/index.js).
 */
import { describe, it, before, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { JSDOM } from 'jsdom';

const dom = new JSDOM('<!DOCTYPE html><html><body></body></html>', { pretendToBeVisual: true, url: 'http://localhost/' });
for (const k of ['document', 'CustomEvent', 'Event', 'HTMLElement', 'MutationObserver', 'getComputedStyle', 'localStorage']) global[k] = dom.window[k];
global.window = dom.window;

const { initSesiones } = await import('../../src/assets/js/sesion/index.js');
const { ESPERAS, minutos } = await import('../../src/assets/js/ui/sesionVentana.js');
const { crearVentana } = await import('../../src/assets/js/ui/ventanaFlotante.js');
const { plantillaMenu, ESTADO_INICIAL } = createRequire(import.meta.url)('../../electron/menuTemplate.cjs');

const $ = (s) => document.querySelector(`.ventana--sesion ${s}`);
const boton = (que) => $(`[data-pide=${que}]`);
const irse = () => { const e = new dom.window.Event('beforeunload', { cancelable: true }); window.dispatchEvent(e); return e.defaultPrevented; };
const SESION = { nombre: 'Prueba', duracion: 65000, inicio: null, claves: ['x'], eventos: [[0, 0, 1], [60000, 0, 2]] };

describe('la ventana de las sesiones', () => {
  let s;
  before(() => { s = initSesiones({ _serializeCurrentState: () => ({}), _oscillatorUIs: {} }); });
  afterEach(() => { s.reproductor.cargar(null); s._guardada = true; s._contar(); });

  it('está escondida hasta que se pide, y se cierra', () => {
    assert.equal(s.ventana.abierta, false);
    document.dispatchEvent(new CustomEvent('sesion:ventana'));
    assert.equal(s.ventana.abierta, true);
    document.querySelector('.ventana--sesion .ventana__cerrar').click();
    assert.equal(s.ventana.abierta, false);
  });

  it('sin nada grabado solo se puede grabar o abrir', () => {
    assert.deepEqual(['grabar', 'principio', 'tocar', 'abrir', 'guardar'].filter(q => !boton(q).disabled), ['grabar', 'abrir']);
  });

  it('dice por dónde va y cuánto queda, y la espera elegida los recorta', () => {
    s.reproductor.cargar(SESION);
    s._contar();
    assert.deepEqual([$('.sesion-avance__va').textContent, $('.sesion-avance__queda').textContent], ['0:00', '−1:05']);
    const lista = $('select');
    lista.selectedIndex = ESPERAS.indexOf(2000);
    lista.dispatchEvent(new dom.window.Event('change'));
    assert.equal(s.estado.espera, 2000);
    assert.equal($('.sesion-avance__queda').textContent, '−0:04');
    document.dispatchEvent(new CustomEvent('sesion:espera', { detail: { ms: null } }));
    assert.equal(s.estado.espera, null);
    assert.equal(lista.selectedIndex, 0);
  });

  it('grabar la enseña, el tiempo corre, y el mismo botón para', async () => {
    boton('grabar').click();
    await new Promise(r => setTimeout(r, 0));
    assert.equal(s.ventana.abierta, true);
    assert.equal(s.estado.grabando, true);
    assert.equal(boton('abrir').disabled, true);
    assert.equal(irse(), true, 'grabando, irse pregunta');
    boton('grabar').click();
    await new Promise(r => setTimeout(r, 0));
    assert.deepEqual([s.estado.grabando, s.estado.hay, s.estado.guardada], [false, true, false]);
    assert.equal(irse(), true, 'sin guardar, irse pregunta');
    s._guardada = true;
    assert.equal(irse(), false);
  });

  it('las esperas del menú del escritorio son las mismas', () => {
    const enviado = [];
    const menu = plantillaMenu({ t: k => k, estado: ESTADO_INICIAL, idiomas: { actual: 'es', todos: ['es'] }, enviar: (...a) => enviado.push(a), sistema: {} });
    const { submenu } = menu.flatMap(m => m.submenu ?? []).find(m => m.id === 'sesion').submenu.find(m => m.id === 'sesionEspera');
    submenu.forEach(m => m.click());
    assert.deepEqual(enviado.map(([, d]) => d.ms), ESPERAS);
    assert.equal(submenu.findIndex(m => m.checked), 0);
  });

  it('minutos', () => assert.deepEqual([0, 999, 61000, 600000].map(minutos), ['0:00', '0:00', '1:01', '10:00']));
});

describe('una ventana flotante', () => {
  it('se arrastra por donde no hay botón, no se sale, y recuerda dónde se dejó', () => {
    const v = crearVentana({ id: 'prueba', titulo: 'sesion.title' });
    v.abrir();
    v.el.getBoundingClientRect = () => ({ left: parseFloat(v.el.style.left) || 0, top: parseFloat(v.el.style.top) || 0, width: 300, height: 100 });
    const mueve = (tipo, x, y, en = v.el) => en.dispatchEvent(Object.assign(new dom.window.MouseEvent(tipo, { bubbles: true, clientX: x, clientY: y }), { pointerId: 1 }));
    mueve('pointerdown', 10, 10, v.el.querySelector('button'));
    mueve('pointermove', 200, 200);
    assert.equal(v.el.style.left, '', 'desde un botón no se arrastra');
    mueve('pointerdown', 10, 10);
    mueve('pointermove', 9999, 210);
    mueve('pointerup', 9999, 210);
    assert.deepEqual([v.el.style.left, v.el.style.top], [`${window.innerWidth - 300}px`, '200px']);
    assert.deepEqual(JSON.parse(localStorage.getItem('synthigme-ventana-prueba')), { x: window.innerWidth - 300, y: 200 });
  });
});
