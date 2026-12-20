/**
 * Ajustes: el botón para escribir un correo, y la casilla de los reportes anónimos, que no sale
 * si la versión no tiene adónde enviarlos (Carlos, 20-dic-2026).
 */
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';

const dom = new JSDOM('<!DOCTYPE html><html><body></body></html>', { url: 'http://localhost/' });
const antes = {};
for (const k of ['window', 'document', 'CustomEvent', 'Event', 'HTMLElement', 'Element', 'Node', 'localStorage']) {
  antes[k] = Object.getOwnPropertyDescriptor(globalThis, k);
  Object.defineProperty(globalThis, k, { value: k === 'window' ? dom.window : dom.window[k], configurable: true, writable: true });
}

describe('Ajustes: escribir un correo, y los reportes', () => {
  let modal, i18n;
  before(async () => {
    const { SettingsModal } = await import('../../src/assets/js/ui/settingsModal.js');
    i18n = await import('../../src/assets/js/i18n/index.js');
    await i18n.setLocale('es');
    window.__synthBuildVersion = '1.2.3-prueba';
    modal = Object.create(SettingsModal.prototype);
  });
  after(() => {
    for (const [k, d] of Object.entries(antes)) d ? Object.defineProperty(globalThis, k, d) : delete globalThis[k];
  });

  it('el mensaje lleva la versión, la dirección se puede copiar y cambia de idioma', async () => {
    const seccion = modal._createAboutFeedbackSection('buzon@example.org');
    const enlace = seccion.querySelector('a');
    const url = new URL(enlace.href);
    assert.equal(url.protocol + url.pathname, 'mailto:buzon@example.org');
    assert.ok(url.searchParams.get('body').includes('1.2.3-prueba'));
    assert.equal(seccion.querySelector('.settings-about__direccion').textContent, 'buzon@example.org');
    await i18n.setLocale('cs');
    modal._pintarCorreo();
    assert.equal(enlace.textContent, 'Napsat e-mail');
    await i18n.setLocale('es');
  });

  it('sin dirección de envío, la casilla de los reportes no está', () => {
    const general = modal._createGeneralTabContent();
    assert.ok(general.children.length > 3);
    assert.equal(general.querySelector('#telemetryEnabledCheckbox'), null);
  });
});
