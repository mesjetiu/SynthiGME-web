/**
 * Tests para audioSetup.js (R7)
 *
 * Verifica ensureAudio(), activateMultichannelOutput(),
 * activateMultichannelInput(), deactivateMultichannelOutput(),
 * deactivateMultichannelInput(), ensureSystemAudioInput().
 */

import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

import './mocks/localStorage.mock.js';

if (typeof globalThis.window === 'undefined') {
  globalThis.window = { powerAPI: null, ontouchstart: undefined };
}

import {
  ensureAudio,
  vigilarWorklets,
  activateMultichannelOutput,
  activateMultichannelInput,
  deactivateMultichannelOutput,
  deactivateMultichannelInput,
} from '../src/assets/js/audioSetup.js';

// ─────────────────────────────────────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────────────────────────────────────

function buildMockEngine(overrides = {}) {
  return {
    dspEnabled: true,
    audioCtx: null,
    workletReady: false,
    start: () => {},
    ensureWorkletReady: async () => {},
    ...overrides,
  };
}

function buildMockApp(overrides = {}) {
  return {
    engine: buildMockEngine(),
    _ensureAudioPromise: null,
    _envelopeShaperModules: [],
    _sequencerModule: null,
    _panel2ScopeStarted: false,
    _ensurePanel2ScopeStarted: () => {},
    _restoreMultichannelIfSaved: async () => {},
    _outputFadersModule: null,
    _inputAmplifierUIs: {},
    _oscilloscopeUI: null,
    _multichannel: null,
    ...overrides,
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// ensureAudio
// ─────────────────────────────────────────────────────────────────────────────

describe('ensureAudio — dsp deshabilitado', () => {
  it('devuelve false inmediatamente si dspEnabled es false', async () => {
    const app = buildMockApp({
      engine: buildMockEngine({ dspEnabled: false }),
    });
    const result = await ensureAudio(app);
    assert.equal(result, false);
  });
});

describe('ensureAudio — dsp habilitado', () => {
  it('llama engine.start() cuando dsp está habilitado', async () => {
    let started = false;
    const app = buildMockApp({
      engine: buildMockEngine({
        dspEnabled: true,
        start: () => { started = true; },
        ensureWorkletReady: async () => {},
        audioCtx: null,
        workletReady: false,
      }),
    });
    await ensureAudio(app);
    assert.ok(started, 'engine.start() debe llamarse');
  });

  it('devuelve false si workletReady es false tras iniciar', async () => {
    const app = buildMockApp({
      engine: buildMockEngine({
        dspEnabled: true,
        start: () => {},
        ensureWorkletReady: async () => {},
        workletReady: false,
      }),
    });
    const result = await ensureAudio(app);
    assert.equal(result, false);
  });

  it('evita llamadas concurrentes (reutiliza la promesa en curso)', async () => {
    let startCount = 0;
    const app = buildMockApp({
      engine: buildMockEngine({
        dspEnabled: true,
        start: () => { startCount++; },
        ensureWorkletReady: async () => {},
        workletReady: false,
      }),
    });
    // Llamar dos veces concurrentemente
    await Promise.all([ensureAudio(app), ensureAudio(app)]);
    assert.equal(startCount, 1, 'engine.start() solo debe llamarse una vez');
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// activateMultichannelOutput
// ─────────────────────────────────────────────────────────────────────────────

describe('activateMultichannelOutput', () => {
  it('devuelve success:false si no hay multichannelAPI (browser mode)', async () => {
    const app = buildMockApp({
      engine: buildMockEngine({ audioCtx: null }),
    });
    const result = await activateMultichannelOutput(app);
    assert.ok(typeof result === 'object');
    assert.equal(result.success, false);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// activateMultichannelInput
// ─────────────────────────────────────────────────────────────────────────────

describe('activateMultichannelInput', () => {
  it('devuelve success:false si no hay multichannelAPI (browser mode)', async () => {
    const app = buildMockApp({
      engine: buildMockEngine({ audioCtx: null }),
    });
    const result = await activateMultichannelInput(app);
    assert.ok(typeof result === 'object');
    assert.equal(result.success, false);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// deactivateMultichannelOutput / Input
// ─────────────────────────────────────────────────────────────────────────────

describe('deactivateMultichannelOutput', () => {
  it('no lanza si no hay configuración multicanal', async () => {
    const app = buildMockApp({ _multichannel: null });
    await assert.doesNotReject(() => deactivateMultichannelOutput(app));
  });
});

describe('deactivateMultichannelInput', () => {
  it('no lanza si no hay configuración multicanal', async () => {
    const app = buildMockApp({ _multichannel: null });
    await assert.doesNotReject(() => deactivateMultichannelInput(app));
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Worklets que no llegan
// ─────────────────────────────────────────────────────────────────────────────

describe('vigilarWorklets — si no llegan, se dice; cuando llegan, se rehace el patch', () => {
  function preparar(listo) {
    const pasos = []; let alListo;
    window.addEventListener ??= () => {};
    const app = buildMockApp({
      engine: buildMockEngine({
        workletReady: listo,
        ensureWorkletReady: async () => listo,
        onWorkletsReady: cb => { alListo = cb; }
      }),
      _serializeCurrentState: () => ({ modules: {} }),
      _applyPatch: async () => { pasos.push('patch'); }
    });
    vigilarWorklets(app, { alFallar: () => pasos.push('aviso'), alRecuperar: () => pasos.push('listo') });
    return { app, pasos, llegan: () => alListo() };
  }
  const espera = () => new Promise(r => setTimeout(r, 5));

  it('fallan y luego llegan', async () => {
    const { pasos, llegan } = preparar(false);
    await espera(); assert.deepEqual(pasos, ['aviso']);
    await llegan(); assert.deepEqual(pasos, ['aviso', 'patch', 'listo']);
  });

  it('si cargan a la primera no toca el patch ni avisa', async () => {
    const { pasos, llegan } = preparar(true);
    await llegan(); await espera();
    assert.deepEqual(pasos, []);
  });

  it('ensureAudio no arranca módulos sin worklets: quedarían dados por iniciados y mudos', async () => {
    let arrancados = 0;
    const { app } = preparar(false);
    app._envelopeShaperModules = [{ isStarted: false, start: () => arrancados++ }];
    assert.equal(await ensureAudio(app), false);
    assert.equal(arrancados, 0);
  });
});
