/** Barra rápida: se esconde y vuelve, y su botón de silencio flotante dice lo que hay. */
import { it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';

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

it('Escape cierra el menú de paneles', () => {
  const boton = document.getElementById('btnPip');
  boton.click();
  assert.equal(boton.getAttribute('aria-expanded'), 'true');
  document.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Escape' }));
  assert.equal(boton.getAttribute('aria-expanded'), 'false');
});

it('«Aprender» está a la vista de todos, sin pedirlo en la dirección, y abre los tutoriales', () => {
  const boton = document.querySelector('#mobileQuickbar .mobile-quickbar__group #btnAprender');
  assert.equal(boton.hidden, false);
  let pedidos = 0;
  document.addEventListener('synth:aprender', () => pedidos++, { once: true });
  boton.click();
  assert.equal(pedidos, 1);
});

it('en otro idioma, el botón avisa de que los tutoriales están en español', async () => {
  const boton = document.getElementById('btnAprender');
  assert.equal(boton.getAttribute('aria-label'), 'Aprender: tutoriales paso a paso');
  await i18n.setLocale('en', false);
  assert.match(boton.getAttribute('aria-label'), /Learn.*in Spanish/);
  await i18n.setLocale('es', false);
});
