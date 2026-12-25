/**
 * Tests de la entrada multicanal (catorce tomas) de audioSetup.js.
 *
 * El puente de Electron (`window.multicanalAPI`) y el AudioWorklet son
 * dobles; el módulo de Input Amplifiers y el modal de Ajustes de Audio son
 * los de verdad. Fijan dos arreglos de diciembre de 2026: que la matriz
 * toma → Input Amplifier llegue al motor (antes iban 1:1 siempre) y que en
 * multicanal no se sume el micrófono del sistema.
 */

import { describe, it, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';

import '../mocks/localStorage.mock.js';
import { createMockAudioContext } from '../mocks/audioContext.mock.js';

const dom = new JSDOM('<!DOCTYPE html><html><body></body></html>');
global.window = dom.window;
global.document = dom.window.document;
global.HTMLElement = dom.window.HTMLElement;
global.CustomEvent = dom.window.CustomEvent;
global.requestAnimationFrame = (cb) => setTimeout(cb, 16);
global.AudioWorkletNode = class {
  constructor() { this.port = { postMessage() {}, close() {} }; }
  connect() {}
  disconnect() {}
  addEventListener() {}
};

const { activateMultichannelInput, deactivateMultichannelInput, ensureSystemAudioInput, setRoutingRowGains } =
  await import('../../src/assets/js/audioSetup.js');
const { InputAmplifierModule } = await import('../../src/assets/js/modules/inputAmplifier.js');
const { AudioSettingsModal } = await import('../../src/assets/js/ui/audioSettingsModal.js');
const { STORAGE_KEYS } = await import('../../src/assets/js/utils/constants.js');

let mediaRequests;
const originalNavigator = Object.getOwnPropertyDescriptor(globalThis, 'navigator');

beforeEach(() => {
  localStorage.clear();
  mediaRequests = 0;
  Object.defineProperty(globalThis, 'navigator', {
    configurable: true,
    value: { mediaDevices: { getUserMedia: async () => { mediaRequests++; throw new Error('sin micrófono en el test'); } } }
  });
  window.multicanalAPI = {
    posible: true, activo: true,
    abrirEntradas: async () => [{ canales: 8, puerto: {} }, { canales: 4, puerto: {} }, { canales: 2, puerto: {} }],
    cerrarEntradas() {}
  };
});

afterEach(() => {
  if (originalNavigator) Object.defineProperty(globalThis, 'navigator', originalNavigator);
  delete window.multicanalAPI;
});

async function makeApp() {
  const ctx = createMockAudioContext();
  ctx.audioWorklet = { addModule: async () => {} };
  // Un splitter que apunte a qué nodo va cada salida (el del mock no lo hace)
  ctx.createChannelSplitter = () => ctx.createGain();
  const app = {
    engine: { audioCtx: ctx },
    _multicanal: { entradas: [] },
    _treatmentReturnModules: [],
    _disconnectSystemAudioInput() {}
  };
  app.inputAmplifiers = new InputAmplifierModule(app.engine, 'input-amplifiers');
  await app.inputAmplifiers.start();   // lo hace engine.start()
  // Como hacen uiInitializer.js y app._applyInputMultichannelRouting
  app.audioSettingsModal = new AudioSettingsModal({
    onInputMultichannelRoutingChange: (port, gains) => {
      const row = app._inputMcRoutingGains?.[port];
      if (row) setRoutingRowGains(ctx, row, gains);
    }
  });
  return app;
}

/** La matriz que hay en el motor, como pares [puerto, canal] activos. */
const active = (app) => app._inputMcRoutingGains.flatMap((row, port) =>
  row.flatMap((g, ch) => (g.gain.value === 1 ? [[port, ch]] : [])));

describe('Entrada multicanal: tomas → Input Amplifiers', () => {
  it('por defecto, 1:1; y cada ganancia va de su puerto a su Input Amplifier', async () => {
    const app = await makeApp();
    assert.deepEqual(await activateMultichannelInput(app), { success: true });
    assert.deepEqual(active(app), [0, 1, 2, 3, 4, 5, 6, 7].map(i => [i, i]));
    const splitter = app._multichannelInputSplitter;
    app._inputMcRoutingGains.forEach((row, port) => row.forEach((g, ch) => {
      assert.deepEqual(splitter._connections.filter(c => c.destination === g).map(c => c.outputIndex), [port]);
      assert.strictEqual(g._connections[0].destination, app.inputAmplifiers.getInputNode(ch));
    }));
    // Nada directo del splitter a un Input Amplifier, saltándose la matriz
    assert.ok(!splitter._connections.some(c => app.inputAmplifiers.gainNodes.includes(c.destination)));
  });

  it('son catorce tomas, y sin las salidas en marcha no se abren', async () => {
    const app = await makeApp();
    await activateMultichannelInput(app);
    assert.equal(app._inputMcRoutingGains.length, 14);
    const otra = await makeApp();
    otra._multicanal = null;
    assert.equal((await activateMultichannelInput(otra)).success, false);
  });

  it('al activar, nace con el ruteo guardado', async () => {
    const saved = Array.from({ length: 8 }, () => Array(8).fill(false));
    saved[7][0] = true;
    saved[7][1] = true;
    localStorage.setItem(STORAGE_KEYS.INPUT_ROUTING_MULTICHANNEL, JSON.stringify(saved));
    const app = await makeApp();
    await activateMultichannelInput(app);
    assert.deepEqual(active(app), [[7, 0], [7, 1]]);
  });

  it('pulsar una celda de la matriz de Ajustes cambia el motor', async () => {
    const app = await makeApp();
    await activateMultichannelInput(app);
    const modal = app.audioSettingsModal;
    modal.createEmbeddableContent();
    modal.updatePhysicalChannels(16, undefined, true);
    modal.inputMatrixContainer.querySelector('[title="input amp 1 → In 1"]').click(); // lo quita
    modal.inputMatrixContainer.querySelector('[title="input amp 3 → In 6"]').click(); // lo pone
    assert.deepEqual(active(app), [[1, 1], [2, 2], [2, 5], [3, 3], [4, 4], [5, 5], [6, 6], [7, 7]]);
    modal.resetInputMultichannelRoutingToDefaults();
    assert.deepEqual(active(app), [0, 1, 2, 3, 4, 5, 6, 7].map(i => [i, i]));
  });

  it('en multicanal no se conecta el micrófono del sistema; al volver a estéreo, sí', async () => {
    const app = await makeApp();
    await activateMultichannelInput(app);
    await ensureSystemAudioInput(app);
    assert.equal(mediaRequests, 0);

    const gains = app._inputMcRoutingGains;
    await deactivateMultichannelInput(app);
    assert.equal(app._inputMcRoutingGains, null);
    assert.ok(gains.every(row => row.every(g => g._calls.disconnect > 0)));
    assert.equal(mediaRequests, 1);
  });
});
