/**
 * Ajustes de audio con el modal de verdad: lo guardado sobrevive a abrir la aplicación y a
 * que el aparato tenga menos canales (o desaparezca) durante un rato.
 */
import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import '../mocks/localStorage.mock.js';

const dom = new JSDOM('<!DOCTYPE html><html><body></body></html>');
global.window = dom.window;
global.document = dom.window.document;
global.HTMLElement = dom.window.HTMLElement;
global.CustomEvent = dom.window.CustomEvent;
global.requestAnimationFrame = (cb) => setTimeout(cb, 0);

const { AudioSettingsModal } = await import('../../src/assets/js/ui/audioSettingsModal.js');
const { STORAGE_KEYS } = await import('../../src/assets/js/utils/constants.js');

const fila = (n, ...puestos) => Array.from({ length: n }, (_, i) => puestos.includes(i));
const leer = clave => JSON.parse(localStorage.getItem(clave));

/** Como setupAudioSettingsModal: nace en estéreo, antes de saber qué aparato hay. */
function abrir() {
  const modal = new AudioSettingsModal({});
  modal.updatePhysicalChannels(2, ['L', 'R']);
  return modal;
}

beforeEach(() => localStorage.clear());

describe('modo de salida guardado', () => {
  it('abrir la aplicación no olvida que se eligió multicanal', () => {
    localStorage.setItem(STORAGE_KEYS.OUTPUT_MODE, 'multichannel');
    const modal = abrir();
    assert.equal(modal.savedOutputMode, 'multichannel');
    assert.equal(localStorage.getItem(STORAGE_KEYS.OUTPUT_MODE), 'multichannel');
    assert.equal(modal.outputMode, 'stereo', 'hasta que se active, está en estéreo');
  });
  it('sin nada guardado, estéreo', () => {
    assert.equal(abrir().savedOutputMode, 'stereo');
  });
});

describe('selector de latencia', () => {
  it('sin nada elegido enseña la que de verdad se usa', () => {
    assert.equal(abrir().webAudioLatencySelect.value, 'interactive');
  });
});

describe('ruteo de una interfaz con más canales', () => {
  it('Out 3 → canal 6 sigue ahí al volver a abrir y detectar la interfaz de 8', () => {
    let modal = abrir();
    modal.updatePhysicalChannels(8);
    modal._toggleRouting(2, 5, document.createElement('button'));
    modal._toggleStereoBusRouting(0, 7, document.createElement('button'));
    assert.deepEqual(leer(STORAGE_KEYS.AUDIO_ROUTING)[2], fila(8, 5));

    modal = abrir();
    assert.deepEqual(modal.outputRouting[2], [false, false]);
    modal.updatePhysicalChannels(8);
    assert.deepEqual(modal.outputRouting[2], fila(8, 5));
    assert.equal(modal.stereoBusRouting[0][7], true);
  });

  it('desenchufarla y volver a enchufarla sin cerrar, también', () => {
    const modal = abrir();
    modal.updatePhysicalChannels(8);
    modal._toggleRouting(2, 5, document.createElement('button'));
    modal.updatePhysicalChannels(2);
    modal._toggleRouting(2, 0, document.createElement('button')); // y tocar algo mientras tanto
    modal.updatePhysicalChannels(8);
    assert.deepEqual(modal.outputRouting[2], fila(8, 0, 5));
  });

  it('volver a lo de serie sí lo borra', () => {
    const modal = abrir();
    modal.updatePhysicalChannels(8);
    modal._toggleRouting(2, 5, document.createElement('button'));
    modal.updatePhysicalChannels(2);
    const alMotor = [];
    modal.onRoutingChange = (bus, g) => alMotor.push([bus, g]);
    modal.resetRoutingToDefaults();
    assert.deepEqual(alMotor[2], [2, [0, 0]], 'y se le dice al motor, que si no seguía sonando por ahí');
    modal.updatePhysicalChannels(8);
    assert.deepEqual(modal.outputRouting[2], fila(8));
  });

  it('las entradas: pasar por un micro mono no se lleva el ruteo de las otras', () => {
    const modal = abrir();
    modal.updatePhysicalInputChannels(4);
    modal._toggleInputRouting(3, 6, document.createElement('button'));
    modal.updatePhysicalInputChannels(1);
    modal.updatePhysicalInputChannels(4);
    assert.deepEqual(modal.inputRouting[3], fila(8, 3, 6));
  });
});
