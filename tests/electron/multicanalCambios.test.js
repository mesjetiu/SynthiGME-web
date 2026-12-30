/** Las 16 salidas: cambiar de idea mientras se abren, y volver a unos altavoces que ya no están. */
import { describe, it, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import '../mocks/localStorage.mock.js';
import { createMockAudioContext } from '../mocks/audioContext.mock.js';

const dom = new JSDOM('<!DOCTYPE html><html><body></body></html>');
Object.assign(global, { window: dom.window, document: dom.window.document, HTMLElement: dom.window.HTMLElement, CustomEvent: dom.window.CustomEvent });

const { ponerMulticanal, deactivateMultichannelInput, deactivateMultichannelOutput, volverALaTarjeta } = await import('../../src/assets/js/audioSetup.js');
const { AudioEngine } = await import('../../src/assets/js/core/engine.js');
const navegador = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
const contextos = globalThis.AudioContext;
let abiertos;

function contexto() {
  const ctx = createMockAudioContext({ maxChannelCount: 8 });
  Object.assign(ctx, { sampleRate: 48000, baseLatency: 0.01, salida: '', resume: async () => {}, suspend: async () => {} });
  ctx.audioWorklet = { addModule: async () => {} };
  ctx.setSinkId = async (id) => { if (id === 'desenchufada') throw new Error('NotFoundError'); ctx.salida = id; };
  return ctx;
}

beforeEach(() => {
  abiertos = new Set();
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { mediaDevices: {
    enumerateDevices: async () => ['SynthiGME Out 1-8', 'SynthiGME Pan+Send'].map(label => ({ kind: 'audiooutput', label, deviceId: label }))
  } } });
  globalThis.AudioContext = function () {
    const ctx = contexto(); abiertos.add(ctx); ctx.close = async () => { abiertos.delete(ctx); };
    return ctx;
  };
  globalThis.AudioWorkletNode = class { constructor() { this.port = { postMessage() {} }; } connect() {} disconnect() {} };
  window.multicanalAPI = { posible: true, activo: true, fallo() {}, dejar() {}, cerrarEntradas() {}, abrirEntradas: async () => { throw new Error('sin entradas en el test'); } };
});
afterEach(() => { Object.defineProperty(globalThis, 'navigator', navegador); globalThis.AudioContext = contextos; delete window.multicanalAPI; });

function nuevaApp() {
  const engine = new AudioEngine({ outputChannels: 8 });
  engine.start({ audioContext: contexto() });
  return {
    engine, inputAmplifiers: { isStarted: true }, _applyAllRoutingToEngine() {}, _disconnectSystemAudioInput() {},
    audioSettingsModal: { selectedOutputDevice: 'altavoces', outputMode: 'multichannel', setOutputMode(m) { this.outputMode = m; }, updatePhysicalChannels() {} }
  };
}

describe('las 16 salidas', () => {
  it('volver a estéreo antes de que acaben de abrirse las quita', async () => {
    const app = nuevaApp();
    const abriendo = ponerMulticanal(app);
    await deactivateMultichannelInput(app);
    await deactivateMultichannelOutput(app);
    await abriendo;
    assert.ok(!app._multichannelActive);
    assert.equal(abiertos.size, 0);
  });

  it('pedirlas dos veces seguidas las abre una', async () => {
    const app = nuevaApp();
    assert.deepEqual(await Promise.all([ponerMulticanal(app), ponerMulticanal(app)]), [true, true]);
    assert.equal(abiertos.size, 1);
  });

  it('al dejarlas, si los altavoces elegidos no están, suena por los de por defecto', async () => {
    const app = nuevaApp();
    await ponerMulticanal(app);
    assert.equal(app.engine.audioCtx.salida, 'SynthiGME Out 1-8');
    await deactivateMultichannelOutput(app);
    app.audioSettingsModal.selectedOutputDevice = 'desenchufada';
    await volverALaTarjeta(app);
    assert.equal(app.engine.audioCtx.salida, '');
    assert.equal(app._salidaPerdida, true);
  });

  it('las conexiones de antes se sueltan al cambiar de canales', async () => {
    const { engine } = nuevaApp(), canal = engine.outputBuses[0].outputNode;
    for (const n of [16, 8, 2]) engine.forcePhysicalChannels(n, null, n === 16);
    assert.equal(canal._connections.length, 2);
  });
});
