/**
 * Las clavijas con su etiqueta (ui/regletaClavijas.js), la caja de conexiones (ui/cajaDeConexiones.js) y lo que las une
 * (ui/regleta.js). Los gestos de verdad, con ratón y con dedo, los prueba design/regleta/probar_conexiones.mjs.
 */
import { afterEach, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';

const dom = new JSDOM('<!DOCTYPE html><html lang="es"><body></body></html>', { url: 'https://ejemplo.test/' });
globalThis.window = dom.window;
for (const k of ['document', 'CustomEvent', 'localStorage', 'MutationObserver', 'HTMLElement', 'Option', 'Node', 'getComputedStyle']) globalThis[k] = dom.window[k];
globalThis.CSS = { escape: String };
globalThis.requestAnimationFrame = dom.window.requestAnimationFrame = () => 0;
globalThis.cancelAnimationFrame = dom.window.cancelAnimationFrame = () => {};
dom.window.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} });
const { setLocale } = await import('../../src/assets/js/i18n/index.js');
const { AudioSettingsModal } = await import('../../src/assets/js/ui/audioSettingsModal.js');
const { UndoRedoManager } = await import('../../src/assets/js/state/undoRedoManager.js');
const { sitioDeLaCaja, trazoDeCable } = await import('../../src/assets/js/ui/cajaDeConexiones.js');
const { enchufeEn, iniciarRegleta } = await import('../../src/assets/js/ui/regleta.js');
const { showContextMenu } = await import('../../src/assets/js/ui/contextMenuManager.js');
const { ENCHUFES, enchufeDe } = await import('../../src/assets/js/regleta/enchufes.js');

const $ = (s) => document.querySelector(s);
const un = (id) => $(`[data-enchufe="${id}"]`);
const espera = (ms = 5) => new Promise(ok => setTimeout(ok, ms));

let app, abiertos;
beforeEach(async () => {
  await setLocale('es');
  localStorage.clear();
  document.body.innerHTML = ['a', 'b', 'c'].map(x => `<div class="panel" id="panel-${x}"></div>`).join('');
  abiertos = [];
  const historial = new UndoRedoManager();
  historial.init(() => ({}), () => {});
  app = {
    engine: {},
    audioSettingsModal: new AudioSettingsModal({ historial }),
    settingsModal: { open: (...a) => abiertos.push(a) }
  };
  app.audioSettingsModal.refreshDevices = async () => {};
  app.audioSettingsModal.updatePhysicalChannels(2, ['L', 'R']);
  app.regleta = iniciarRegleta(app);
});

afterEach(() => app.regleta.caja.cerrar());

describe('Las clavijas', () => {
  it('un botón por enchufe, en su celda, que dice con palabras a dónde va', () => {
    assert.equal(document.querySelectorAll('.regleta-enchufe').length, ENCHUFES.length);
    for (const { id, panel, caja } of ENCHUFES) {
      const boton = un(id);
      assert.equal(boton.parentElement.id, panel);
      assert.deepEqual([boton.style.left, boton.style.width], [`${caja.x}px`, `${caja.ancho}px`]);
    }
    assert.match(un('pan-1').getAttribute('aria-label'), /^Pan 1-4 L.*izquierdo/i);
  });

  it('lleva clavija y etiqueta el que va a algún sitio, y ninguno más', async () => {
    const con = () => ENCHUFES.filter(({ id }) => !un(id).querySelector('.regleta-clavija').hidden).map(e => e.id);
    const antes = con();
    assert.ok(antes.includes('pan-1') && !antes.includes('out-3'), String(antes));
    app.regleta.conexiones.unir(enchufeDe('out-3'), '1');
    await espera();
    assert.deepEqual(con().filter(id => !antes.includes(id)), ['out-3']);
    assert.ok(un('out-3').querySelector('.regleta-cinta svg'), 'con lo que pone');
    assert.ok(un('out-3').classList.contains('esta-puesto'));
    app.regleta.conexiones.quitar(enchufeDe('out-3'), '1');
    await espera();
    assert.deepEqual(con(), antes);
  });

  it('lo que se cambia en la tabla de Ajustes se ve en la regleta', async () => {
    app.audioSettingsModal.ponerCruce('outputRouting', 4, 0, true);
    await espera();
    assert.equal(un('out-5').querySelector('.regleta-clavija').hidden, false);
  });

  it('la luz se pone y se quita entera', () => {
    const e = enchufeDe('pan-1');
    app.regleta.clavijas.ponerLuz(e, 3);
    const piloto = un('pan-1').querySelector('.regleta-piloto');
    assert.equal(piloto.className, 'regleta-piloto esta-viva nivel-3');
    app.regleta.clavijas.ponerLuz(e, 0);
    assert.equal(piloto.className, 'regleta-piloto');
  });

  it('de lejos, el toque se lleva al enchufe que hay debajo', () => {
    const { x, y, ancho, alto } = enchufeDe('in-4').caja;
    // La placa, a la mitad y desplazada
    const proyectar = () => ({ de: (c) => [[c.x, c.y], [c.x + c.w, c.y], [c.x + c.w, c.y + c.h], [c.x, c.y + c.h]].map(([a, b]) => ({ x: 100 + a / 2, y: 50 + b / 2 })) });
    assert.equal(enchufeEn('panel-c', 100 + (x + ancho / 2) / 2, 50 + (y + alto / 2) / 2, proyectar).id, 'in-4');
    assert.equal(enchufeEn('panel-c', 0, 0, proyectar), null);
    assert.equal(enchufeEn('panel-c', 0, 0, () => null), null);
  });
});

describe('La caja de conexiones', () => {
  const abrir = (id) => { app.regleta.caja.abrir(enchufeDe(id), un(id)); };
  const sitio = (id) => $(`.conexiones-caja [data-sitio="${id}"]`);

  it('tocar un enchufe la abre, y volver a tocarlo la cierra', () => {
    un('out-3').click();
    assert.equal($('.conexiones-caja__titulo').textContent, 'Out 3');
    un('out-3').click();
    assert.equal($('.conexiones-caja'), null);
  });

  it('tocar un sitio une, y volver a tocarlo quita; la tabla dice lo mismo', async () => {
    abrir('out-3');
    sitio('1').click();
    await espera();
    assert.equal(app.audioSettingsModal.outputRouting[2][1], true);
    assert.equal(sitio('1').getAttribute('aria-pressed'), 'true');
    sitio('1').click();
    await espera();
    assert.equal(sitio('1').getAttribute('aria-pressed'), 'false');
  });

  it('«Desconectar» y «Dejar como de serie»', async () => {
    abrir('pan-1');
    const de = app.regleta.conexiones.unidos(enchufeDe('pan-1')).map(s => s.id);
    const [desconectar, deSerie] = document.querySelectorAll('.conexiones-caja__pie button');
    desconectar.click();
    assert.deepEqual(app.regleta.conexiones.unidos(enchufeDe('pan-1')), []);
    deSerie.click();
    assert.deepEqual(app.regleta.conexiones.unidos(enchufeDe('pan-1')).map(s => s.id), de);
  });

  it('«Ver en Ajustes» va a la tabla que toca', () => {
    abrir('pan-1');
    document.querySelectorAll('.conexiones-caja__pie button')[2].click();
    abrir('in-1');
    document.querySelectorAll('.conexiones-caja__pie button')[2].click();
    assert.deepEqual(abiertos, [['audio', 'conexiones-salida'], ['audio', 'conexiones-entrada']]);
    assert.equal(app.regleta.caja.abierta, false);
  });

  it('en MIC AMP se elige a qué entrada va', () => {
    abrir('mic-2');
    const lista = $('#conexiones-destino');
    assert.equal(lista.options.length, 8);
    assert.equal(lista.value, '1');
    lista.value = '5';
    lista.dispatchEvent(new dom.window.Event('change', { bubbles: true }));
    assert.equal(app.audioSettingsModal.micDestinos[1], 5);
  });

  it('al desplazar la lista, o al cambiar algo con ella desplazada, no vuelve arriba', () => {
    abrir('out-3');
    const { caja, lista } = app.regleta.caja;
    // Como un navegador: sin alto máximo cabe todo, y la lista se va arriba
    let arriba = 40;
    Object.defineProperty(lista, 'scrollTop', { configurable: true, get: () => arriba, set: (v) => { arriba = v; } });
    const medir = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(caja.style), 'maxHeight');
    let sueltas = 0;
    Object.defineProperty(caja.style, 'maxHeight', { configurable: true, get: () => '', set: (v) => { if (v === '') { sueltas++; arriba = 0; } medir?.set?.call(caja.style, v); } });
    lista.dispatchEvent(new window.Event('scroll'));
    assert.deepEqual([sueltas, arriba], [0, 40], 'desplazarla no la vuelve a medir');
    app.regleta.caja.pintar();
    assert.ok(sueltas > 0);
    assert.equal(arriba, 40, 'y al volver a medirla se queda donde estaba');
  });

  it('Escape la cierra, y nada queda escuchando', async () => {
    abrir('out-3');
    window.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key: 'Escape' }));
    assert.equal(app.regleta.caja.abierta, false);
    app.regleta.conexiones.unir(enchufeDe('out-3'), '0');
    await espera();
    assert.equal($('.conexiones-caja'), null);
  });
});

describe('El menú contextual de un enchufe', () => {
  const opciones = (id) => {
    showContextMenu({ x: 5, y: 5, panelId: enchufeDe(id).panel, isPipped: false, target: un(id).firstChild, onDetach() {} });
    return [...document.querySelectorAll('.pip-context-menu__item')];
  };
  it('desconecta, deja como de serie y va a Ajustes', () => {
    opciones('pan-1').find(o => /Desconectar/.test(o.textContent)).click();
    assert.deepEqual(app.regleta.conexiones.unidos(enchufeDe('pan-1')), []);
    opciones('pan-1').find(o => /de serie/.test(o.textContent)).click();
    assert.ok(app.regleta.conexiones.unidos(enchufeDe('pan-1')).length);
    opciones('in-1').find(o => /Ajustes/.test(o.textContent)).click();
    assert.deepEqual(abiertos.at(-1), ['audio', 'conexiones-entrada']);
  });
  it('uno vacío no se puede desconectar', () => {
    assert.ok(!opciones('out-3').some(o => /Desconectar/.test(o.textContent)));
  });
});

describe('Dónde se pone la caja', () => {
  const caja = { ancho: 340, alto: 300 };
  const dentro = (s, ventana, alto = caja.alto) => {
    assert.ok(s.x >= 0 && s.x + s.ancho <= ventana.ancho, `a lo ancho: ${JSON.stringify(s)}`);
    assert.ok(s.y >= 0 && s.y + Math.min(alto, s.maximo) <= ventana.alto, `a lo alto: ${JSON.stringify(s)}`);
  };
  it('debajo de la placa si cabe, sin tapar la etiqueta', () => {
    const v = { ancho: 1280, alto: 800 };
    const s = sitioDeLaCaja({ x: 300, y: 200, r: 30, bajo: 320 }, caja, v);
    assert.ok(s.y >= 320);
    dentro(s, v);
  });
  it('encima, si debajo no hay sitio', () => {
    const v = { ancho: 1280, alto: 800 };
    const s = sitioDeLaCaja({ x: 1270, y: 700, r: 30, bajo: 780 }, caja, v);
    assert.ok(s.y + caja.alto <= 670);
    dentro(s, v);
  });
  it('siempre dentro de la ventana, esté donde esté el enchufe y sea como sea la pantalla', () => {
    for (const v of [{ ancho: 1280, alto: 800 }, { ancho: 360, alto: 780 }, { ancho: 780, alto: 360 }]) {
      for (let x = -200; x < v.ancho + 200; x += 90) for (let y = -200; y < v.alto + 200; y += 90) {
        for (const alto of [160, 300, 900]) dentro(sitioDeLaCaja({ x, y, r: 25, bajo: y + 70 }, { ancho: 340, alto }, v), v, alto);
      }
    }
  });
  it('el cable va de un sitio al otro', () => {
    assert.match(trazoDeCable({ x: 1, y: 2 }, { x: 30, y: 90 }), /^M1 2C.* 30 90$/);
    assert.match(trazoDeCable({ x: 1, y: 200 }, { x: 30, y: 9 }), /^M1 200C.* 30 9$/);
  });
});
