/** Ajustes → MIDI: «Borrar todas» pregunta y borra; antes daba una excepción y no hacía nada. */
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';

const dom = new JSDOM('<!DOCTYPE html><html><body></body></html>', { url: 'http://localhost/', pretendToBeVisual: true });
const antes = {};
for (const k of ['window', 'document', 'CustomEvent', 'Event', 'HTMLElement', 'Element', 'Node', 'localStorage', 'requestAnimationFrame']) {
  antes[k] = Object.getOwnPropertyDescriptor(globalThis, k);
  Object.defineProperty(globalThis, k, { value: k === 'window' ? dom.window : dom.window[k], configurable: true, writable: true });
}
const espera = () => new Promise(r => setTimeout(r, 0));

describe('Ajustes → MIDI: borrar todas las asignaciones', () => {
  let seccion, gestor, i18n, borrado = 0, borrar;
  before(async () => {
    const { SettingsModal } = await import('../../src/assets/js/ui/settingsModal.js');
    ({ midiLearnManager: gestor } = await import('../../src/assets/js/midi/midiLearnManager.js'));
    i18n = await import('../../src/assets/js/i18n/index.js');
    await i18n.loadLocale('es');
    Object.defineProperty(gestor, 'mappingCount', { get: () => 2, configurable: true });
    borrar = gestor.clearAllMappings;
    gestor.clearAllMappings = () => { borrado++; };
    seccion = Object.create(SettingsModal.prototype)._createMIDIActionsSection();
    document.body.appendChild(seccion);
  });
  after(() => {
    delete gestor.mappingCount;
    gestor.clearAllMappings = borrar;
    for (const [k, d] of Object.entries(antes)) d ? Object.defineProperty(globalThis, k, d) : delete globalThis[k];
  });

  const pulsar = async (respuesta) => {
    [...seccion.querySelectorAll('button')].at(-1).click();
    await espera();
    const dialogo = document.querySelector('.confirm-dialog-overlay--visible');
    assert.ok(dialogo, 'no pregunta');
    assert.equal(dialogo.querySelector('h2').textContent, i18n.t('settings.midi.clearConfirm'));
    dialogo.querySelector(`.confirm-dialog__btn--${respuesta}`).click();
    await espera();
  };

  it('si se dice que no, no borra', async () => {
    await pulsar('cancel');
    assert.equal(borrado, 0);
  });

  it('si se dice que sí, borra', async () => {
    await pulsar('confirm');
    assert.equal(borrado, 1);
  });
});
