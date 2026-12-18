/**
 * Tests para modules/frequencyMeter.js — el frecuencímetro del panel 2
 *
 * El nodo nace con los mandos puestos, las lecturas del worklet llegan a quien
 * las pinta y, sin señal (sin crear o dormido), pone lo que leería el aparato
 * con la entrada al aire.
 */

import { describe, it, beforeEach, mock } from 'node:test';
import assert from 'node:assert/strict';

import { createMockAudioContext } from '../mocks/audioContext.mock.js';

const nodes = [];
globalThis.AudioWorkletNode = class {
  constructor(ctx, name, options) {
    Object.assign(this, { ctx, name, options, sent: [] });
    this.port = { onmessage: null, postMessage: (m) => this.sent.push(m) };
    nodes.push(this);
  }
  connect() {}
  disconnect() {}
  addEventListener() {}
};

const { FrequencyMeterModule } = await import('../../src/assets/js/modules/frequencyMeter.js');
const { frequencyMeterConfig } = await import('../../src/assets/js/configs/index.js');

const FREQUENCY = 0, PERIOD = 1, UNITS = 4, OSCILLATOR = 5;

describe('frequencyMeter.config', () => {
  it('columna 56, seis funciones y cuatro rangos, como la serigrafía', () => {
    assert.equal(frequencyMeterConfig.matrix.panel5.input.colSynth, 56);
    assert.deepEqual(frequencyMeterConfig.functions.map(f => f.id),
      ['frequency', 'period', 'ratio', 'interval', 'units', 'oscillator']);
    assert.deepEqual(frequencyMeterConfig.ranges.map(r => [r.gateSeconds, r.cycles]),
      [[0.01, 1], [0.1, 10], [1, 100], [10, 1000]]);
  });
});

describe('FrequencyMeterModule', () => {
  let module;
  let seen;

  beforeEach(() => {
    nodes.length = 0;
    module = new FrequencyMeterModule({ audioCtx: createMockAudioContext() });
    seen = [];
    module.onReading = (reading, dp) => seen.push([reading.count, reading.overflow, dp]);
  });

  it('al encender: FREQUENCY, 10HZ ·1S y el contador a cero', () => {
    assert.deepEqual(module.serialize(), { function: 0, range: 1 });
    assert.deepEqual(module.reading, { count: 0, overflow: false });
    assert.equal(module.decimalPoint, 3);
  });

  it('el worklet nace con los mandos y los valores del plano', () => {
    module.setFunction(PERIOD);
    module.setRange(2);
    module.start();
    const { processorOptions } = nodes[0].options;
    assert.equal(nodes[0].name, 'frequency-meter');
    assert.equal(processorOptions.initialFunction, PERIOD);
    assert.equal(processorOptions.initialRange, 2);
    assert.equal(processorOptions.referenceV, 0.6);
    assert.equal(module.inputs[0].kind, 'frequencyMeterInput');
    assert.strictEqual(module.getInputNode(), module.inputGain);
    assert.equal(module.outputs.length, 0, 'no sale nada hacia las matrices');
  });

  it('la lectura del worklet llega a quien la pinta, con su punto', () => {
    module.start();
    nodes[0].port.onmessage({ data: { type: 'reading', count: 44, overflow: false } });
    assert.deepEqual(seen, [[44, false, 3]]);
  });

  it('girar un mando avisa al worklet y mueve el punto en el acto, con las mismas cifras', () => {
    module.start();
    nodes[0].port.onmessage({ data: { type: 'reading', count: 44, overflow: false } });
    module.setRange(3);
    assert.deepEqual(nodes[0].sent.at(-1), { type: 'setRange', value: 3 });
    assert.deepEqual(seen.at(-1), [44, false, 5]);
    const n = seen.length;
    module.setRange(3);
    assert.equal(seen.length, n, 'sin cambio, nada');
  });

  it('los valores se redondean y recortan a las posiciones que hay', () => {
    module.setFunction(9);
    module.setRange(-2);
    assert.deepEqual(module.serialize(), { function: 5, range: 0 });
    module.setFunction('x');
    assert.equal(module.values.function, 5);
    module.setRange(1.4);
    assert.equal(module.values.range, 1);
  });

  it('dormido: se lo dice al worklet y no acepta lecturas que venían en camino', () => {
    module.start();
    module.setDormant(true);
    assert.deepEqual(nodes[0].sent.at(-1), { type: 'setDormant', dormant: true });
    nodes[0].port.onmessage({ data: { type: 'reading', count: 44, overflow: false } });
    assert.equal(module.reading.count, 0);
  });

  it('si ya estaba dormido al crearse, el worklet nace dormido', () => {
    module.setDormant(true);
    module.start();
    assert.deepEqual(nodes[0].sent.at(-1), { type: 'setDormant', dormant: true });
  });

  it('serialize/deserialize', () => {
    module.deserialize({ function: UNITS, range: 2 });
    assert.deepEqual(module.serialize(), { function: UNITS, range: 2 });
    module.deserialize(null);
    module.deserialize({ range: 0 });
    assert.deepEqual(module.serialize(), { function: UNITS, range: 0 });
  });

  describe('sin señal en la columna 56', () => {
    beforeEach(() => mock.timers.enable({ apis: ['setTimeout'] }));

    const withTimers = (name, fn) => it(name, () => {
      try { fn(); } finally { mock.timers.reset(); }
    });

    withTimers('FREQUENCY vuelve a cero al acabar la puerta', () => {
      module.start();
      nodes[0].port.onmessage({ data: { type: 'reading', count: 44, overflow: false } });
      module.setDormant(true);
      mock.timers.tick(90);
      assert.equal(module.reading.count, 44);
      mock.timers.tick(20);
      assert.equal(module.reading.count, 0);
    });

    withTimers('OSC FREQUENCY da sus 10 MHz sin pin ni audio, y desborda con 10 s', () => {
      module.setFunction(OSCILLATOR);
      mock.timers.tick(100);
      assert.deepEqual(module.reading, { count: 1000000, overflow: false });
      module.setRange(3);
      mock.timers.tick(10000);
      assert.deepEqual(module.reading, { count: 0, overflow: true });
    });

    withTimers('PERIOD se queda con lo último; UNIT COUNTER empieza en cero', () => {
      module.setFunction(OSCILLATOR);
      mock.timers.tick(100);
      module.setFunction(PERIOD);
      mock.timers.tick(20000);
      assert.equal(module.reading.count, 1000000);
      module.setFunction(UNITS);
      assert.equal(module.reading.count, 0);
    });

    withTimers('al despertar manda el worklet: la lectura en reposo pendiente se olvida', () => {
      module.start();
      nodes[0].port.onmessage({ data: { type: 'reading', count: 44, overflow: false } });
      module.setDormant(true);
      module.setDormant(false);
      mock.timers.tick(1000);
      assert.equal(module.reading.count, 44);
    });
  });

  it('stop desmonta y start vuelve a montar', () => {
    module.start();
    module.stop();
    assert.equal(module.isStarted, false);
    assert.equal(module.inputs.length, 0);
    assert.deepEqual(nodes[0].sent.at(-1), { type: 'stop' });
    module.start();
    assert.equal(nodes.length, 2);
  });

  it('sin AudioContext no revienta', () => {
    const m = new FrequencyMeterModule({ audioCtx: null });
    m.start();
    assert.equal(m.isStarted, false);
    assert.equal(m.getInputNode(), null);
  });
});
