/**
 * Tests para frequencyMeter.worklet.js — el frecuencímetro del panel 2
 *
 * Fija el convertidor lineal/TTL del plano D100-18 C1 (umbrales y corte) y el
 * comportamiento del contador (ICM7216, hoja de datos FN3166):
 * - FREQUENCY cuenta pasos por el umbral durante la puerta; no es una FFT
 * - PERIOD, pulsos de 10 MHz en 1-1000 ciclos
 * - UNIT COUNTER no para; OSC FREQUENCY es la autoprueba y acaba desbordando
 * - RATIO y TIME INTERVAL, sin entrada B, no acaban nunca
 * - 0,2 s entre medidas; cambiar un mando aborta sin tocar el display
 * - Solo manda mensaje cuando la lectura cambia
 *
 * Referencia: module_research/frequency_meter/NOTAS.md
 */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

const SR = 48000;
globalThis.sampleRate = SR;
globalThis.AudioWorkletProcessor = class {
  constructor() {
    this.port = { onmessage: null, postMessage: () => {} };
  }
};
const registered = {};
globalThis.registerProcessor = (name, cls) => { registered[name] = cls; };
await import('../../src/assets/js/worklets/frequencyMeter.worklet.js');
const Processor = registered['frequency-meter'];
const M = globalThis.__frequencyMeterMath;

const FREQUENCY = 0, PERIOD = 1, RATIO = 2, INTERVAL = 3, UNITS = 4, OSCILLATOR = 5;

/** Procesador con sus lecturas y su instante (s) apuntados. */
function make(fn = FREQUENCY, range = 1, extra = {}) {
  const p = new Processor({ processorOptions: { initialFunction: fn, initialRange: range, ...extra } });
  p.readings = [];
  p.errors = [];
  p.port.postMessage = (m) => {
    if (m.type === 'reading') p.readings.push({ count: m.count, overflow: m.overflow, t: p._n / SR });
    else p.errors.push(m);
  };
  p.send = (type, v) => p.port.onmessage({ data: type === 'setDormant' ? { type, dormant: v } : { type, value: v } });
  p.clock = 0;
  return p;
}

/** Corre `seconds` con la señal en voltios de la matriz (1.0 digital = 4 V). */
function run(p, seconds, volts = () => 0) {
  const blocks = Math.ceil(seconds * SR / 128);
  for (let b = 0; b < blocks; b++) {
    const inp = new Float32Array(128);
    for (let i = 0; i < 128; i++) inp[i] = volts(p.clock++ / SR) / 4;
    const out = [[new Float32Array(128).fill(9)]];
    assert.equal(p.process([[inp]], out), true);
    assert.ok(out[0][0].every(v => v === 0), 'la salida es silencio');
  }
}

const sine = (v, f) => (t) => v * Math.sin(2 * Math.PI * f * t);
const last = (p) => p.readings.at(-1);

describe('frequency-meter — convertidor lineal/TTL (D100-18 C1)', () => {
  it('dispara a +1,16 V y rearma a +0,66 V: histéresis de 0,5 V', () => {
    const { low, rearm } = M.schmittThresholds(M.DEFAULTS);
    assert.ok(Math.abs(low - 1.16) < 1e-9);
    assert.ok(Math.abs(rearm - 0.66) < 1e-9);
  });

  it('el sumador corta a 4823 Hz (100K ‖ 330p)', () => {
    assert.ok(Math.abs(M.inputCutoffHz(M.DEFAULTS) - 4823) < 1);
  });

  it('una señal que no llega al umbral no se cuenta; una que pasa, sí', () => {
    const low = make();
    run(low, 0.5, sine(1.1, 100));
    assert.ok(low.readings.every(r => r.count === 0));
    const high = make();
    run(high, 0.5, sine(1.25, 100));
    assert.equal(last(high).count, 10);
  });

  it('la histéresis: un rizado que no baja de 0,66 V no vuelve a contar', () => {
    const p = make(UNITS);
    run(p, 0.5, (t) => 1.5 + 0.7 * Math.sin(2 * Math.PI * 50 * t));  // 0,8 a 2,2 V
    assert.equal(last(p).count, 1);
    run(p, 0.5, (t) => 1.5 + 1.0 * Math.sin(2 * Math.PI * 50 * t));  // 0,5 a 2,5 V
    run(p, 0.1);                                                      // que llegue la última cuenta
    assert.ok(Math.abs(last(p).count - 26) <= 1);
  });
});

describe('frequency-meter — FREQUENCY', () => {
  it('440 Hz en cada RANGE: la cuenta de la puerta, con ±1', () => {
    for (const [range, seconds] of [[0, 0.5], [1, 0.7], [2, 1.5], [3, 10.5]]) {
      const p = make(FREQUENCY, range);
      run(p, seconds, sine(4, 440));
      const expected = 440 * M.GATE_SECONDS[range];
      assert.ok(Math.abs(last(p).count - expected) <= 1, `rango ${range}: ${last(p).count}`);
      assert.equal(last(p).overflow, false);
    }
  });

  it('el grave también: 27,5 Hz con la puerta de 10 s da 275', () => {
    const p = make(FREQUENCY, 3);
    run(p, 10.1, sine(4, 27.5));
    assert.ok(Math.abs(last(p).count - 275) <= 1);
  });

  it('es un contador: una onda que pasa dos veces por ciclo lee el doble', () => {
    const p = make(FREQUENCY, 2);
    const [fundamental, second] = [sine(1, 100), sine(3, 200)];
    run(p, 1.1, (t) => fundamental(t) + second(t));
    assert.ok(Math.abs(last(p).count - 200) <= 1, `lee ${last(p).count}, no los 100 de la fundamental`);
  });

  it('una medida cada puerta + 0,2 s', () => {
    const p = make(FREQUENCY, 1);
    run(p, 0.5, sine(4, 1000));       // medidas en 0,1 y 0,4
    run(p, 1, () => 0);               // la siguiente, 0,6-0,7: a cero
    assert.ok(Math.abs(p.readings[0].t - 0.1) < 0.004);
    assert.equal(last(p).count, 0);
    assert.ok(Math.abs(last(p).t - 0.7) < 0.004);
  });

  it('sin señal lee cero, y no repite el mensaje', () => {
    const p = make();
    run(p, 2);
    assert.deepEqual(p.readings.map(r => r.count), [0]);
  });

  it('la misma lectura no se manda dos veces', () => {
    const p = make(FREQUENCY, 1);
    run(p, 2, sine(4, 1005));
    for (let i = 1; i < p.readings.length; i++) {
      assert.notEqual(p.readings[i].count, p.readings[i - 1].count);
    }
  });
});

describe('frequency-meter — PERIOD', () => {
  it('440 Hz: 2272,7 µs, en décimas de µs por cada década de ciclos', () => {
    for (const range of [0, 1, 2, 3]) {
      const p = make(PERIOD, range);
      run(p, M.CYCLES[range] / 440 + 0.05, sine(4, 440));
      const expected = 1e7 * M.CYCLES[range] / 440;
      // Entre muestras el cruce se interpola: error muy por debajo de 1 µs
      assert.ok(Math.abs(p.readings[0].count - expected) < 10, `rango ${range}: ${p.readings[0].count}`);
    }
  });

  it('sin señal no acaba: el display se queda como estaba', () => {
    const p = make(PERIOD, 0);
    run(p, 1);
    assert.equal(p.readings.length, 0);
  });
});

describe('frequency-meter — las demás funciones', () => {
  it('RATIO y TIME INTERVAL esperan a la entrada B, que no está conectada', () => {
    for (const fn of [RATIO, INTERVAL]) {
      const p = make(fn, 0);
      run(p, 1, sine(4, 440));
      assert.equal(p.readings.length, 0);
    }
  });

  it('UNIT COUNTER cuenta sin parar, lo enseña en marcha y RANGE no le afecta', () => {
    const p = make(UNITS, 1);
    run(p, 1, sine(4, 100));
    assert.ok(Math.abs(last(p).count - 100) <= 5);
    assert.ok(p.readings.length > 10 && p.readings.length <= 21, 'como mucho 20 por segundo');
    p.send('setRange', 3);
    run(p, 1, sine(4, 100));
    assert.ok(Math.abs(last(p).count - 200) <= 5);
    for (let i = 1; i < p.readings.length; i++) assert.ok(p.readings[i].count > p.readings[i - 1].count);
  });

  it('entrar en UNIT COUNTER pone la cuenta a cero', () => {
    const p = make(UNITS);
    run(p, 0.5, sine(4, 100));
    p.send('setFunction', FREQUENCY);
    p.send('setFunction', UNITS);
    run(p, 0.01);
    assert.equal(last(p).count, 0);
  });

  it('OSC FREQUENCY: los 10 MHz del reloj, y con 10 s se desborda', () => {
    const counts = [100000, 1000000, 10000000];
    for (const range of [0, 1, 2]) {
      const p = make(OSCILLATOR, range);
      run(p, M.GATE_SECONDS[range] + 0.01);
      assert.deepEqual([last(p).count, last(p).overflow], [counts[range], false]);
    }
    const p = make(OSCILLATOR, 3);
    run(p, 10.01);
    assert.deepEqual([last(p).count, last(p).overflow], [0, true]);
  });

  it('el desbordamiento da la vuelta a las ocho cifras', () => {
    assert.deepEqual(M.wrapCount(99999999, M.DEFAULTS), { count: 99999999, overflow: false });
    assert.deepEqual(M.wrapCount(100000007, M.DEFAULTS), { count: 7, overflow: true });
  });
});

describe('frequency-meter — mandos, reposo y robustez', () => {
  it('nace con los mandos puestos (processorOptions), sin esperar al puerto', () => {
    const p = make(PERIOD, 2);
    assert.equal(p._function, PERIOD);
    assert.equal(p._range, 2);
  });

  it('cambiar un mando aborta la medida sin tocar el display y empieza otra', () => {
    const p = make(FREQUENCY, 2);
    run(p, 0.9, sine(4, 440));
    p.send('setRange', 1);
    assert.equal(p.readings.length, 0, 'la de 1 s no llega a enseñarse');
    run(p, 0.05, sine(4, 440));
    assert.equal(p.readings.length, 0);
    run(p, 0.06, sine(4, 440));
    assert.ok(Math.abs(last(p).count - 44) <= 1);
  });

  it('poner el mando donde ya estaba no reinicia la medida', () => {
    const p = make(FREQUENCY, 1);
    run(p, 0.06, sine(4, 440));
    p.send('setRange', 1);
    p.send('setFunction', FREQUENCY);
    run(p, 0.05, sine(4, 440));
    assert.equal(p.readings.length, 1);
  });

  it('dormido no mide ni manda nada; al despertar, medida nueva', () => {
    const p = make();
    p.send('setDormant', true);
    run(p, 1, sine(4, 440));
    assert.equal(p.readings.length, 0);
    p.send('setDormant', false);
    run(p, 0.11, sine(4, 440));
    assert.ok(Math.abs(last(p).count - 44) <= 1);
  });

  it('UNIT COUNTER conserva la cuenta mientras duerme', () => {
    const p = make(UNITS);
    run(p, 0.5, sine(4, 100));
    run(p, 0.1);
    const { count } = last(p);
    p.send('setDormant', true);
    run(p, 0.5, sine(4, 100));
    p.send('setDormant', false);
    run(p, 0.1);
    assert.equal(last(p).count, count);
  });

  it('sin entrada conectada no falla y lee cero', () => {
    const p = make();
    for (let b = 0; b < 60; b++) assert.equal(p.process([[]], [[new Float32Array(128)]]), true);
    assert.equal(last(p).count, 0);
  });

  it('una entrada no finita no lo mata: avisa una vez y sigue midiendo', () => {
    const p = make();
    run(p, 0.01, () => NaN);
    assert.equal(p.errors.length, 1);
    assert.equal(p.errors[0].type, 'process-error');
    run(p, 1, sine(4, 440));
    assert.ok(Math.abs(last(p).count - 44) <= 1);
  });

  it('stop termina el procesador', () => {
    const p = make();
    p.send('stop');
    assert.equal(p.process([[]], [[new Float32Array(128)]]), false);
  });
});
