/**
 * Tests para moduleManager.js (R7)
 *
 * Verifica findModuleById(), getModulesForPanel(), resetModule()
 * y resetToDefaults() extraídas de app.js.
 */

import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

import './mocks/localStorage.mock.js';
import { secuenciador } from './mocks/secuenciador.mock.js';

// Stub DOM globals requeridos por showToast (llamado desde resetToDefaults)
if (typeof globalThis.document === 'undefined') {
  const fakeEl = { classList: { add: () => {}, remove: () => {} }, textContent: '', style: {} };
  globalThis.document = {
    dispatchEvent: () => true,
    createElement: () => fakeEl,
    getElementById: () => null,
    body: { appendChild: () => {}, removeChild: () => {} },
    querySelector: () => null,
  };
}

import {
  findModuleById,
  getModulesForPanel,
  resetModule,
  resetToDefaults,
} from '../src/assets/js/moduleManager.js';
import { pulsados } from '../src/assets/js/core/pulsados.js';

// ─────────────────────────────────────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────────────────────────────────────

const mockUI = (extra = {}) => ({
  serialize: () => ({}),
  deserialize: () => {},
  ...extra
});

function buildMockApp(overrides = {}) {
  return {
    _oscillatorUIs:      {},
    _noiseUIs:           {},
    _randomVoltageUIs:   {},
    _envelopeShaperUIs:  {},
    _panel1FilterUIs:    {},
    _panel1ReverbUI:     null,
    _panel1RingModUIs:   {},
    _oscilloscopeUI:         null,
    _inputAmplifierUIs:  {},
    _outputFadersModule: null,
    _joystickUIs:        {},
    _keyboardModules:    {},
    _sequencerModule:    null,
    _pvcModule:          null,
    _panel4Data:         null,
    _panel5Data:         null,
    _panel6Data:         null,
    _panel3LayoutData:   null,
    _panel5LayoutData:   null,
    _panel6LayoutData:   null,
    ...overrides
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// findModuleById
// ─────────────────────────────────────────────────────────────────────────────

describe('findModuleById — osciladores', () => {
  it('devuelve {type:"oscillator", ui} si el id está en _oscillatorUIs', () => {
    const ui = mockUI();
    const app = buildMockApp({ _oscillatorUIs: { 'panel3-osc-0': ui } });
    const result = findModuleById('panel3-osc-0', app);
    assert.ok(result);
    assert.equal(result.type, 'oscillator');
    assert.equal(result.ui, ui);
  });

  it('devuelve null si el id no existe en ningún mapa', () => {
    const app = buildMockApp();
    const result = findModuleById('no-existe', app);
    assert.equal(result, null);
  });
});

describe('findModuleById — noise', () => {
  it('devuelve {type:"noise", ui} para IDs en _noiseUIs', () => {
    const ui = mockUI();
    const app = buildMockApp({ _noiseUIs: { 'panel3-noise-0': ui } });
    const result = findModuleById('panel3-noise-0', app);
    assert.equal(result.type, 'noise');
    assert.equal(result.ui, ui);
  });
});

describe('findModuleById — reverb, ringMod, filtros', () => {
  it('devuelve {type:"reverberation"} para reverberation1-module', () => {
    const ui = mockUI();
    const app = buildMockApp({ _panel1ReverbUI: ui });
    const result = findModuleById('reverberation1-module', app);
    assert.equal(result.type, 'reverberation');
    assert.equal(result.ui, ui);
  });

  it('devuelve null para reverberation1-module si _panel1ReverbUI es null', () => {
    const app = buildMockApp({ _panel1ReverbUI: null });
    const result = findModuleById('reverberation1-module', app);
    assert.equal(result, null);
  });

  it('devuelve {type:"ringModulator"} para ids en _panel1RingModUIs', () => {
    const ui = mockUI();
    const app = buildMockApp({ _panel1RingModUIs: { 'ringmod-1-module': ui } });
    const result = findModuleById('ringmod-1-module', app);
    assert.equal(result.type, 'ringModulator');
  });

  it('devuelve {type:"filter"} para ids en _panel1FilterUIs', () => {
    const ui = mockUI();
    const app = buildMockApp({ _panel1FilterUIs: { 'filter-lp-1-module': ui } });
    const result = findModuleById('filter-lp-1-module', app);
    assert.equal(result.type, 'filter');
  });
});

describe('findModuleById — sequencer y joystick', () => {
  it('devuelve {type:"sequencer"} para id "sequencer" si _sequencerModule existe', () => {
    const ui = mockUI();
    const app = buildMockApp({ _sequencerModule: ui });
    const result = findModuleById('sequencer', app);
    assert.equal(result.type, 'sequencer');
  });

  it('devuelve null para id "sequencer" si _sequencerModule es null', () => {
    const app = buildMockApp({ _sequencerModule: null });
    const result = findModuleById('sequencer', app);
    assert.equal(result, null);
  });

  it('devuelve {type:"joystick"} para ids en _joystickUIs', () => {
    const ui = mockUI();
    const app = buildMockApp({ _joystickUIs: { 'joystick-left': ui } });
    const result = findModuleById('joystick-left', app);
    assert.equal(result.type, 'joystick');
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// getModulesForPanel
// ─────────────────────────────────────────────────────────────────────────────

describe('getModulesForPanel — panel-1', () => {
  it('devuelve array con módulos de filtro para panel-1', () => {
    const app = buildMockApp({
      _panel1FilterUIs: {
        'filter-lp-1-module': mockUI(),
        'filter-lp-2-module': mockUI()
      }
    });
    const modules = getModulesForPanel('panel-1', app);
    assert.ok(Array.isArray(modules));
    assert.equal(modules.length, 2);
    assert.ok(modules.every(m => m.type === 'filter'));
  });

  it('devuelve array vacío si no hay filtros en panel-1', () => {
    const app = buildMockApp({ _panel1FilterUIs: {} });
    const modules = getModulesForPanel('panel-1', app);
    assert.equal(modules.length, 0);
  });
});

describe('getModulesForPanel — panel-3', () => {
  it('devuelve osciladores, noise y randomVoltage de panel-3', () => {
    const app = buildMockApp({
      _oscillatorUIs:    { 'panel3-osc-0': mockUI(), 'panel3-osc-1': mockUI() },
      _noiseUIs:         { 'panel3-noise-0': mockUI() },
      _randomVoltageUIs: { 'panel3-random-0': mockUI() },
      _envelopeShaperUIs: {}
    });
    const modules = getModulesForPanel('panel-3', app);
    assert.equal(modules.filter(m => m.type === 'oscillator').length, 2);
    assert.equal(modules.filter(m => m.type === 'noise').length, 1);
    assert.equal(modules.filter(m => m.type === 'randomVoltage').length, 1);
  });
});

describe('getModulesForPanel — panel-2', () => {
  it('incluye oscilloscope si su UI existe', () => {
    const app = buildMockApp({ _oscilloscopeUI: mockUI(), _inputAmplifierUIs: {} });
    const modules = getModulesForPanel('panel-2', app);
    assert.ok(modules.some(m => m.type === 'oscilloscope'));
  });
});

describe('getModulesForPanel — panel desconocido', () => {
  it('devuelve array vacío para panelId desconocido', () => {
    const app = buildMockApp();
    const modules = getModulesForPanel('panel-99', app);
    assert.ok(Array.isArray(modules));
    assert.equal(modules.length, 0);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// resetModule
// ─────────────────────────────────────────────────────────────────────────────

describe('resetModule — null ui', () => {
  it('no lanza si ui es null o undefined', () => {
    const app = buildMockApp({ _defaultValues: {} });
    assert.doesNotThrow(() => resetModule('filter', null, app));
    assert.doesNotThrow(() => resetModule('filter', undefined, app));
  });
});

describe('resetModule — tipo genérico con deserialize', () => {
  it('llama deserialize con el valor de defaults para filtros', () => {
    let deserialized = null;
    const ui = { deserialize: (val) => { deserialized = val; } };
    const defaults = { filters: { freq: 440 } };
    const app = buildMockApp({ _defaultValues: defaults });
    resetModule('filter', ui, app);
    assert.deepEqual(deserialized, { freq: 440 });
  });

  it('no lanza si defaults no tiene clave para el tipo', () => {
    const ui = { deserialize: () => {} };
    const app = buildMockApp({ _defaultValues: {} });
    assert.doesNotThrow(() => resetModule('unknownType', ui, app));
  });
});

describe('resetModule — joystick', () => {
  it('llama module.setPosition(0, 0) para joystick', () => {
    let posX = null, posY = null;
    const ui = {
      module: { getX: () => 5, getY: () => 3, setPosition: (x, y) => { posX = x; posY = y; }, setRangeX: () => {}, setRangeY: () => {} },
      knobs: {},
      padEl: null,
      config: { knobs: { rangeX: { initial: 0, max: 10 }, rangeY: { initial: 0, max: 10 } } }
    };
    const app = buildMockApp();
    resetModule('joystick', ui, app);
    assert.equal(posX, 0);
    assert.equal(posY, 0);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// resetToDefaults
// ─────────────────────────────────────────────────────────────────────────────

describe('resetToDefaults', () => {
  it('llama deserialize en todos los osciladores', async () => {
    const deserialized = [];
    const ui = { deserialize: (v) => deserialized.push(v) };
    const app = buildMockApp({
      _oscillatorUIs: { 'osc-0': ui, 'osc-1': ui },
      _noiseUIs: {},
      _randomVoltageUIs: {},
      _envelopeShaperUIs: {},
      _panel1FilterUIs: {},
      _panel1RingModUIs: {},
      _inputAmplifierUIs: {},
      _joystickUIs: {},
      _keyboardModules: {},
      _outputFadersModule: null,
      _sequencerModule: null,
      _pvcModule: null,
      _defaultValues: { oscillator: { gain: 1 }, noise: {}, randomVoltage: {}, envelopeShaper: {}, filter: {}, ringModulator: {}, inputAmplifier: {}, oscilloscope: {} },
      _oscilloscopeUI: null,
      _largeMatrixAudio: null,
      _largeMatrixControl: null,
    });
    // Mock sessionManager and undoRedoManager on app
    app._sessionManager = { applyingPatch: () => {} };
    app._undoRedoManager = { clearHistory: () => {} };
    await resetToDefaults(app);
    assert.ok(deserialized.length >= 2, 'deserialize llamado para cada oscilador');
  });

  it('borra lo grabado en el secuenciador; reiniciar solo el módulo, no', async () => {
    const memoria = [];
    const _sequencerModule = { setClockRate() {}, setKnob() {}, setSwitch() {}, pressButton() {}, setMemoria: (t) => memoria.push(t), ponerMarcha() {} };
    const app = buildMockApp({ _sequencerModule, _sequencerKnobs: {}, _keyboardModules: {}, _outputFadersModule: null, _defaultValues: {} });
    resetModule('sequencer', _sequencerModule, app);
    assert.deepEqual(memoria, []);
    await resetToDefaults(app);
    assert.deepEqual(memoria, ['']);
  });

  it('reiniciar el secuenciador lo para en el 0, y el visor lo dice él', async () => {
    for (const reiniciar of [(app) => resetModule('sequencer', app._sequencerModule, app), resetToDefaults]) {
      const s = secuenciador();
      const visor = [];
      s.sec.onCounterChange = s.sec.onReset = (paso) => visor.push(paso);
      const app = buildMockApp({
        _sequencerModule: s.sec, _sequencerKnobs: {}, _keyboardModules: {}, _outputFadersModule: null, _defaultValues: {},
        _sequencerDisplayUpdate: () => assert.fail('el visor no se toca por fuera del contador')
      });
      // Como el panel: los botones llegan por ahí
      pulsados.registrar('boton', { pulsar: (b) => s.sec.pressButton(b) });
      s.sec.pressButton('runForward');
      s.pulso(7).entregar();
      assert.equal(visor.at(-1), 7);
      await reiniciar(app);
      s.entregar();
      assert.equal(visor.at(-1), 0);
      s.pulso().entregar();
      assert.equal(visor.at(-1), 0, 'parado');
      s.sec.pressButton('stepForward');
      s.entregar();
      assert.equal(visor.at(-1), 1, 'sigue desde donde dice el visor');
    }
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Panel 4: slew limiters y envelope followers
// ─────────────────────────────────────────────────────────────────────────────

describe('slew limiters y envelope followers del panel 4', () => {
  const slew2 = mockUI({ knobs: { rate: {} } });
  const ef1 = mockUI({ knobs: { level: {} } });
  const app = () => buildMockApp({
    _slewLimiterUIs: { 'slewLimiter2-module': slew2 },
    _envelopeFollowerUIs: { 'envelopeFollower1-module': ef1 }
  });

  it('findModuleById los encuentra por el id de su marco', () => {
    assert.deepEqual(findModuleById('slewLimiter2-module', app()), { type: 'slewLimiter', ui: slew2 });
    assert.deepEqual(findModuleById('envelopeFollower1-module', app()), { type: 'envelopeFollower', ui: ef1 });
  });

  it('entran en el reinicio del panel 4', () => {
    const types = getModulesForPanel('panel-4', app()).map(m => m.type);
    assert.ok(types.includes('slewLimiter'));
    assert.ok(types.includes('envelopeFollower'));
  });

  it('resetModule les pone sus valores por defecto', () => {
    const got = [];
    const ui = { deserialize: (v) => got.push(v) };
    const a = buildMockApp({ _defaultValues: { slewLimiter: { rate: 0 }, envelopeFollower: { level: 5 } } });
    resetModule('slewLimiter', ui, a);
    resetModule('envelopeFollower', ui, a);
    assert.deepEqual(got, [{ rate: 0 }, { level: 5 }]);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Panel 2: envíos y retornos externos
// ─────────────────────────────────────────────────────────────────────────────

describe('envíos y retornos externos del panel 2', () => {
  const got = [];
  const knobUI = (n) => ({ serialize: () => ({ level: n }), deserialize: (v) => got.push(v) });
  const app = () => buildMockApp({
    _treatmentSendUIs: { 'extTreatmentSend1-module': knobUI(1), 'extTreatmentSend2-module': knobUI(2) },
    _treatmentReturnUIs: { 'extTreatmentReturn1-module': knobUI(3) },
    _defaultValues: { treatmentSend: { level: 0 }, treatmentReturn: { level: 0 } }
  });

  it('el marco de los envíos los reinicia todos a la vez', () => {
    got.length = 0;
    const found = findModuleById('ext-treatment-send', app());
    assert.equal(found.type, 'treatmentSend');
    assert.deepEqual(found.ui.serialize(), {
      'extTreatmentSend1-module': { level: 1 }, 'extTreatmentSend2-module': { level: 2 }
    });
    resetModule(found.type, found.ui, app());
    assert.deepEqual(got, [{ level: 0 }, { level: 0 }]);
  });

  it('el de los retornos, los suyos', () => {
    got.length = 0;
    const found = findModuleById('ext-treatment-return', app());
    assert.equal(found.type, 'treatmentReturn');
    resetModule(found.type, found.ui, app());
    assert.deepEqual(got, [{ level: 0 }]);
  });

  it('cada mando del marco se puede coger por separado', () => {
    const mando = (n) => ({ ...knobUI(n), knobs: { level: `mando ${n}` } });
    const conMandos = buildMockApp({ _treatmentSendUIs: { a: mando(1), b: mando(2) } });
    assert.deepEqual(findModuleById('ext-treatment-send', conMandos).ui.knobs, { level1: 'mando 1', level2: 'mando 2' });
  });

  it('entran en el reinicio del panel 2', () => {
    const types = getModulesForPanel('panel-2', app()).map(m => m.type);
    assert.equal(types.filter(t => t === 'treatmentSend').length, 2);
    assert.equal(types.filter(t => t === 'treatmentReturn').length, 1);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Panel 2: frecuencímetro
// ─────────────────────────────────────────────────────────────────────────────

describe('frecuencímetro del panel 2', () => {
  it('se reinicia solo y con el panel 2, a FREQUENCY y 10HZ ·1S', () => {
    const got = [];
    const app = buildMockApp({
      _frequencyMeterUI: { deserialize: (v) => got.push(v) },
      _defaultValues: { frequencyMeter: { function: 0, range: 1 } }
    });
    const found = findModuleById('frequency-meter', app);
    assert.equal(found.type, 'frequencyMeter');
    resetModule(found.type, found.ui, app);
    assert.deepEqual(got, [{ function: 0, range: 1 }]);
    assert.ok(getModulesForPanel('panel-2', app).some(m => m.type === 'frequencyMeter' && m.id === 'frequency-meter'));
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Panel 2: banco de filtros de octava
// ─────────────────────────────────────────────────────────────────────────────

describe('banco de filtros de octava del panel 2', () => {
  it('se reinicia solo y con el panel 2', () => {
    const got = [];
    const app = buildMockApp({
      _octaveFilterBankUI: { deserialize: (v) => got.push(v) },
      _defaultValues: { octaveFilterBank: { levels: [10, 10] } }
    });
    const found = findModuleById('octave-filter-bank', app);
    assert.equal(found.type, 'octaveFilterBank');
    resetModule(found.type, found.ui, app);
    assert.deepEqual(got, [{ levels: [10, 10] }]);
    assert.ok(getModulesForPanel('panel-2', app).some(m => m.type === 'octaveFilterBank'));
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Paneles 1 y 4: lo que el menú de reiniciar ofrecía y no hacía
// ─────────────────────────────────────────────────────────────────────────────

describe('reiniciar envolventes, anillos, reverberación, eco y voltímetros', () => {
  const montar = () => {
    const puesto = {};
    const ui = (n) => ({ deserialize: (v) => { puesto[n] = v; } });
    const app = buildMockApp({
      _envelopeShaperUIs: { envelopeShaper1: ui('env') },
      _panel1RingModUIs: { ringModulator2: ui('anillo') },
      _panel1ReverbUI: ui('reverb'),
      _panel1EchoUI: ui('eco'),
      _panel4Data: { voltmeters: { voltmeter3: ui('vm') } },
      _defaultValues: { envelopeShaper: { mode: 3 } }
    });
    return { app, puesto };
  };
  const esperado = {
    env: { mode: 3 }, anillo: { level: 0 }, reverb: { mix: 0, level: 0 },
    eco: { delay: 5, mix: 0, feedback: 0, level: 0 }, vm: { mode: 'signal' }
  };

  it('uno a uno, con el id del marco, que es el que da el menú', () => {
    const { app, puesto } = montar();
    for (const id of ['envelopeShaper1-module', 'ringModulator2-module', 'reverberation1-module', 'echoADL-module', 'voltmeter3-module']) {
      const { type, ui } = findModuleById(id, app) ?? assert.fail(id);
      resetModule(type, ui, app);
    }
    assert.deepEqual(puesto, esperado);
  });

  it('con el panel entero', () => {
    const { app, puesto } = montar();
    for (const panel of ['panel-1', 'panel-4']) {
      for (const { type, ui } of getModulesForPanel(panel, app)) resetModule(type, ui, app);
    }
    assert.deepEqual(puesto, esperado);
  });

  it('si un módulo falla al reiniciarlo todo, el autoguardado sigue vivo', async () => {
    const { sessionManager } = await import('../src/assets/js/state/sessionManager.js');
    const { app } = montar();
    app._panel1EchoUI = { deserialize() { throw new Error('roto'); } };
    await assert.rejects(resetToDefaults(app), /roto/);
    assert.equal(sessionManager.applyingPatch(), false);
  });
});
