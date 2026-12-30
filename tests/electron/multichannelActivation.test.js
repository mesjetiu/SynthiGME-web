/**
 * Tests de la activación multicanal real (src/assets/js/audioSetup.js y multicanal.js) y del
 * callback `onOutputModeChange` real que registra `setupAudioSettingsModal`
 * (src/assets/js/uiInitializer.js).
 *
 * Se llama al código real con dobles solo en la frontera: el engine, los dos AudioContext,
 * `AudioWorkletNode`, las tarjetas y `window.multicanalAPI` (el puente que solo existe en
 * Electron). Queda fijado el flujo que motivó el fichero: pedir multicanal con el DSP apagado y
 * sin AudioContext no debe romper, sino encender el DSP, arrancar el audio, re-aplicar el patch y
 * activar las dieciséis salidas; y cualquier fallo debe dejar el engine en estéreo.
 */

import { describe, it, before, after, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';

import '../mocks/localStorage.mock.js';

// ─── JSDOM (setupAudioSettingsModal construye modales de verdad) ─────────────
const dom = new JSDOM('<!DOCTYPE html><html><body></body></html>');
global.window = dom.window;
global.document = dom.window.document;
global.HTMLElement = dom.window.HTMLElement;
global.CustomEvent = dom.window.CustomEvent;
global.SVGElement = dom.window.SVGElement;
global.requestAnimationFrame = (cb) => setTimeout(cb, 16);
global.cancelAnimationFrame = (id) => clearTimeout(id);
global.fetch = async () => { throw new Error('fetch no disponible en tests'); };

// ─── Dobles de la frontera Web Audio ─────────────────────────────────────────

class FakeNode {
  constructor(kind) {
    this.kind = kind;
    this.connections = [];
    this.disconnectCalls = [];
  }
  connect(node) { this.connections.push(node); return node; }
  disconnect(node) {
    this.disconnectCalls.push(node ?? null);
    this.connections = node ? this.connections.filter(n => n !== node) : [];
  }
  addEventListener() {}
}

class FakeAudioWorkletNode extends FakeNode {
  constructor(ctx, name, options) {
    super('worklet');
    this.context = ctx;
    this.name = name;
    this.options = options;
    this.port = {
      onmessage: null,
      posted: [],
      closed: false,
      postMessage(m) { this.posted.push(m); },
      close() { this.closed = true; },
    };
    FakeAudioWorkletNode.instances.push(this);
  }
}
FakeAudioWorkletNode.instances = [];
global.AudioWorkletNode = FakeAudioWorkletNode;

function fakeAudioCtx({ workletFails = false, state = 'running' } = {}) {
  const ctx = {
    sampleRate: 48000,
    state,
    destination: Object.assign(new FakeNode('destination'), { maxChannelCount: 8 }),
    async setSinkId(id) { ctx.sinkId = id; },
    async close() { ctx.state = 'closed'; },
    modules: [],
    resumed: 0,
    audioWorklet: {
      async addModule(url) {
        if (workletFails) throw new Error('worklet no disponible');
        ctx.modules.push(url);
      },
    },
    async resume() { ctx.resumed++; ctx.state = 'running'; },
  };
  return ctx;
}

function fakeEngine({ dspEnabled = true, hasCtx = true, ctxOptions = {}, workletReady = true } = {}) {
  return {
    dspEnabled,
    audioCtx: hasCtx ? fakeAudioCtx(ctxOptions) : null,
    workletReady: hasCtx && workletReady,
    _nextWorkletReady: workletReady,
    physicalChannels: 2,
    physicalChannelLabels: ['L', 'R'],
    _skipDestinationConnect: false,
    merger: new FakeNode('merger'),
    startCalls: [],
    forceCalls: [],
    outputDeviceCalls: [],
    outputChannels: 8,
    getPhysicalChannelInfo: () => ({ count: 2, labels: ['L', 'R'] }),
    setOutputRouting: () => ({}),
    setInputDevice: async () => ({ success: true }),
    setInputRouting: () => {},
    setStereoBusRouting: () => {},
    setTreatmentSendRouting: () => {},
    toggleMute: () => {},
    async setOutputDevice(id) { this.outputDeviceCalls.push(id); return { success: true, channels: 2 }; },
    forcePhysicalChannels(count, labels, skip) {
      this.forceCalls.push([count, labels, skip]);
      this.physicalChannels = count;
      this.physicalChannelLabels = labels;
      this._skipDestinationConnect = skip;
    },
    _conectarAlDestino() { this.merger.connect(this.audioCtx.destination); },
    onWorkletsReady() {},
    async resumeDSP() { this.dspEnabled = true; },
    async suspendDSP() { this.dspEnabled = false; },
    start(opts) {
      this.startCalls.push(opts);
      if (!this.audioCtx) this.audioCtx = fakeAudioCtx(ctxOptions);
    },
    async ensureWorkletReady() {
      this.workletReady = this._nextWorkletReady;
      return this.workletReady;
    },
  };
}

/** El segundo contexto, el de la segunda tarjeta. */
let segundos = [];
global.AudioContext = function (opciones) {
  const ctx = Object.assign(fakeAudioCtx(), { sinkId: opciones.sinkId });
  segundos.push(ctx);
  return ctx;
};
let tarjetas = [];
Object.defineProperty(globalThis, 'navigator', {
  configurable: true, value: { mediaDevices: { enumerateDevices: async () => tarjetas, addEventListener() {} } }
});

/** El puente `window.multicanalAPI` (solo existe en Electron), con las tarjetas ya puestas. */
function fakeMulticanalAPI(extra = {}) {
  return {
    posible: true, activo: true, llamadas: [],
    fallo(motivo) { this.llamadas.push(['fallo', motivo]); },
    dejar() { this.llamadas.push(['dejar']); },
    seguir() { this.llamadas.push(['seguir']); },
    async pedir() { this.llamadas.push(['pedir']); return false; },
    alCaer() {},
    ...extra
  };
}

function fakeModal(outputMode = 'stereo') {
  return {
    outputMode,
    selectedOutputDevice: 'default',
    modeCalls: [],
    channelUpdates: [],
    setOutputMode(mode, notify = true) { this.modeCalls.push([mode, notify]); this.outputMode = mode; },
    updatePhysicalChannels(count, labels) { this.channelUpdates.push([count, labels]); },
  };
}

function fakeApp({ engine = {}, api = {}, modal = fakeModal() } = {}) {
  if (api === null) delete window.multicanalAPI;
  else window.multicanalAPI = fakeMulticanalAPI(api);
  return {
    engine: fakeEngine(engine),
    audioSettingsModal: modal,
    _multichannelActive: false,
    inputAmplifiers: { isStarted: true },
    _envelopeShaperModules: [],
    _sequencerModule: null,
    scopeStarted: 0,
    routingApplied: 0,
    _ensurePanel2ScopeStarted() { this.scopeStarted++; },
    _applyAllRoutingToEngine() { this.routingApplied++; },
    _disconnectSystemAudioInput() {},
  };
}

const CANALES = 'SynthiGME Out 1-8';
const MEZCLAS = 'SynthiGME Pan+Send';

const {
  activateMultichannelOutput,
  deactivateMultichannelOutput, ensureAudio, restoreMultichannelIfSaved,
} = await import('../../src/assets/js/audioSetup.js');
const { TOMAS } = await import('../../src/assets/js/multicanal.js');
const { setupAudioSettingsModal } = await import('../../src/assets/js/uiInitializer.js');
const { sessionManager } = await import('../../src/assets/js/state/sessionManager.js');
// El autoguardado viene encendido: sin pararlo, su reloj no deja terminar el fichero
after(() => sessionManager.configureAutoSave(0));
const { STORAGE_KEYS } = await import('../../src/assets/js/utils/constants.js');

// ═══════════════════════════════════════════════════════════════════════════

describe('Activación multicanal (audioSetup.js real)', () => {
  const realConsole = { log: console.log, warn: console.warn, error: console.error, info: console.info };

  before(() => {
    console.log = console.warn = console.error = console.info = () => {};
  });
  after(() => Object.assign(console, realConsole));

  beforeEach(() => {
    FakeAudioWorkletNode.instances.length = 0;
    segundos = [];
    tarjetas = [CANALES, MEZCLAS].map(label => ({ kind: 'audiooutput', label, deviceId: `id de ${label}` }));
    localStorage.clear();
  });
  afterEach(() => {
    delete window.multicanalAPI;
    delete window.powerAPI;
  });

  describe('activateMultichannelOutput', () => {
    it('sin las tarjetas puestas (en la web, o elegido en otra sesión) falla sin tocar el engine', async () => {
      for (const api of [null, { activo: false }]) {
        const app = fakeApp({ api });
        assert.equal((await activateMultichannelOutput(app)).success, false);
        assert.equal(app._multichannelActive, false);
        assert.deepEqual(app.engine.forceCalls, []);
      }
    });

    it('sin AudioContext falla sin tocar nada', async () => {
      const app = fakeApp({ engine: { hasCtx: false } });
      assert.equal((await activateMultichannelOutput(app)).success, false);
      assert.deepEqual(app.engine.forceCalls, []);
    });

    it('las dieciséis salidas pasan por el cruce: ocho por cada tarjeta', async () => {
      const app = fakeApp();
      assert.deepEqual(await activateMultichannelOutput(app), { success: true });
      assert.deepEqual(app.engine.forceCalls, [[16, TOMAS.salidas, true]]);
      const { audioCtx: ctx, merger } = app.engine;
      const [sale, entra] = FakeAudioWorkletNode.instances;
      const [otro] = segundos;
      assert.deepEqual([sale.name, entra.name], ['cruce-sale', 'cruce-entra']);
      assert.deepEqual([ctx.sinkId, otro.sinkId], [`id de ${CANALES}`, `id de ${MEZCLAS}`]);
      assert.deepEqual([merger.connections, sale.connections, entra.connections], [[sale], [ctx.destination], [otro.destination]]);
      assert.strictEqual(sale.options.processorOptions.memoria, entra.options.processorOptions.memoria);
      assert.deepEqual([...sale.options.processorOptions.orden].sort((a, b) => a - b), Array.from({ length: 16 }, (_, i) => i));

      await activateMultichannelOutput(app);
      assert.equal(segundos.length, 1, 'ya activo, no abre otra vez');
    });

    it('si algo falla, vuelve a dos canales, cierra lo abierto y para volver a intentarlo hay que abrir otra vez', async () => {
      const app = fakeApp({ engine: { ctxOptions: { workletFails: true } } });
      assert.equal((await activateMultichannelOutput(app)).success, false);
      assert.deepEqual(app.engine.forceCalls, [[2, ['L', 'R'], false]]);
      assert.equal(segundos[0].state, 'closed');
      assert.deepEqual([app._multichannelActive, window.multicanalAPI.posible, window.multicanalAPI.activo], [false, true, false]);
      assert.deepEqual(window.multicanalAPI.llamadas, [['fallo', 'worklet no disponible']]);
    });
  });

  describe('deactivateMultichannelOutput', () => {
    it('inactivo: no hace nada', async () => {
      const app = fakeApp();
      await deactivateMultichannelOutput(app);
      assert.deepEqual([window.multicanalAPI.llamadas, app.engine.merger.connections], [[], []]);
    });

    it('para el cruce, cierra la segunda tarjeta y devuelve el merger al destination', async () => {
      const app = fakeApp();
      await activateMultichannelOutput(app);
      await deactivateMultichannelOutput(app);
      for (const nodo of FakeAudioWorkletNode.instances) assert.deepEqual(nodo.port.posted, ['parar']);
      assert.equal(segundos[0].state, 'closed');
      assert.deepEqual(window.multicanalAPI.llamadas, [['dejar']]);
      assert.deepEqual([app._multichannelActive, app._multicanal, app.engine._skipDestinationConnect], [false, null, false]);
      assert.ok(app.engine.merger.connections.includes(app.engine.audioCtx.destination));
    });
  });

  describe('ensureAudio', () => {
    it('con DSP apagado devuelve false y no arranca nada', async () => {
      const app = fakeApp({ engine: { dspEnabled: false, hasCtx: false } });
      assert.equal(await ensureAudio(app), false);
      assert.deepEqual(app.engine.startCalls, []);
      assert.equal(app.engine.audioCtx, null);
    });

    it('arranca el engine con latencyHint "interactive" por defecto, o el guardado', async () => {
      const app = fakeApp({ engine: { hasCtx: false } });
      assert.equal(await ensureAudio(app), true);
      assert.deepEqual(app.engine.startCalls, [{ latencyHint: 'interactive' }]);
      assert.ok(app.engine.audioCtx);
      assert.equal(app.scopeStarted, 1);

      localStorage.setItem(STORAGE_KEYS.LATENCY_MODE, 'playback');
      const app2 = fakeApp({ engine: { hasCtx: false } });
      await ensureAudio(app2);
      assert.deepEqual(app2.engine.startCalls, [{ latencyHint: 'playback' }]);
    });

    it('reanuda un AudioContext suspendido', async () => {
      const app = fakeApp({ engine: { ctxOptions: { state: 'suspended' } } });
      await ensureAudio(app);
      assert.equal(app.engine.audioCtx.resumed, 1);
    });

    it('reanuda también un contexto «interrupted» (Safari, tras una llamada o al quitar los auriculares)', async () => {
      const app = fakeApp();
      app.engine.audioCtx.state = 'interrupted';
      await ensureAudio(app);
      assert.equal(app.engine.audioCtx.state, 'running');
    });

    it('llamadas concurrentes comparten el mismo arranque (una sola vez)', async () => {
      const app = fakeApp({ engine: { hasCtx: false } });
      const p1 = ensureAudio(app);
      const p2 = ensureAudio(app);
      assert.ok(app._ensureAudioPromise, 'hay un arranque en curso');
      assert.deepEqual(await Promise.all([p1, p2]), [true, true]);
      assert.equal(app.engine.startCalls.length, 1);
      assert.equal(app._ensureAudioPromise, null, 'se limpia al acabar');
      await ensureAudio(app);
      assert.equal(app.engine.startCalls.length, 2, 'después sí se puede volver a llamar');
    });

    it('pide a Electron no dormir el sistema, salvo que el usuario lo haya desactivado', async () => {
      let prevented = 0;
      window.powerAPI = { preventSleep: () => prevented++ };
      await ensureAudio(fakeApp());
      assert.equal(prevented, 1);
      localStorage.setItem(STORAGE_KEYS.WAKE_LOCK_ENABLED, 'false');
      await ensureAudio(fakeApp());
      assert.equal(prevented, 1);
    });

    it('arranca envelope shapers y secuenciador que no estuvieran arrancados', async () => {
      const app = fakeApp();
      const es1 = { isStarted: false, start() { this.isStarted = true; this.starts = 1; } };
      const es2 = { isStarted: true, start() { this.starts = (this.starts || 0) + 1; } };
      app._envelopeShaperModules = [es1, es2];
      app._sequencerModule = { isStarted: false, start() { this.isStarted = true; } };
      await ensureAudio(app);
      assert.equal(es1.starts, 1);
      assert.equal(es2.starts, undefined);
      assert.equal(app._sequencerModule.isStarted, true);
    });

    it('restaura el multicanal guardado en el modal, una sola vez', async () => {
      const app = fakeApp({ modal: fakeModal('multichannel') });
      await ensureAudio(app);
      assert.equal(app._multichannelActive, true);
      assert.deepEqual(app.audioSettingsModal.channelUpdates, [[16, TOMAS.salidas]]);
      assert.equal(app.routingApplied, 1);
      await deactivateMultichannelOutput(app);
      await ensureAudio(app);
      assert.equal(app._multichannelActive, false, 'la segunda vez ya no restaura');
      assert.equal(segundos.length, 1);
    });

    it('si restaurar multicanal falla, el modal vuelve a estéreo sin notificar (evita el bucle)', async () => {
      const app = fakeApp({ api: null, modal: fakeModal('multichannel') });
      await ensureAudio(app);
      assert.deepEqual(app.audioSettingsModal.modeCalls, [['stereo', false]]);
      assert.equal(app.engine.physicalChannels, 2);
    });

    it('restoreMultichannelIfSaved en estéreo no hace nada', async () => {
      const app = fakeApp();
      await restoreMultichannelIfSaved(app);
      assert.equal(app._multichannelRestored, true);
      assert.equal(segundos.length, 0);
    });
  });

  // ═════════════════════════════════════════════════════════════════════════
  // El callback real del modal, con el flujo real detrás
  // ═════════════════════════════════════════════════════════════════════════

  describe('onOutputModeChange real (setupAudioSettingsModal + audioSetup)', () => {
    function wiredApp(engineOpts, apiOpts) {
      const app = fakeApp({ engine: engineOpts, api: apiOpts });
      Object.assign(app, {
        audioSettingsModal: null,
        patchBrowser: null,
        _recordingEngine: null,
        _recordingSettingsModal: null,
        _recordingOverlay: null,
        settingsModal: null,
        wakeLockManager: null,
        dormancyManager: null,
        _saveOnExit: false,
        _oscEnabled: false,
        _oscilloscopeUI: null,
        _panel2ScopeStarted: false,
        _panel3LayoutData: null,
        appliedPatches: [],
        dspEvents: [],
        _serializeCurrentState: () => ({ fake: 'patch' }),
        _applyPatch: async (state) => { app.appliedPatches.push(state); },
        _applyInputRouting: () => {},
        _activateMultichannelOutput: () => activateMultichannelOutput(app),
        _deactivateMultichannelOutput: () => deactivateMultichannelOutput(app),
        _activateMultichannelInput: async () => ({ success: false, error: 'sin entrada en el test' }),
        _deactivateMultichannelInput: async () => { app.inputDeactivated = (app.inputDeactivated || 0) + 1; },
        ensureAudio: () => ensureAudio(app),
      });
      document.addEventListener('synth:dspChanged', e => app.dspEvents.push(e.detail));
      setupAudioSettingsModal(app);
      return app;
    }

    /** Como el radio del modal: el modo cambia y queda guardado (es lo que mira ensureAudio), y llega el callback. */
    async function requestMode(app, mode) {
      app.audioSettingsModal.multichannelAvailable = true; // lo mira al buscar las tarjetas
      app.audioSettingsModal.setOutputMode(mode, false);
      assert.equal(app.audioSettingsModal.savedOutputMode, mode);
      await app.audioSettingsModal.onOutputModeChange(mode);
    }

    it('escenario del bug original: DSP apagado y sin AudioContext → enciende, arranca, re-aplica el patch y activa las dieciséis salidas', async () => {
      const app = wiredApp({ dspEnabled: false, hasCtx: false });
      await requestMode(app, 'multichannel');

      assert.equal(app.engine.dspEnabled, true, 'DSP encendido automáticamente');
      assert.equal(app.engine.startCalls.length, 1, 'audio arrancado');
      assert.ok(app.engine.audioCtx, 'AudioContext creado');
      assert.deepEqual(app.appliedPatches, [{ fake: 'patch' }], 're-aplica el patch al venir de DSP off');
      assert.deepEqual(app.dspEvents, [{ enabled: true }], 'notifica synth:dspChanged');
      assert.equal(app._multichannelActive, true);
      assert.equal(app.engine.physicalChannels, 16);
      assert.equal(app.audioSettingsModal.physicalChannels, 16);
      assert.deepEqual(app.audioSettingsModal.channelLabels, TOMAS.salidas);
      assert.equal(app.audioSettingsModal.outputMode, 'multichannel');
      assert.equal(segundos.length, 1,
        'ensureAudio ya lo restauró (modal en multicanal); la activación explícita no lo abre otra vez');
      assert.ok(app.routingApplied >= 1);
    });

    it('con DSP ya encendido no re-aplica el patch ni notifica dspChanged', async () => {
      const app = wiredApp({ dspEnabled: true, hasCtx: true });
      await requestMode(app, 'multichannel');
      assert.equal(app._multichannelActive, true);
      assert.deepEqual(app.appliedPatches, []);
      assert.deepEqual(app.dspEvents, []);
    });

    it('si el audio no arranca (worklet nunca listo), vuelve a estéreo sin notificar ni re-aplicar el patch', async () => {
      const app = wiredApp({ dspEnabled: false, hasCtx: false, workletReady: false });
      await requestMode(app, 'multichannel');
      assert.equal(app.engine.dspEnabled, true, 'el DSP sí se encendió');
      assert.equal(app.audioSettingsModal.outputMode, 'stereo');
      assert.equal(localStorage.getItem(STORAGE_KEYS.OUTPUT_MODE), 'stereo');
      assert.deepEqual(app.appliedPatches, [], 'no llega a re-aplicar el patch');
      assert.deepEqual(app.dspEvents, []);
    });

    it('en ese caso el multicanal no se queda encendido por detrás: ni tarjeta abierta ni dieciséis canales', async () => {
      const app = wiredApp({ dspEnabled: false, hasCtx: false, workletReady: false });
      await requestMode(app, 'multichannel');
      assert.equal(app.audioSettingsModal.outputMode, 'stereo');
      assert.equal(app._multichannelActive, false);
      assert.equal(app.engine.physicalChannels, 2);
      assert.equal(segundos.length, 0);
    });

    it('en navegador la petición vuelve a estéreo', async () => {
      const app = wiredApp({ dspEnabled: true, hasCtx: true }, null);
      await requestMode(app, 'multichannel');
      assert.equal(app.audioSettingsModal.outputMode, 'stereo');
      assert.equal(app._multichannelActive, false);
      assert.equal(app.engine.physicalChannels, 2);
    });

    it('volver a estéreo desactiva entrada y salida multicanal y restaura el dispositivo elegido', async () => {
      const app = wiredApp({ dspEnabled: true, hasCtx: true });
      await requestMode(app, 'multichannel');
      assert.equal(app._multichannelActive, true);
      await requestMode(app, 'stereo');
      assert.equal(app._multichannelActive, false);
      assert.equal(app.inputDeactivated, 1);
      assert.deepEqual(window.multicanalAPI.llamadas.at(-1), ['dejar']);
      assert.deepEqual(app.engine.outputDeviceCalls, [app.audioSettingsModal.selectedOutputDevice]);
      assert.ok(app.engine.merger.connections.includes(app.engine.audioCtx.destination));
    });

    it('a estéreo y otra vez a multicanal, sin cerrar: queda apuntado para la próxima vez que se abra', async () => {
      const app = wiredApp({ dspEnabled: true, hasCtx: true });
      await requestMode(app, 'multichannel');
      await requestMode(app, 'stereo');
      await requestMode(app, 'multichannel');
      assert.equal(app._multichannelActive, true);
      assert.deepEqual(window.multicanalAPI.llamadas.at(-1), ['seguir']);
    });

    it('si las tarjetas no están puestas, pide volver a abrir la aplicación; con «No», sigue en estéreo', async () => {
      const app = wiredApp({}, { activo: false });
      await requestMode(app, 'multichannel');
      assert.deepEqual(window.multicanalAPI.llamadas, [['pedir']]);
      assert.deepEqual([app.audioSettingsModal.outputMode, app._multichannelActive], ['stereo', false]);
    });
  });
});
