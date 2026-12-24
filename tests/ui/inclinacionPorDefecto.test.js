/**
 * Ajustes: la inclinación del pupitre se puede cambiar, pero la de por defecto
 * está siempre indicada al lado (Carlos, 19-dic-2026), también después de
 * moverla.
 */
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';

const dom = new JSDOM('<!DOCTYPE html><html><body></body></html>', { url: 'http://localhost/', pretendToBeVisual: true });
const antes = {};
for (const k of ['window', 'document', 'CustomEvent', 'Event', 'HTMLElement', 'Element', 'Node', 'localStorage', 'requestAnimationFrame']) {
  antes[k] = Object.getOwnPropertyDescriptor(globalThis, k);
  Object.defineProperty(globalThis, k, { value: k === 'window' ? dom.window : dom.window[k], configurable: true, writable: true });
}

describe('Ajustes: la inclinación del pupitre por defecto, a la vista', () => {
  let SettingsModal, i18n, PROPORCIONES_MUEBLE;
  before(async () => {
    ({ SettingsModal } = await import('../../src/assets/js/ui/settingsModal.js'));
    i18n = await import('../../src/assets/js/i18n/index.js');
    ({ PROPORCIONES_MUEBLE } = await import('../../src/assets/js/utils/muebleProporciones.js'));
    await i18n.setLocale('es');
  });
  after(() => {
    for (const [k, d] of Object.entries(antes)) d ? Object.defineProperty(globalThis, k, d) : delete globalThis[k];
  });

  it('sale al lado del deslizador y no cambia al moverlo', async () => {
    const modal = new SettingsModal();
    modal.open('interface');
    const fila = modal.modal.querySelector('#inclinacionPupitre').closest('.settings-row');
    const rango = fila.querySelector('input');
    const defecto = `${PROPORCIONES_MUEBLE.inclinacion.porDefecto}°`;
    assert.equal(rango.value, String(PROPORCIONES_MUEBLE.inclinacion.porDefecto));
    assert.equal(fila.querySelector('.settings-row__detail').textContent, `Por defecto, ${defecto}`);
    rango.value = '62';
    rango.dispatchEvent(new dom.window.Event('input'));
    rango.dispatchEvent(new dom.window.Event('change'));
    await new Promise(r => setTimeout(r, 0));
    assert.equal(fila.querySelector('output').textContent, '62°');
    assert.equal(fila.querySelector('.settings-row__detail').textContent, `Por defecto, ${defecto}`);
  });
});
