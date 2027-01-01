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
const { showPositionTooltip, showVoltageTooltip, showAudioTooltip, showDrawingTooltip } = await import('../../src/assets/js/utils/tooltipUtils.js');
const { STORAGE_KEYS: K } = await import('../../src/assets/js/utils/constants.js');
const { rotulosQuePide } = await import('../../src/assets/js/tutoriales/rotulos.js');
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

  describe('los rótulos de los mandos, quitados en Ajustes', () => {
    const CLAVES = [K.TOOLTIPS, K.TOOLTIP_SHOW_POSITION, K.TOOLTIP_SHOW_VOLTAGE, K.TOOLTIP_SHOW_AUDIO_VALUES, K.TOOLTIP_DRAWINGS, K.TOOLTIP_CABLES];
    const guardado = () => CLAVES.map(k => localStorage.getItem(k));
    const seVen = () => [showPositionTooltip(), showVoltageTooltip(), showAudioTooltip(), showDrawingTooltip()];
    /** Como quien toca el interruptor en Ajustes. */
    const tocar = (clave, key, value) => {
      localStorage.setItem(clave, String(value));
      document.dispatchEvent(new CustomEvent('synth:settingChanged', { detail: { key, value } }));
    };
    const NADA = [false, false, false, false];
    const LOS_SUYOS = [true, false, true, false];
    const empezar = async () => {
      abrir(app, ID);
      assert.deepEqual(seVen(), NADA, 'la portada no enciende nada');
      await pulsar(ui.empezar);
      assert.deepEqual(seVen(), LOS_SUYOS, 'la posición y los hercios, que los pide; los demás, no');
    };
    let antes;
    beforeEach(() => { localStorage.setItem(K.TOOLTIPS, 'false'); antes = guardado(); });

    const SALIDAS = {
      'dejándolo a medias': () => pulsar(ui.salir),
      'abriendo un sonido': async () => {
        const se = app.patchBrowser.antesDeCargar('Grillos');
        await respiro();
        document.querySelector('.confirm-dialog__btn--confirm').click();
        await se;
      },
      'pasando a otro': async () => {
        abrirMenu(app);
        [...document.querySelectorAll('button')].find(b => b.textContent.includes(es.tutoriales['el-ruido'].titulo)).click();
        await respiro();
        assert.deepEqual(seVen(), NADA);
        await pulsar(ui.ahoraNo);
      },
      'si falla al devolver lo que había': async () => {
        app._applyPatch = async () => { throw new Error('de prueba'); };
        await pulsar(ui.salir);
      }
    };
    for (const [como, salir] of Object.entries(SALIDAS)) {
      it(`se encienden los que pide y, ${como}, quedan como estaban, sin escribir en lo guardado`, async () => {
        await empezar();
        assert.deepEqual(guardado(), antes);
        await salir();
        assert.deepEqual(seVen(), NADA);
        assert.deepEqual(guardado(), antes);
      });
    }

    for (const [que, texto] of [['volviendo a lo de antes', ui.recuperar], ['quedándose con lo hecho', ui.quedarme]]) {
      it(`acabado, ${que}, igual`, async () => {
        await acabar();
        assert.deepEqual(seVen(), LOS_SUYOS);
        await pulsar(texto);
        assert.deepEqual([seVen(), guardado()], [NADA, antes]);
      });
    }

    it('si se toca el interruptor general, manda, y así se queda', async () => {
      await empezar();
      tocar(K.TOOLTIPS, 'tooltips', true);
      assert.deepEqual(seVen(), [true, true, true, true]);
      tocar(K.TOOLTIPS, 'tooltips', false);
      assert.deepEqual(seVen(), NADA);
      await pulsar(ui.salir);
      assert.deepEqual(seVen(), NADA);
    });

    it('si se toca uno suelto, manda en el suyo', async () => {
      localStorage.setItem(K.TOOLTIPS, 'true');
      for (const k of CLAVES.slice(1)) localStorage.setItem(k, 'false');
      await empezar();
      tocar(K.TOOLTIP_SHOW_POSITION, 'tooltipShowPosition', false);
      assert.deepEqual(seVen(), [false, false, true, false]);
      tocar(K.TOOLTIP_SHOW_VOLTAGE, 'tooltipShowVoltage', true);
      await pulsar(ui.salir);
      assert.deepEqual(seVen(), [false, true, false, false], 'lo tocado se queda');
    });

    it('con todo encendido no cambia nada', async () => {
      localStorage.setItem(K.TOOLTIPS, 'true');
      abrir(app, ID);
      await pulsar(ui.empezar);
      assert.deepEqual(seVen(), [true, true, true, true]);
      await pulsar(ui.salir);
      assert.deepEqual(seVen(), [true, true, true, true]);
    });

    it('qué pide cada uno sale de lo que dicen sus pasos', () => {
      const de = (id) => rotulosQuePide(tutorialDe(id), es.tutoriales[id]);
      assert.deepEqual(de('una-vuelta'), [], 'solo se mira');
      assert.deepEqual(de('el-ruido'), [K.TOOLTIP_SHOW_POSITION]);
      assert.deepEqual(de('hasta-donde-oyes'), [K.TOOLTIP_SHOW_POSITION, K.TOOLTIP_SHOW_AUDIO_VALUES]);
      assert.deepEqual(de('octava-afinada'), [K.TOOLTIP_SHOW_POSITION, K.TOOLTIP_SHOW_VOLTAGE]);
    });
  });
});
