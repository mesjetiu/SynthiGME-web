/** Lo que pide un paso y no es tocar el Synthi: el color de un pin, el recorrido de una señal y las órdenes al programa. */
import { describe, it, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { synthiDeFabrica } from './comun.js';
import { Metas, flujoDe, vaAparte } from '../../src/assets/js/tutoriales/metas.js';
import { Guia } from '../../src/assets/js/tutoriales/guia.js';
import { Aro } from '../../src/assets/js/tutoriales/aro.js';
import { ORDENES, botonDe, darOrden, oirOrdenes, ordenDe } from '../../src/assets/js/tutoriales/ordenes.js';
import { undoRedoManager } from '../../src/assets/js/state/undoRedoManager.js';
import { ladoDeCerca, seVeDeCerca } from '../../src/assets/js/tutoriales/sitio.js';

const PIN = ['control', 'teclado/upper/pitch', 'osc/1/frequency'];

describe('Tutoriales: el color de un pin', () => {
  let s, metas;
  beforeEach(() => { localStorage.clear(); s = synthiDeFabrica(); metas = new Metas(s.app, s.vista); });
  afterEach(() => metas.quitar());

  it('si se pide uno, con otro no vale; si no se pide, vale cualquiera', () => {
    metas.hacer({ pin: PIN });
    assert.equal(metas.hecho({ pin: PIN }), true);
    assert.equal(metas.hecho({ pin: PIN, color: 'PURPLE' }), false, 'el de siempre es gris');
    metas.hacer({ pin: PIN, color: 'PURPLE' });
    assert.equal(metas.hecho({ pin: PIN, color: 'PURPLE' }), true);
    assert.equal(metas.hecho({ pin: PIN }), true);
    assert.equal(metas.hecho({ sinPin: PIN }), false);
  });

  it('un color que no hay no existe', () => {
    assert.deepEqual(['GREEN', 'ROSA'].map(color => metas.existe({ pin: PIN, color })), [true, false]);
  });

  it('comparar con el pin de antes, y volver, deja su color; y si no estaba, lo quita', async () => {
    const tutorial = { id: 'x', version: 1, monta: [{ pin: PIN }], pasos: [
      { id: 'uno', meta: { pin: PIN, color: 'PURPLE' }, compara: [{ pin: PIN, color: 'GREY' }] },
      { id: 'dos', meta: { sinPin: PIN }, compara: [{ pin: PIN, color: 'GREY' }] }
    ] };
    const color = () => s.app.largeMatrixControl.pinesPuestos()[0]?.[2];
    const guia = new Guia({ tutorial, metas, leer: s.leer, poner: s.poner, fabrica: s.fabrica });
    await guia.empezar();
    for (const [i, suyo] of ['PURPLE', undefined].entries()) {
      if (i) await guia.siguiente();
      metas.hacer(guia.paso.meta);
      guia.comprobar();
      assert.deepEqual([guia.cumplido, color()], [true, suyo]);
      guia.comparar();
      assert.deepEqual([guia.comparando, color()], [true, 'GREY']);
      guia.comparar();
      assert.deepEqual([guia.comparando, color()], [false, suyo]);
    }
  });
});

describe('Tutoriales: señalar un aparato y dar órdenes', () => {
  let s, metas, hechas;
  beforeEach(() => {
    localStorage.clear();
    s = synthiDeFabrica();
    hechas = [];
    s.vista.hacer = (clave) => hechas.push(clave);
    metas = new Metas(s.app, s.vista);
  });
  afterEach(() => metas.quitar());

  it('existen los aparatos y las órdenes de verdad, y ver uno de cerca', () => {
    const existe = (...metasSueltas) => metasSueltas.map(m => metas.existe(m));
    assert.deepEqual(existe({ pulsa: 'flujo/osc/1' }, { pulsa: 'flujo/nada/1' }, { pulsa: 'orden/guardar' }, { pulsa: 'orden/borrar' }), [true, false, true, false]);
    assert.deepEqual(existe({ vista: 'osc/1' }, { vista: 'teclados' }, { vista: 'entero' }, { vista: 'nada/3' }), [true, true, true, false]);
  });

  it('se distinguen de lo que se toca en el Synthi', () => {
    assert.deepEqual(['flujo/osc/1', 'orden/grabar', 'boton/stop', undefined].map(pulsa => vaAparte({ pulsa })), [true, true, false, false]);
    assert.deepEqual([flujoDe({ pulsa: 'flujo/osc/1' }), flujoDe({ pulsa: 'orden/grabar' }), flujoDe({})], ['osc/1', null, null]);
    assert.deepEqual([ordenDe('orden/grabar'), ordenDe('flujo/osc/1'), ordenDe()], ['grabar', null, null]);
  });

  it('cuenta lo que llega desde que empieza el paso; y hacerlo se le pide a la aplicación', () => {
    const meta = { pulsa: 'orden/guardar' };
    metas.apuntar('orden/guardar');
    const desde = metas.leer(meta);
    assert.equal(metas.hecho(meta, desde), false);
    metas.apuntar('orden/cargar');
    assert.equal(metas.hecho(meta, desde), false);
    metas.apuntar('orden/guardar');
    assert.equal(metas.hecho(meta, desde), true);
    metas.bajar({ clave: 'flujo/osc/1' });
    assert.deepEqual(hechas, ['flujo/osc/1']);
  });
});

describe('Tutoriales: las órdenes al programa', () => {
  let ventana, dadas, dejar;
  const emitir = (que, detail) => document.dispatchEvent(new CustomEvent(que, { detail }));
  beforeEach(() => {
    ventana = new JSDOM('<button id="btnUndo"></button><button id="btnPatches"></button><button id="btnRecord"></button><button class="mobile-quickbar__tab"></button>').window;
    Object.assign(globalThis, { window: ventana, document: ventana.document, CustomEvent: ventana.CustomEvent, getComputedStyle: ventana.getComputedStyle });
    dadas = [];
    dejar = oirOrdenes((clave) => dadas.push(clave));
  });
  afterEach(() => { dejar(); undoRedoManager.clear?.(); });

  it('se oye lo que pasa, venga de donde venga', () => {
    emitir('synth:patchGuardado');
    emitir('synth:patchCargado');
    emitir('synth:recordingChanged', { recording: true });
    emitir('synth:recordingChanged', { recording: false });
    assert.deepEqual(dadas, ['orden/guardar', 'orden/cargar', 'orden/grabar', 'orden/parar']);
    dejar();
    emitir('synth:patchGuardado');
    assert.equal(dadas.length, 4);
  });

  it('deshacer sin nada que deshacer no es deshacer', (t) => {
    let hay = false;
    t.mock.getter(undoRedoManager, 'canUndo', () => hay);
    emitir('synth:undo');
    assert.deepEqual(dadas, []);
    hay = true;
    emitir('synth:undo');
    assert.deepEqual(dadas, ['orden/deshacer']);
  });

  it('«Hazlo por mí»: guarda con el nombre del tutorial, carga el último, y grabar o parar solo si hace falta', async () => {
    const hechos = [];
    const app = {
      patchBrowser: { guardarComo: async (n) => hechos.push(n), cargarElUltimo: async () => hechos.push('último') },
      _recordingEngine: { isRecording: false }
    };
    document.addEventListener('synth:toggleRecording', () => hechos.push('grabadora'));
    await darOrden(app, 'guardar', 'Mi sirena');
    await darOrden(app, 'cargar');
    await darOrden(app, 'parar');
    await darOrden(app, 'grabar');
    app._recordingEngine.isRecording = true;
    await darOrden(app, 'grabar');
    await darOrden(app, 'parar');
    assert.deepEqual(hechos, ['Mi sirena', 'último', 'grabadora', 'grabadora']);
  });

  it('señala su botón; escondido, el del menú; y con la ventana de los sonidos abierta, ninguno', () => {
    const se = new Set();
    for (const el of document.querySelectorAll('button')) el.getClientRects = () => ({ length: se.has(el) ? 1 : 0 });
    const [suyo, menu] = ['#btnPatches', '.mobile-quickbar__tab'].map(q => document.querySelector(q));
    se.add(menu);
    assert.equal(botonDe('guardar'), menu);
    se.add(suyo);
    assert.equal(botonDe('guardar'), suyo);
    const modal = document.body.appendChild(Object.assign(document.createElement('div'), { className: 'patch-browser-modal' }));
    modal.getClientRects = () => ({ length: 1 });
    assert.equal(botonDe('guardar'), null);
    for (const { boton } of Object.values(ORDENES)) assert.ok(document.querySelector(boton), boton);
  });

  it('el aro rodea un botón del programa, y se quita si deja de haberlo', () => {
    globalThis.requestAnimationFrame = () => 0;
    globalThis.cancelAnimationFrame = () => {};
    let boton = { getBoundingClientRect: () => ({ x: 100, y: 10, width: 40, height: 40 }) };
    const aro = new Aro();
    aro.senalar({ fuera: () => boton });
    assert.deepEqual([aro.fuera, aro.panel, aro.zona(), aro.el.hidden], [true, null, null, false]);
    boton = null;
    aro.colocar();
    assert.equal(aro.el.hidden, true);
    aro.senalar(null);
    assert.equal(aro.fuera, false);
    aro.quitar?.();
  });
});

describe('Tutoriales: ver de cerca un aparato', () => {
  const libre = { x: 0, y: 0, w: 1000, h: 600 };
  const zona = { x: 0, y: 0, w: 400, h: 100 };
  it('cuenta si llena buena parte de lo libre y está a la vista, aunque uno se pase', () => {
    assert.equal(seVeDeCerca({ x: 100, y: 200, w: 800, h: 200 }, libre), true);
    assert.equal(seVeDeCerca({ x: -500, y: 50, w: 2000, h: 500 }, libre), true, 'más cerca de la cuenta');
    assert.equal(seVeDeCerca({ x: 300, y: 250, w: 400, h: 100 }, libre), false, 'aún lejos');
    assert.equal(seVeDeCerca({ x: 700, y: 200, w: 800, h: 200 }, libre), false, 'se sale por un lado');
    assert.equal(seVeDeCerca({ x: 100, y: 550, w: 800, h: 200 }, libre), false, 'se sale por abajo');
  });

  it('y el botón de acercarse lo cumple, sea ancho o alto', () => {
    for (const z of [zona, { x: 0, y: 0, w: 60, h: 500 }]) {
      const k = ladoDeCerca(z, libre) / Math.min(z.w, z.h);
      const [w, h] = [z.w * k, z.h * k];
      assert.ok(w <= libre.w && h <= libre.h, 'cabe entero');
      assert.equal(seVeDeCerca({ x: (1000 - w) / 2, y: (600 - h) / 2, w, h }, libre), true);
    }
  });
});
