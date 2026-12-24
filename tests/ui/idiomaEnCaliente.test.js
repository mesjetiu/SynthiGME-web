/**
 * Cambiar de idioma con la aplicación abierta deja lo mismo que abrirla en ese idioma: ni
 * rótulos en el de antes, ni pestañas sin su icono.
 */
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';

const dom = new JSDOM('<!DOCTYPE html><html><body></body></html>', { url: 'http://localhost/' });
const antes = {};
const nuevos = { matchMedia: () => ({ matches: false, addEventListener() {} }) };
for (const k of ['window', 'document', 'CustomEvent', 'Event', 'HTMLElement', 'Element', 'Node', 'localStorage', 'matchMedia', 'getComputedStyle']) {
  antes[k] = Object.getOwnPropertyDescriptor(globalThis, k);
  const value = k === 'window' ? dom.window : nuevos[k] ?? dom.window[k];
  if (nuevos[k]) dom.window[k] = nuevos[k];
  Object.defineProperty(globalThis, k, { value, configurable: true, writable: true });
}

const PESTANAS = ['general', 'interface', 'audio', 'advanced', 'osc', 'midi', 'about'];

describe('Cambiar de idioma en caliente', () => {
  let SettingsModal, AudioSettingsModal, RecordingSettingsModal, RecordingEngine, i18n;
  before(async () => {
    ({ SettingsModal } = await import('../../src/assets/js/ui/settingsModal.js'));
    ({ AudioSettingsModal } = await import('../../src/assets/js/ui/audioSettingsModal.js'));
    ({ RecordingSettingsModal } = await import('../../src/assets/js/ui/recordingSettingsModal.js'));
    ({ RecordingEngine } = await import('../../src/assets/js/core/recordingEngine.js'));
    i18n = await import('../../src/assets/js/i18n/index.js');
    await i18n.loadLocale('de');
  });
  after(() => {
    for (const [k, d] of Object.entries(antes)) d ? Object.defineProperty(globalThis, k, d) : delete globalThis[k];
  });

  // Con Audio y Grabación, que montan lo suyo dentro de la pestaña Audio
  const montar = async () => {
    const modal = new SettingsModal({
      audioSettingsModal: new AudioSettingsModal({}),
      recordingSettingsModal: new RecordingSettingsModal({ recordingEngine: new RecordingEngine(null) })
    });
    for (const p of PESTANAS) modal._asegurarPestana(p);
    await new Promise(r => setTimeout(r, 5));
    modal._switchTab('interface');
    return modal;
  };

  for (const idioma of ['en', 'cs']) {
    it(`Ajustes, de español a ${idioma}: igual que abriéndolo en ese idioma`, async () => {
      await i18n.setLocale(idioma);
      const nuevo = await montar();
      const esperado = nuevo.modal.outerHTML;
      nuevo.destroy();

      await i18n.setLocale('es');
      const modal = await montar();
      assert.notEqual(modal.modal.outerHTML, esperado);
      await i18n.setLocale(idioma);
      const real = modal.modal.outerHTML;
      modal.destroy();
      assert.deepEqual(real.split('<').filter((l, i) => l !== esperado.split('<')[i]), []);
    });
  }

  it('rotular() vale también para los atributos', async () => {
    await i18n.setLocale('es');
    const boton = document.body.appendChild(document.createElement('button'));
    i18n.rotular(boton, 'settings.close', 'aria-label');
    assert.equal(boton.getAttribute('aria-label'), i18n.t('settings.close'));
    await i18n.setLocale('de');
    assert.equal(boton.getAttribute('aria-label'), i18n.t('settings.close'));
    assert.equal(boton.textContent, '');
  });

  it('el menú de colores de los pines, que se hace una sola vez', async () => {
    const { getPinColorMenu } = await import('../../src/assets/js/ui/pinColorMenu.js');
    const titulo = () => getPinColorMenu().element.querySelector('.pin-color-menu__title').textContent;
    await i18n.setLocale('es');
    assert.equal(titulo(), i18n.t('pinColor.title'));
    await i18n.setLocale('de');
    assert.equal(titulo(), i18n.t('pinColor.title'));
    assert.equal(document.querySelectorAll('.pin-color-menu').length, 1);
  });
});
