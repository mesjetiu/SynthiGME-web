/**
 * OscilloscopeModule: nodos, mandos, carga de los pines y reposo.
 * Lo que mide el worklet, en tests/worklets/scopeCapture.worklet.test.js.
 */

import { describe, it, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';

import '../mocks/localStorage.mock.js';
import { createMockAudioContext, createMockAudioWorkletNode } from '../mocks/audioContext.mock.js';
import { OscilloscopeModule } from '../../src/assets/js/modules/oscilloscope.js';
import { initialControls } from '../../src/assets/js/modules/oscilloscopeModel.js';

let ctx, scope, shown, created, originalNode;
const TRACES = { type: 'traces', vertices: new Float32Array(6), strokes: Int32Array.of(1, 0, 2) };

beforeEach(() => {
  originalNode = globalThis.AudioWorkletNode;
  created = [];
  globalThis.AudioWorkletNode = class {
    constructor(_ctx, name, options) {
      const node = createMockAudioWorkletNode(name, options);
      created.push(node);
      return node;
    }
  };
  ctx = createMockAudioContext();
  const listeners = [];
  ctx.addEventListener = (type, fn) => { if (type === 'statechange') listeners.push(fn); };
  ctx.changeState = (state) => { ctx.state = state; listeners.forEach((fn) => fn()); };
  scope = new OscilloscopeModule({ audioCtx: ctx });
  shown = [];
  scope.onTraces = (traces, still) => shown.push({ traces, still });
});
afterEach(() => { globalThis.AudioWorkletNode = originalNode; });

const messages = (type) => created[0].port._messages.filter((m) => m.type === type);

describe('OscilloscopeModule', () => {
  it('arranca una sola vez: dos entradas, y una salida muda para poder apartarlo', async () => {
    await Promise.all([scope.start(), scope.start()]);
    assert.equal(created.length, 1);
    assert.equal(created[0]._name, 'scope-capture');
    assert.equal(created[0]._options.numberOfInputs, 2);
    assert.equal(created[0]._options.numberOfOutputs, 1);
    assert.equal(scope.outputs.length, 0);
  });

  it('«Y1» va a CH2 (Y) y «Y2 [X]» a CH1 (X)', async () => {
    const routes = {};
    ctx.createGain = ((create) => function () {
      const node = create.call(this);
      node.connect = (dest, out, input) => { if (node._name) routes[node._name] = input; };
      node._name = ['Y', 'X'][ctx._createdNodes.gain.length - 1];   // la tercera, su latido
      return node;
    })(ctx.createGain);
    await scope.start();
    assert.deepEqual(routes, { Y: 1, X: 0 });
  });

  it('un mando manda sus magnitudes al worklet; repetido o ajeno, nada', async () => {
    await scope.start();
    scope.setControl('timebase', 7);
    scope.setControl('timebase', 7);
    scope.setControl('timeScale', 1);
    assert.equal(messages('settings').length, 1);
    assert.equal(messages('settings')[0].settings.secondsPerCm, 1e-3);
  });

  it('los mandos puestos antes de arrancar llegan con el worklet', async () => {
    scope.setControl('mode', 0);
    await scope.start();
    assert.equal(created[0]._options.processorOptions.settings.mode, 'xy');
  });

  it('sin worklet, las líneas en reposo siguen a los mandos', () => {
    scope.setControl('positionCh1', 1.5);
    assert.equal(shown.at(-1).still, true);
    assert.equal(shown.at(-1).traces.vertices[1], 1.5);
  });

  it('los trazos del worklet pasan a la pantalla', async () => {
    await scope.start();
    created[0].port.onmessage({ data: TRACES });
    assert.deepEqual(shown, [{ traces: TRACES, still: false }]);
  });

  it('dormido: líneas en reposo, y el trazo que venía de camino no las pisa', async () => {
    await scope.start();
    scope.setDormant(true);
    assert.equal(shown.at(-1).still, true);
    const before = shown.length;
    created[0].port.onmessage({ data: TRACES });
    assert.equal(shown.length, before);
    scope.setDormant(false);
    created[0].port.onmessage({ data: TRACES });
    assert.equal(shown.at(-1).still, false);
    assert.deepEqual(messages('setDormant').map((m) => m.dormant), [true, false]);
  });

  it('con el audio suspendido, líneas en reposo en vez de pantalla negra', async () => {
    await scope.start();
    ctx.changeState('suspended');
    assert.equal(shown.at(-1).still, true);
  });

  it('interrumpido por el sistema (Safari en iOS), también', async () => {
    await scope.start();
    ctx.changeState('interrupted');
    assert.equal(shown.at(-1).still, true);
  });

  it('la carga de los pines es la ganancia de su entrada, antes y después de arrancar', async () => {
    scope.setInputLoad('Y', [1]);
    await scope.start();
    assert.ok(Math.abs(scope.inputY.gain.value - 1 / 1.1) < 1e-9);
    scope.setInputLoad('X', [1, 1]);
    assert.ok(Math.abs(scope.inputX.gain.value - 1 / 2.1) < 1e-9);
  });

  it('guarda y recupera todos los mandos', () => {
    scope.setControl('magnifier', 1);
    scope.setControl('varSweep', 4.5);
    const data = scope.serialize();
    assert.deepEqual(Object.keys(data), Object.keys(initialControls()));
    const other = new OscilloscopeModule({ audioCtx: null });
    other.deserialize(data);
    assert.deepEqual(other.controls, data);
    other.deserialize(null);
    assert.deepEqual(other.controls, data);
  });

  it('parado se puede volver a arrancar', async () => {
    await scope.start();
    scope.stop();
    assert.equal(scope.inputY, null);
    assert.equal(messages('stop').length, 1);
    await scope.start();
    assert.equal(created.length, 2);
  });
});
