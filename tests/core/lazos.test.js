/** Los lazos de la matriz, donde el navegador los calla (Firefox): el pin que cierra uno lleva un retardo, y los demás no. */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import '../mocks/localStorage.mock.js';

globalThis.window ??= { ontouchstart: undefined };

/** Un navegador que calla los lazos: lo que se prueba sale a ceros. */
const nodo = () => ({ gain: { value: 1 }, connect: (a) => a, start() {} });
globalThis.OfflineAudioContext = class {
  createGain() { return nodo(); }
  createConstantSource() { return nodo(); }
  startRendering() { return Promise.resolve({ getChannelData: () => new Float32Array(8) }); }
};

const { moduloDe, cierraLazo } = await import('../../src/assets/js/core/lazos.js');
const { handlePanel5AudioToggle } = await import('../../src/assets/js/panelRouting.js');
const { compilePanelBlueprintMappings } = await import('../../src/assets/js/core/blueprintMapper.js');
const audio = compilePanelBlueprintMappings((await import('../../src/assets/js/panelBlueprints/panel5.audio.blueprint.js')).default);
const control = compilePanelBlueprintMappings((await import('../../src/assets/js/panelBlueprints/panel6.control.blueprint.js')).default);

const puesta = (mapas, pines) => ({ ...mapas, connections: Object.fromEntries(pines.map(p => [p.slice(0, 2).join(':'), { retardo: p[2] ?? null }])) });
const busca = (mapa, que) => [...mapa].find(([, d]) => Object.entries(que).every(([k, v]) => d[k] === v))[0];
const fila = (m, que) => busca(m.sourceMap, que), col = (m, que) => busca(m.destMap, que);

describe('Los lazos de la matriz', () => {
  it('sabe de qué módulo es cada fila y cada columna; los que quedan fuera solo dan o solo reciben', () => {
    const fuera = (mapa) => [...new Set([...mapa.values()].filter(d => !moduloDe(d)).map(d => d.kind))].sort();
    const ambos = (cual) => [...new Set([...fuera(audio[cual]), ...fuera(control[cual])])].sort();
    assert.deepEqual(ambos('sourceMap'), ['inputAmp', 'joystick', 'keyboardLower', 'keyboardUpper', 'noiseGen', 'randomCV', 'treatmentReturn']);
    assert.deepEqual(ambos('destMap'), ['frequencyMeterInput', 'oscilloscope', 'treatmentSendInput']);
    assert.equal(moduloDe({ kind: 'outputBus', bus: 3 }), moduloDe({ kind: 'outputLevelCV', busIndex: 2 }));
    assert.equal(moduloDe({ kind: 'reverberation', index: 0 }), moduloDe({ kind: 'reverbMixCV', index: 0 }));
  });

  it('el reloj del secuenciador a su propia entrada, sí; un sonido que va de paso, no', () => {
    const reloj = { kind: 'sequencer', output: 'clock' };
    assert.equal(cierraLazo([puesta(audio, [])], reloj, { kind: 'sequencerControl', controlType: 'clock' }), true);
    assert.equal(cierraLazo([puesta(audio, [])], reloj, { kind: 'filterLPInput', index: 0 }), false);
  });

  it('dando la vuelta por varios módulos y por las dos matrices; y si uno ya lleva retardo, el siguiente no', () => {
    const [osc, lp] = [{ kind: 'panel3Osc', oscIndex: 0, channelId: 'sineSaw' }, { kind: 'filterLP', index: 0 }];
    const aFiltro = [fila(audio, osc), col(audio, { kind: 'filterLPInput', index: 0 })];
    const alNivel = [fila(control, { kind: 'outputBus', bus: 1 }), col(control, { kind: 'oscFreqCV', oscIndex: 0 })];
    const cierra = (a, c) => cierraLazo([puesta(audio, a), puesta(control, c)], lp, { kind: 'outputBus', bus: 1 });
    assert.equal(cierra([aFiltro], [alNivel]), true);
    assert.equal(cierra([aFiltro], []), false);
    assert.equal(cierra([aFiltro], [[...alNivel, {}]]), false);
  });

  it('al poner el pin, el retardo queda en medio, y al quitarlo se suelta', async () => {
    const hechos = [];
    const pieza = (nombre) => ({ nombre, gain: { value: 0 }, delayTime: { value: 1 }, connect(a) { hechos.push(`${nombre}→${a.nombre}`); }, disconnect() { hechos.push(`${nombre} suelto`); } });
    const ctx = { createGain: () => ({ ...pieza('pin'), context: ctx }), createDelay: () => pieza('retardo') };
    const secuenciador = { isStarted: true, getOutputNode: () => pieza('reloj'), getInputNode: () => pieza('entrada') };
    const app = {
      engine: { dspEnabled: true, workletReady: true, audioCtx: ctx }, ensureAudio() {}, _getPanel5PinGain: () => 1, _sequencerModule: secuenciador,
      _panel3Routing: puesta(audio, []), _panel6Routing: puesta(control, [])
    };
    const pin = [fila(audio, { kind: 'sequencer', output: 'clock' }), col(audio, { kind: 'sequencerControl', controlType: 'clock' })];
    assert.equal(await handlePanel5AudioToggle(...pin, true, null, app), true);
    assert.deepEqual(hechos, ['reloj→pin', 'pin→retardo', 'retardo→entrada']);
    await handlePanel5AudioToggle(...pin, false, null, app);
    assert.ok(hechos.includes('retardo suelto'));
  });
});
