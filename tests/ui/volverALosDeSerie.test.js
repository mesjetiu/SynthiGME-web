// Ajustes → «Volver a los de serie»: lo asignado a mano (MIDI y atajos) se queda.
import { it } from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import '../mocks/localStorage.mock.js';

const dom = new JSDOM('<!DOCTYPE html><html><body></body></html>');
Object.assign(global, { window: dom.window, document: dom.window.document, HTMLElement: dom.window.HTMLElement, CustomEvent: dom.window.CustomEvent });
const { SettingsModal } = await import('../../src/assets/js/ui/settingsModal.js');
const { ConfirmDialog } = await import('../../src/assets/js/ui/confirmDialog.js');
const { sessionManager } = await import('../../src/assets/js/state/sessionManager.js');
const { STORAGE_KEYS: K } = await import('../../src/assets/js/utils/constants.js');

it('«Volver a los de serie» borra los ajustes y deja las asignaciones MIDI, los atajos y lo que no es suyo', async () => {
  localStorage.clear();
  for (const clave of [K.LANGUAGE, K.LAST_STATE, K.MIDI_ENABLED, K.MIDI_MAPPINGS, K.KEYBOARD_SHORTCUTS, 'synthigme:keyboardTouchMode', 'de-otro']) localStorage.setItem(clave, 'x');
  let recargas = 0;
  sessionManager.setSerializeCallback(() => ({ modules: {} }));
  sessionManager.markDirty();
  global.window = { location: { reload: () => recargas++ } };
  const responder = async (confirmed) => {
    ConfirmDialog.show = async () => ({ confirmed });
    await SettingsModal.prototype._handleReset.call({});
    return Object.keys(Object.fromEntries(Array.from({ length: localStorage.length }, (_, i) => [localStorage.key(i), 1]))).sort();
  };
  assert.equal((await responder(false)).length, 7);
  assert.deepEqual([await responder(true), recargas], [[K.MIDI_MAPPINGS, K.KEYBOARD_SHORTCUTS, 'de-otro'].sort(), 1]);
  // Al recargar se guarda lo que hubiera: tras borrarlo, nada
  sessionManager.saveOnExit();
  assert.equal(localStorage.getItem(K.LAST_STATE), null);
});
