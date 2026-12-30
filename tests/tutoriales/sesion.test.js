/**
 * Un tutorial en marcha y lo que se le cruza: acabarlo empezando otro desde el menú, abrir un sonido al final, o una sesión
 * sonando. En una página de jsdom y con un Synthi de mentira. Con el de verdad: design/tutoriales/interrumpir.mjs.
 */
import { describe, it, before, beforeEach, afterEach, after } from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';

const dom = new JSDOM('<!doctype html><body>', { url: 'http://localhost/', pretendToBeVisual: true });
const { window } = dom;
window.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} });
Object.assign(globalThis, { window, document: window.document, matchMedia: window.matchMedia });
for (const k of ['CustomEvent', 'Event', 'HTMLElement', 'Element', 'Node', 'MutationObserver']) globalThis[k] = window[k];
for (const k of ['requestAnimationFrame', 'cancelAnimationFrame', 'getComputedStyle']) globalThis[k] = window[k].bind(window);
globalThis.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };

const { synthiDeFabrica } = await import('./comun.js');
const { abrir, abrirMenu } = await import('../../src/assets/js/tutoriales/index.js');
const { leerCopia, progresoDe } = await import('../../src/assets/js/tutoriales/memoria.js');
const { tutorialDe } = await import('../../src/assets/js/tutoriales/catalogo.js');
const { Metas, metasDe } = await import('../../src/assets/js/tutoriales/metas.js');
const { default: es } = await import('../../src/assets/js/tutoriales/textos/es.js');
const { undoRedoManager } = await import('../../src/assets/js/state/undoRedoManager.js');

await (await import('../../src/assets/js/i18n/index.js')).setLocale('es', false);

const { ui } = es;
const ID = 'primer-sonido';
const respiro = () => new Promise(r => setTimeout(r, 30));

describe('Un tutorial en marcha, y lo que se le cruza', () => {
  let app, mandos, s, mano, parado;
  const boton = (texto) => [...document.querySelectorAll('.tutorial-tarjeta button')].find(b => b.textContent.trim() === texto);
  const pulsar = async (texto) => { assert.ok(boton(texto), `no está «${texto}»: ${document.querySelector('.tutorial-tarjeta')?.textContent}`); boton(texto).click(); await respiro(); };
  const leer = () => JSON.stringify(app._serializeCurrentState().modules);
  const acabar = async () => {
    abrir(app, ID);
    await pulsar(ui.empezar);
    for (const paso of tutorialDe(ID).pasos) {
      for (const m of metasDe(paso)) mano.hacer(m);
      document.dispatchEvent(new CustomEvent('synth:userInteraction'));
      await pulsar(ui.siguiente);
    }
  };

  before(() => { window.__synthAnimateToPanel = () => {}; });
  beforeEach(() => {
    window.localStorage.clear();
    localStorage.clear();
    s = synthiDeFabrica();
    ({ app, mandos } = s);
    // Los mandos de mentira no están en ninguna página: que al menos digan en qué panel
    const panel = document.createElement('div');
    panel.className = 'panel';
    panel.id = 'panel-3';
    document.body.append(panel);
    for (const m of mandos.values()) { const el = m.el(); if (el) Object.assign(el, { closest: () => panel, getBoundingClientRect: () => panel.getBoundingClientRect() }); }
    for (const m of [app.largeMatrixAudio, app.largeMatrixControl]) m.celdaEnPanel = () => ({ x: 0, y: 0, w: 9, h: 9 });
    parado = 0;
    Object.assign(app, {
      _estadoDeFabrica: s.fabrica, _serializeCurrentState: s.leer, _applyPatch: (e) => s.poner({ marcha: app._sequencerModule.marcha, ...e }),
      ensureAudio: async () => {}, engine: { dspEnabled: true, audioCtx: { state: 'running' } }, patchBrowser: {},
      sesiones: { reproductor: { parar() { parado++; } } }
    });
    undoRedoManager.init?.(() => app._serializeCurrentState(), async () => {});
    mano = new Metas(app, s.vista);
    mandos.get('osc/3/frequency').poner(3.3);
  });
  after(() => window.close());
  afterEach(() => { mano.quitar(); document.querySelector('.panel').remove(); });

  it('acabado, empezar otro desde el menú lo da por hecho, y no por dejado a medias', async () => {
    const suyo = leer();
    await acabar();
    assert.ok(boton(ui.recuperar), 'no ha acabado');
    abrirMenu(app);
    const otro = es.tutoriales['el-ruido'].titulo;
    [...document.querySelectorAll('button')].find(b => b.textContent.includes(otro)).click();
    await respiro();
    assert.ok(document.querySelector('.tutorial-tarjeta').textContent.includes(otro));
    const { hecho, paso } = progresoDe(ID);
    assert.deepEqual([!!hecho, paso], [true, undefined]);
    assert.deepEqual([leer(), leerCopia()], [suyo, null]);
    await pulsar(ui.ahoraNo);
  });

  it('acabado, abrir un sonido lo da por hecho', async () => {
    await acabar();
    const se = app.patchBrowser.antesDeCargar('Grillos');
    await respiro();
    document.querySelector('.confirm-dialog__btn--confirm').click();
    assert.equal(await se, true);
    const { hecho, paso } = progresoDe(ID);
    assert.deepEqual([!!hecho, paso], [true, undefined]);
  });

  it('a medias, abrir un sonido o empezar otro deja apuntado por dónde se iba', async () => {
    abrir(app, ID);
    await pulsar(ui.empezar);
    const se = app.patchBrowser.antesDeCargar('Grillos');
    await respiro();
    document.querySelector('.confirm-dialog__btn--confirm').click();
    assert.equal(await se, true);
    assert.equal(progresoDe(ID).paso, tutorialDe(ID).pasos[0].id);
  });

  it('al empezar se para la sesión que esté sonando: seguiría moviendo los mandos', async () => {
    abrir(app, ID);
    assert.equal(parado, 0, 'leer la portada no toca nada');
    await pulsar(ui.empezar);
    assert.equal(parado, 1);
    await pulsar(ui.salir);
  });
});
