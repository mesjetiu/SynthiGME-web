/**
 * Lo que llega por OSC a los mandos, desde que entra el mensaje: ráfagas, valores
 * malos o pasados de rosca, y que el mando de la pantalla siga al sonido.
 */
import { describe, it, beforeEach, after } from 'node:test';
import assert from 'node:assert/strict';
import '../mocks/localStorage.mock.js';

const enviados = [];
globalThis.window = globalThis;
globalThis.dispatchEvent = () => true;
globalThis.CustomEvent ??= class { constructor(type, init) { this.type = type; this.detail = init?.detail; } };
globalThis.oscAPI = { send: (address, args) => { enviados.push([address, ...args]); return true; } };

const { oscBridge } = await import('../../src/assets/js/osc/oscBridge.js');
const { numeroDe } = await import('../../src/assets/js/osc/oscEntrada.js');
const { NoiseGeneratorOSCSync } = await import('../../src/assets/js/osc/oscNoiseGeneratorSync.js');
const { KeyboardOSCSync } = await import('../../src/assets/js/osc/oscKeyboardSync.js');
const { pulsados } = await import('../../src/assets/js/core/pulsados.js');
const { JoystickOSCSync } = await import('../../src/assets/js/osc/oscJoystickSync.js');
const { SequencerOSCSync } = await import('../../src/assets/js/osc/oscSequencerSync.js');
const { PitchToVoltageConverterOSCSync } = await import('../../src/assets/js/osc/oscPitchToVoltageConverterSync.js');

const llega = (address, value) => oscBridge._notifyListeners(`/SynthiGME/${address}`, value, 'otro');
const perilla = (al) => ({ valores: [], setValue(v) { this.valores.push(v); al?.(v); } });
/** Módulo que apunta cada llamada: [método, ...argumentos] */
const espia = (extra = {}) => {
  const llamadas = [];
  return new Proxy({ llamadas, ...extra }, {
    get: (o, k) => (k in o ? o[k] : (...a) => { llamadas.push([k, ...a]); })
  });
};

const consola = { log: console.log };
console.log = () => {};
after(() => { console.log = consola.log; });

beforeEach(() => {
  oscBridge._listeners.clear();
  oscBridge.connected = true;
  oscBridge.config.sendEnabled = true;
  enviados.length = 0;
});

describe('numeroDe', () => {
  it('solo da un número si el mensaje lo trae', () => {
    assert.deepEqual([3, '4.5', true, [6, 7]].map(numeroDe), [3, 4.5, 1, 6]);
    for (const malo of [[], '', ' ', 'x', null, undefined, NaN, {}]) assert.ok(Number.isNaN(numeroDe(malo)));
  });
});

describe('los generadores de ruido, como muestra de todos', () => {
  const montar = () => {
    const sync = new NoiseGeneratorOSCSync();
    const audio = espia();
    const knobs = { colour: perilla(), level: perilla((v) => { if (!sync.shouldIgnoreOSC()) sync.sendLevelChange(0, v); }) };
    sync.init({ _panel3LayoutData: { noiseAudioModules: { noise1: audio } }, _noiseUIs: { 'panel3-noise-1': { knobs } } });
    return { sync, audio, knobs };
  };

  it('una ráfaga (dos mandos a la vez, o una rampa) se aplica entera y sin eco', () => {
    const { audio } = montar();
    llega('noise/1/colour', 2);
    llega('noise/1/level', 5);
    llega('noise/1/level', 6);
    assert.deepEqual(audio.llamadas, [['setColour', 2], ['setLevel', 5], ['setLevel', 6]]);
    assert.deepEqual(enviados, []);
  });

  it('lo que no es un número se descarta y lo que se pasa se queda en el tope', () => {
    const { audio, knobs } = montar();
    for (const malo of [NaN, 'x', [], null]) llega('noise/1/level', malo);
    assert.deepEqual(audio.llamadas, []);
    llega('noise/1/level', 1000);
    llega('noise/1/level', -3);
    assert.deepEqual(knobs.level.valores, [10, 0]);
  });

  it('volver al valor que se envió antes de que otro lo moviera se envía', () => {
    const { sync } = montar();
    sync.sendLevelChange(0, 5);
    llega('noise/1/level', 7);
    sync.sendLevelChange(0, 5);
    assert.deepEqual(enviados.map(([, v]) => v), [5, 5]);
    sync.sendLevelChange(0, 5);
    assert.equal(enviados.length, 2, 'repetido, no');
  });
});

describe('el mando de la pantalla sigue a lo que llega', () => {
  it('teclado: perillas, llave de retrigger y notas', () => {
    const mod = espia({ isStarted: true });
    const llave = { estados: [], setState(e) { this.estados.push(e); } };
    const knobs = { pitchSpread: perilla(), velocityLevel: perilla(), gateLevel: perilla(), retrigger: llave };
    new KeyboardOSCSync().init({ _keyboardModules: { upper: mod }, _keyboardKnobs: { upper: knobs } });
    llega('keyboard/upper/pitchSpread', 9);
    llega('keyboard/upper/gateLevel', -5);
    llega('keyboard/upper/retrigger', 1);
    llega('keyboard/upper/retrigger', 0);
    assert.deepEqual(knobs.pitchSpread.valores, [0.9]);
    assert.deepEqual(knobs.gateLevel.valores, [0]);
    assert.deepEqual(llave.estados, ['a', 'b']);

    const notas = [];
    pulsados.registrar('tecla', {
      pulsar: (resto, velocidad) => notas.push(['noteOn', resto, velocidad]),
      soltar: (resto) => notas.push(['noteOff', resto])
    });
    llega('keyboard/upper/noteOn', [60, 100]);
    llega('keyboard/upper/noteOn', []);
    llega('keyboard/upper/noteOn', ['do', 3]);
    llega('keyboard/upper/noteOn', [60, 0]);
    llega('keyboard/upper/noteOff', 60);
    assert.deepEqual(notas, [['noteOn', 'upper/60', 100], ['noteOff', 'upper/60']], 'lo que ya está suelto no se suelta otra vez');
  });

  it('joystick: los rangos', () => {
    const mod = espia({ x: 0, y: 0 });
    const knobs = { rangeX: { knobInstance: perilla() }, rangeY: { knobInstance: perilla() } };
    new JoystickOSCSync().init({ _joystickModules: { left: mod }, _joystickKnobs: { left: knobs } });
    llega('joy/1/rangeX', 7);
    llega('joy/1/positionX', 4);
    assert.deepEqual(knobs.rangeX.knobInstance.valores, [0.7]);
    assert.deepEqual(mod.llamadas, [['setRangeX', 7], ['setPosition', 1, 0]]);
  });

  it('secuenciador: las llaves', () => {
    const mod = espia();
    const estados = [];
    new SequencerOSCSync().init({ _sequencerModule: mod, _sequencerSwitchUIs: { runClock: { setState: (e) => estados.push(e) } } });
    llega('seq/runClock', 0);
    llega('seq/runClock', 1);
    assert.deepEqual(estados, [false, true]);
    assert.deepEqual(mod.llamadas, [['setSwitch', 'runClock', false], ['setSwitch', 'runClock', true]]);
  });

  it('conversor de altura a tensión: módulo y mando', () => {
    const mod = espia();
    const range = perilla();
    new PitchToVoltageConverterOSCSync().init({ _pvcModule: mod, _pvcKnobs: { range } });
    llega('pvc/range', 7);
    assert.deepEqual(mod.llamadas, [['setRange', 7]]);
    assert.deepEqual(range.valores, [0.7]);
  });
});
