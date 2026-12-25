/** Barra rápida: se esconde y vuelve, y su botón de silencio flotante dice lo que hay. */
import { it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { readFile } from 'node:fs/promises';

const { window } = new JSDOM('<!DOCTYPE html><html><body></body></html>', { url: 'https://ejemplo.test/' });
const { document } = window;
const claves = {
  window, document, localStorage: window.localStorage, CustomEvent: window.CustomEvent, Event: window.Event,
  HTMLElement: window.HTMLElement, navigator: window.navigator, requestAnimationFrame: f => f()
};
const antes = {};
let i18n;
before(async () => {
  for (const k in claves) {
    antes[k] = Object.getOwnPropertyDescriptor(globalThis, k);
    Object.defineProperty(globalThis, k, { value: claves[k], configurable: true, writable: true });
  }
  i18n = await import('../../src/assets/js/i18n/index.js');
  await i18n.loadLocale('es');
  const { setupMobileQuickActionsBar } = await import('../../src/assets/js/ui/quickbar.js');
  setupMobileQuickActionsBar();
});
after(() => { for (const k in antes) antes[k] ? Object.defineProperty(globalThis, k, antes[k]) : delete globalThis[k]; });

const lanzar = (tipo, detail) => document.dispatchEvent(new window.CustomEvent(tipo, { detail }));

it('sin decir si se ve o no, alterna', () => {
  const barra = document.getElementById('mobileQuickbar');
  lanzar('synth:toggleQuickbar');
  assert.equal(barra.style.display, 'none');
  lanzar('synth:toggleQuickbar');
  assert.equal(barra.style.display, '');
});

it('el silencio flotante cambia también su etiqueta', () => {
  lanzar('synth:toggleQuickbar', { visible: false });
  const flotante = document.getElementById('floatingMuteBtn');
  assert.equal(flotante.getAttribute('aria-label'), i18n.t('quickbar.mute'));
  lanzar('synth:muteChanged', { muted: true });
  assert.equal(flotante.getAttribute('aria-label'), i18n.t('quickbar.unmute'));
  lanzar('synth:toggleQuickbar', { visible: true });
});

const $ = (s) => document.querySelector(s);
const pulsar = (s) => $(s).click();
const abierto = () => $('.mobile-quickbar__tab').getAttribute('aria-expanded') === 'true';
const abrir = () => { if (!abierto()) pulsar('.mobile-quickbar__tab'); };
const cerrar = () => { if (abierto()) pulsar('.mobile-quickbar__tab'); };
const escape = () => document.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));

it('siempre a la vista, cuatro botones y no más; lo demás, en el panel y con su nombre escrito', () => {
  assert.deepEqual([...document.querySelectorAll('.mobile-quickbar__fixed > button')].map(b => b.id || b.className),
    ['btnUndo', 'btnRedo', 'btnGlobalMute', 'mobile-quickbar__tab']);
  const opciones = [...document.querySelectorAll('#quickPanel .quick-panel__opcion')];
  assert.ok(opciones.length >= 12);
  for (const o of opciones) assert.ok(o.querySelector('.quick-panel__nombre').textContent.trim(), `${o.id} sin nombre`);
  for (const g of document.querySelectorAll('.quick-panel__grupo')) {
    assert.ok(g.querySelector('.quick-panel__titulo').textContent.trim());
    // «Tu sonido» y «En pantalla» ocupan la altura de otros dos grupos: ahí caben cuatro sin que el menú crezca
    const tope = g.matches('.quick-panel__grupo--sonido, .quick-panel__grupo--pantalla') ? 4 : 3;
    assert.ok(g.querySelectorAll('button').length <= tope, 'demasiado en un grupo: ya no es rápido');
  }
});

it('deshacer y rehacer solo están cuando hay algo que deshacer o rehacer', async () => {
  const { undoRedoManager } = await import('../../src/assets/js/state/undoRedoManager.js');
  const ver = () => ['#btnUndo', '#btnRedo'].map(b => ($(b).hidden ? 'no está' : $(b).disabled ? 'apagado' : 'vale'));
  assert.deepEqual(ver(), ['no está', 'no está']);
  const avisar = (...a) => undoRedoManager._listeners.forEach(f => f(...a));
  avisar(true, false);
  assert.deepEqual(ver(), ['vale', 'apagado']);
  avisar(false, true);
  assert.deepEqual(ver(), ['apagado', 'vale']);
  avisar(false, false);
  assert.deepEqual(ver(), ['no está', 'no está']);
});

it('Escape, y «atrás», vuelven de los paneles flotantes y después cierran el panel', async () => {
  const { cerrarElDeEncima } = await import('../../src/assets/js/ui/dialogos.js');
  for (const salir of [escape, cerrarElDeEncima]) {
    abrir();
    pulsar('#btnPip');
    assert.equal($('#btnPip').getAttribute('aria-expanded'), 'true');
    salir();
    assert.equal($('#btnPip').getAttribute('aria-expanded'), 'false');
    assert.ok(abierto());
    salir();
    assert.ok(!abierto());
  }
});

it('se cierra al tocar fuera, y ese toque no llega a lo que hay debajo', () => {
  abrir();
  let abajo = 0;
  document.body.addEventListener('pointerdown', () => abajo++, { once: true });
  $('#mobileQuickbar').click(); // el velo es de la propia barra
  assert.ok(!abierto());
  assert.equal(abajo, 0);
});

it('elegir algo cierra el panel; fijar la vista no, que se ve al momento', async () => {
  const { setModoTrabajo } = await import('../../src/assets/js/utils/muebleState.js');
  for (const [boton, suceso] of [['#btnPatches', 'synth:togglePatches'], ['#btnRecord', 'synth:toggleRecording'],
    ['#btnSala', 'sala:abrir'], ['#btnGeneralSettings', 'synth:toggleSettings'], ['#btnAprender', 'synth:aprender']]) {
    abrir();
    let pedidos = 0;
    document.addEventListener(suceso, () => pedidos++, { once: true });
    pulsar(boton);
    assert.equal(pedidos, 1, boton);
    assert.ok(!abierto(), boton);
  }
  window.__synthNavLocks = { panLocked: false, zoomLocked: false }; // lo pone la navegación
  setModoTrabajo('zoom');
  lanzar('synth:bloqueoVistaChange');
  abrir();
  pulsar('#btnLockPan');
  assert.equal($('#btnLockPan').getAttribute('aria-pressed'), 'true');
  assert.ok(abierto());
  pulsar('#btnLockPan');
  cerrar();
});

it('grabando, la opción es la de parar, también al cambiar de idioma', async () => {
  const nombre = () => $('#btnRecord .quick-panel__nombre').textContent;
  assert.equal(nombre(), 'Grabar');
  lanzar('synth:recordingChanged', { recording: true });
  assert.equal(nombre(), 'Parar de grabar');
  await i18n.setLocale('en', false);
  assert.equal(nombre(), 'Stop recording');
  await i18n.setLocale('es', false);
  lanzar('synth:recordingChanged', { recording: false });
  assert.equal(nombre(), 'Grabar');
});

it('enseña el atajo que haya puesto, no el de fábrica', async () => {
  const { keyboardShortcuts } = await import('../../src/assets/js/ui/keyboardShortcuts.js');
  const tecla = () => $('#btnPatches .quick-panel__tecla').textContent;
  assert.equal(tecla(), 'P');
  keyboardShortcuts.set('patches', { key: 'q', shift: false, ctrl: false, alt: false });
  assert.equal(tecla(), 'Q');
  keyboardShortcuts.resetToDefaults();
  assert.equal(tecla(), 'P');
});

it('un fallo de la sala se ve en ☰ sin abrir el panel', () => {
  const punto = $('.mobile-quickbar__tab .quickbar-update-badge');
  assert.equal(punto.hidden, true);
  lanzar('sala:estado', { estado: 'dentro', sala: 'coro', n: 2, aviso: 'red' });
  assert.equal(punto.hidden, false);
  assert.equal($('#btnSala .quick-panel__detalle').textContent, 'coro');
  lanzar('sala:estado', { estado: 'fuera' });
  assert.equal(punto.hidden, true);
  assert.equal($('#btnSala .quick-panel__detalle').textContent, 'Tocar juntos');
});

it('«Aprender» es el primero y está para todos, y en otro idioma avisa de que es en español', async () => {
  const boton = $('#quickPanel button');
  assert.equal(boton.id, 'btnAprender');
  assert.equal(boton.hidden, false);
  assert.match(boton.textContent, /Aprender\s*Tutoriales paso a paso/);
  await i18n.setLocale('en', false);
  assert.match(boton.textContent, /Learn.*in Spanish/);
  await i18n.setLocale('es', false);
});

// Aquí no hay navegador que mida: lo que cabe en cada idioma lo dice design/menu-rapido/idiomas.mjs. Esto avisa de que la letra
// apretada del móvil tumbado no está de adorno: sin ella, ☰ no se ve entero en inglés, francés, alemán, portugués ni checo
it('con el móvil tumbado, ☰ va más apretado, para que quepa en los siete idiomas', async () => {
  const css = await readFile(new URL('../../src/assets/css/main.css', import.meta.url), 'utf8');
  const tumbado = css.split('@media (min-width: 660px) and (max-height: 400px) {').find((t, i) => i && t.includes('.quick-panel__inicio')).split('\n}\n')[0];
  const px = (regla, que) => parseFloat(tumbado.match(new RegExp(`\\${regla} \\{[^}]*\\b${que}: ([\\d.]+)`))?.[1] ?? Infinity);
  assert.ok(px('.quick-panel', 'font-size') <= 14, 'la letra');
  assert.ok(px('.quick-panel__detalle', 'font-size') <= 0.78, 'la de los detalles');
  assert.ok(px('.quick-panel__opcion', 'gap') <= 7, 'el aire entre el icono y el rótulo');
});
