/** Diálogos apilados y atajos de teclado: el de encima manda. */
import { describe, it, before, beforeEach, after } from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';

const dom = new JSDOM('<!DOCTYPE html><html><body><button id="fuera">x</button></body></html>', { url: 'https://ejemplo.test/' });
const { window } = dom;
const { document } = window;
const claves = {
  window, document, localStorage: window.localStorage, CustomEvent: window.CustomEvent, Event: window.Event,
  HTMLElement: window.HTMLElement, navigator: window.navigator, requestAnimationFrame: f => f()
};
const antes = {};
let SettingsModal, ConfirmDialog, InputDialog, keyboardShortcuts, dialogoEnPantalla;

before(async () => {
  for (const k in claves) {
    antes[k] = Object.getOwnPropertyDescriptor(globalThis, k);
    Object.defineProperty(globalThis, k, { value: claves[k], configurable: true, writable: true });
  }
  ({ SettingsModal } = await import('../../src/assets/js/ui/settingsModal.js'));
  ({ ConfirmDialog } = await import('../../src/assets/js/ui/confirmDialog.js'));
  ({ InputDialog } = await import('../../src/assets/js/ui/inputDialog.js'));
  ({ keyboardShortcuts } = await import('../../src/assets/js/ui/keyboardShortcuts.js'));
  ({ dialogoEnPantalla } = await import('../../src/assets/js/ui/dialogos.js'));
  keyboardShortcuts.init();
});
after(() => {
  keyboardShortcuts.destroy();
  for (const k in antes) antes[k] ? Object.defineProperty(globalThis, k, antes[k]) : delete globalThis[k];
});

const respirar = () => new Promise(r => setTimeout(r, 2));
const tecla = (key, opciones = {}, en = document.activeElement) =>
  en.dispatchEvent(new window.KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...opciones }));
const contar = (evento) => {
  const c = { n: 0 };
  document.addEventListener(evento, () => c.n++);
  return c;
};

describe('diálogos apilados', () => {
  it('Escape cierra solo la pregunta de encima; el segundo Escape, Ajustes', async () => {
    const ajustes = new SettingsModal({});
    ajustes.open();
    const pregunta = ConfirmDialog.show({ title: '¿Seguro?' });
    await respirar();
    tecla('Escape');
    assert.equal((await pregunta).confirmed, false);
    assert.equal(ajustes.isOpen, true, 'Ajustes sigue abierto');
    tecla('Escape');
    assert.equal(ajustes.isOpen, false);
    assert.equal(dialogoEnPantalla(), null);
  });

  it('Ajustes: Escape vuelve de la página de dentro a la suya, y luego cierra', () => {
    const ajustes = new SettingsModal({});
    ajustes.open('controls');
    const pagina = ajustes.modal.querySelector('[data-tab="controls"].settings-tab-content');
    pagina.querySelector('[data-abre="atajos"]').click();
    assert.equal(ajustes.modal.dataset.nivel, 'subpagina');
    assert.equal(pagina.querySelector('.settings-page').hidden, true);
    tecla('Escape');
    assert.equal(ajustes.isOpen, true);
    assert.equal(pagina.querySelector('.settings-page').hidden, false);
    assert.equal(pagina.querySelector('[data-subpagina="atajos"]').hidden, true);
    tecla('Escape');
    assert.equal(ajustes.isOpen, false);
  });

  it('al cerrar, el foco vuelve a donde estaba', async () => {
    const fuera = document.getElementById('fuera');
    fuera.focus();
    const texto = InputDialog.show({ title: 'Nombre' });
    await respirar();
    assert.notEqual(document.activeElement, fuera);
    tecla('Escape');
    await texto;
    assert.equal(document.activeElement, fuera);
    fuera.blur();
  });

  it('los textos de los botones no se heredan de la pregunta anterior', async () => {
    const boton = () => document.querySelector('.confirm-dialog__btn--confirm').textContent;
    const una = ConfirmDialog.show({ title: 'Una', confirmText: 'Borrar todo', rememberKey: 'x' });
    await respirar();
    assert.equal(boton(), 'Borrar todo');
    document.querySelector('.confirm-dialog__remember-checkbox').checked = true;
    tecla('Escape');
    await una;
    const dos = ConfirmDialog.show({ title: 'Dos' });
    await respirar();
    assert.notEqual(boton(), 'Borrar todo');
    tecla('Escape');
    assert.equal((await dos).remember, false);
  });
});

describe('atajos de teclado', () => {
  beforeEach(() => { document.activeElement.blur(); keyboardShortcuts.resetToDefaults(); });

  it('con un diálogo encima no tocan lo de debajo, y en Ajustes la S lo cierra', async () => {
    const deshacer = contar('synth:undo'), ajustes = contar('synth:toggleSettings'), silencio = contar('synth:toggleMute');
    const modal = new SettingsModal({});
    modal.open();
    tecla('z', { ctrlKey: true }); tecla('s');
    assert.deepEqual([deshacer.n, ajustes.n], [0, 1]);
    modal.close();

    const pregunta = ConfirmDialog.show({ title: '¿Seguro?' });
    await respirar();
    tecla('s'); tecla('m');
    assert.deepEqual([ajustes.n, silencio.n], [1, 1]);
    tecla('Escape');
    await pregunta;
    tecla('z', { ctrlKey: true });
    assert.equal(deshacer.n, 1);
  });

  it('una tecla mantenida no repite un conmutador, pero sí deshacer', () => {
    const silencio = contar('synth:toggleMute'), deshacer = contar('synth:undo');
    tecla('m'); tecla('m', { repeat: true });
    tecla('z', { ctrlKey: true }); tecla('z', { ctrlKey: true, repeat: true });
    assert.deepEqual([silencio.n, deshacer.n], [1, 2]);
  });

  it('las cifras valen también donde piden mayúsculas (checo, francés)', () => {
    const evento = (o) => ({ shiftKey: false, ctrlKey: false, metaKey: false, altKey: false, ...o });
    const uno = keyboardShortcuts.get('panel1');
    assert.equal(keyboardShortcuts._matchesBinding(evento({ key: '1', shiftKey: true }), uno), true);
    assert.equal(keyboardShortcuts._matchesBinding(evento({ key: '1', ctrlKey: true }), uno), false);
    assert.equal(keyboardShortcuts._matchesBinding(evento({ key: 'M', shiftKey: true }), keyboardShortcuts.get('mute')), false);
  });

  it('con el foco en una casilla siguen; en un campo de texto, no', () => {
    const silencio = contar('synth:toggleMute');
    const campo = document.body.appendChild(document.createElement('input'));
    for (const tipo of ['checkbox', 'radio', 'text']) { campo.type = tipo; tecla('m', {}, campo); }
    campo.remove();
    assert.equal(silencio.n, 2);
  });

  it('Escape y Enter no se pueden asignar, y Escape deja el atajo que había', () => {
    assert.equal(keyboardShortcuts.set('mute', { key: 'ENTER' }).success, false);
    const modal = new SettingsModal({});
    modal.open('controls');
    const campo = modal.modal.querySelector('[data-action-id="mute"]');
    campo.focus(); campo.click();
    tecla('Escape', {}, campo);
    assert.equal(campo.value, 'M');
    assert.equal(modal.isOpen, true);
    modal.close();
  });

  it('al restaurar los de fábrica, los desplegables enseñan su tecla y se avisa del cambio', () => {
    const modal = new SettingsModal({});
    modal.open('controls');
    const flujo = contar('synth:signalFlowKeyChanged');
    keyboardShortcuts.set('signalFlow', { key: 'AltGraph', shift: false, ctrl: false, alt: false });
    modal.modal.querySelector('.settings-shortcuts-reset').click();
    assert.equal(modal.modal.querySelector('[data-action-id="signalFlow"]').value, 'Control');
    assert.equal(modal.modal.querySelector('[data-action-id="showPanelHints"]').value, 'Alt');
    assert.equal(flujo.n, 1);
    modal.close();
  });
});
