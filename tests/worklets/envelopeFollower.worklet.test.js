/**
 * Tests para envelopeFollower.worklet.js — Envelope Follower (plano D100-14 C1)
 *
 * Fija lo que sale del plano y lo que se midió al implementarlo:
 * - Diodo 1N4148: Vd = n·VT·ln(1 + i/Is)
 * - Diferencial A2: ×28,2 al nodo superior, ×30,3 al inferior (R10 lo
 *   desequilibra), y en continua el modelo discreto da lo mismo
 * - Salida logarítmica: ~0,9 V por cada 6 dB de la entrada
 * - Sin señal, 0 V; con plena escala (8 Vpp, pin 100K) A2 en su tope
 * - Responde en ~10 ms (dos polos a ~33 y ~41 Hz) y deja rizado con graves
 * - C1 bloquea la continua
 * - LEVEL: −A2 a 0, nada en el centro, +A2 a 10
 * - Dormancia, stop y protección de process()
 *
 * Referencia: module_research/envelope_followers/NOTAS.md
 */

import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

const SR = 48000;

function createWorkletEnvironment() {
  globalThis.sampleRate = SR;
  globalThis.currentTime = 0;
  globalThis.currentFrame = 0;
  if (!globalThis.AudioWorkletProcessor) {
    globalThis.AudioWorkletProcessor = class AudioWorkletProcessor {
      constructor() {
        this.port = { onmessage: null, postMessage: () => {} };
      }
    };
  }
  const registered = {};
  globalThis.registerProcessor = (name, cls) => { registered[name] = cls; };
  return registered;
}

const registered = createWorkletEnvironment();
await import('../../src/assets/js/worklets/envelopeFollower.worklet.js');
const EnvelopeFollowerProcessor = registered['envelope-follower'];
const M = globalThis.__envelopeFollowerMath;
const O = M.DEFAULTS;

/** Crea un procesador con el mando ya en su sitio (sin rampa). */
function makeProcessor(level = 10) {
  const p = new EnvelopeFollowerProcessor({ processorOptions: {} });
  p.port.onmessage({ data: { type: 'setLevel', value: level } });
  p._smooth = p._target;
  return p;
}

/** Corre n muestras; devuelve la salida en VOLTIOS. */
function run(p, n, input = () => 0) {
  const out = new Float32Array(n);
  const B = 128;
  for (let s = 0; s < n; s += B) {
    const inp = new Float32Array(B);
    for (let j = 0; j < B; j++) inp[j] = input(s + j);
    const o = [[new Float32Array(B)]];
    const alive = p.process([[inp]], o, {});
    assert.equal(alive, true);
    out.set(o[0][0].subarray(0, Math.min(B, n - s)), s);
  }
  return out.map(v => v * 4);
}

const sine = (amp, f) => (i) => amp * Math.sin(2 * Math.PI * f * i / SR);

function mean(arr, from, to) {
  let s = 0;
  for (let i = from; i < to; i++) s += arr[i];
  return s / (to - from);
}

/** Media de la salida (V) con una senoide ya asentada. */
function settled(amp, f = 440, level = 10) {
  const y = run(makeProcessor(level), SR / 2, sine(amp, f));
  return mean(y, SR / 4, SR / 2);
}

describe('Envelope Follower — componentes (D100-14 C1)', () => {
  it('registra el procesador como "envelope-follower"', () => {
    assert.equal(typeof EnvelopeFollowerProcessor, 'function');
  });

  it('1N4148: unos 0,37 V a 10 µA y 0,58 V a 1 mA', () => {
    assert.ok(Math.abs(M.diodeDrop(10e-6, O) - 0.375) < 0.005);
    assert.ok(Math.abs(M.diodeDrop(1e-3, O) - 0.584) < 0.005);
    assert.equal(M.diodeDrop(0, O), 0);
  });

  it('diferencial A2: −220K/7K8 al nodo superior y ~30 al inferior', () => {
    const g = M.a2DcGains(O);
    assert.ok(Math.abs(g.top + 28.205) < 0.01, `${g.top}`);
    assert.ok(g.bottom > 30.2 && g.bottom < 30.5, `${g.bottom}`);
  });

  it('el modelo discreto de A2 llega en continua a lo mismo', () => {
    const { Ad, Bd } = M.discretizeA2(O, SR);
    const g = M.a2DcGains(O);
    for (const [u, expected] of [[[-0.1, 0, 0], 0.1 * -g.top], [[0, 0.1, 0], 0.1 * g.bottom]]) {
      let x = [0, 0, 0];
      for (let k = 0; k < SR; k++) {
        x = x.map((_, r) => Ad[r][0] * x[0] + Ad[r][1] * x[1] + Ad[r][2] * x[2]
          + Bd[r][0] * u[0] + Bd[r][1] * u[1] + Bd[r][2] * u[2]);
      }
      const out = x[1] - x[2];
      assert.ok(Math.abs(out - expected) < 1e-3, `${out} vs ${expected}`);
    }
  });

  it('LEVEL: −1 a 0, 0 en el centro, +1 a 10', () => {
    assert.equal(M.levelFactor(0), -1);
    assert.equal(M.levelFactor(5), 0);
    assert.equal(M.levelFactor(10), 1);
  });
});

describe('Envelope Follower — respuesta', () => {
  it('sin señal, 0 V', () => {
    const y = run(makeProcessor(10), SR / 4);
    assert.ok(y.every(v => v === 0));
  });

  it('logarítmico: cada 6 dB más de entrada suben ~0,9 V', () => {
    const steps = [];
    for (const amp of [0.0025, 0.005, 0.01, 0.02, 0.04]) steps.push(settled(amp));
    for (let k = 1; k < steps.length; k++) {
      const d = steps[k] - steps[k - 1];
      assert.ok(d > 0.85 && d < 0.98, `${d}`);
    }
  });

  it('cubre de ~1 mV (≈1,6 V) a ~1 V (≈10 V)', () => {
    const low = settled(0.0003);       // 1,2 mV de pico
    const high = settled(0.25);        // 1 V de pico
    assert.ok(low > 1.2 && low < 2.2, `${low}`);
    assert.ok(high > 9.5 && high < 10.5, `${high}`);
  });

  it('con plena escala (8 Vpp) A2 llega a su tope', () => {
    const v = settled(1);
    assert.ok(Math.abs(v - O.opampMaxV) < 0.01, `${v}`);
  });

  it('LEVEL: invierte a 0, se anula en el centro y escala a 7,5', () => {
    const full = settled(0.05, 440, 10);
    assert.ok(Math.abs(settled(0.05, 440, 0) + full) < 1e-3);
    assert.ok(Math.abs(settled(0.05, 440, 5)) < 1e-9);
    assert.ok(Math.abs(settled(0.05, 440, 7.5) - full / 2) < 1e-3);
  });

  it('responde en ~10 ms: llega al 90 % en menos de 30 ms', () => {
    const p = makeProcessor(10);
    const on = Math.round(0.05 * SR);
    const y = run(p, SR / 2, (i) => (i >= on ? sine(0.05, 1000)(i) : 0));
    const final = mean(y, SR / 4, SR / 2);
    let t90 = 0;
    for (let i = on; i < y.length; i++) {
      if (y[i] >= 0.9 * final) { t90 = (i - on) / SR; break; }
    }
    assert.ok(t90 > 0.003 && t90 < 0.03, `${t90}`);
  });

  it('el rizado es mayor con graves (100 Hz) que con agudos (1 kHz)', () => {
    const ripple = (f) => {
      const y = run(makeProcessor(10), SR / 2, sine(0.05, f));
      let lo = Infinity, hi = -Infinity;
      for (let i = SR / 4; i < SR / 2; i++) { lo = Math.min(lo, y[i]); hi = Math.max(hi, y[i]); }
      return hi - lo;
    };
    const r100 = ripple(100);
    const r1k = ripple(1000);
    assert.ok(r100 > 0.15, `${r100}`);
    assert.ok(r100 > 4 * r1k, `${r100} vs ${r1k}`);
  });

  it('C1 bloquea la continua: un escalón de DC acaba en 0 V', () => {
    const y = run(makeProcessor(10), 3 * SR, () => 0.5);
    assert.ok(Math.abs(y[y.length - 1]) < 0.5, `${y[y.length - 1]}`);
    assert.ok(Math.max(...y.subarray(0, SR / 10)) > 5);
  });
});

describe('Envelope Follower — ciclo de vida', () => {
  let p;
  beforeEach(() => { p = makeProcessor(8); });

  it('dormido devuelve silencio', () => {
    p.port.onmessage({ data: { type: 'setDormant', dormant: true } });
    const y = run(p, 1024, sine(0.5, 440));
    assert.ok(y.every(v => v === 0));
  });

  it('stop hace que process() devuelva false', () => {
    p.port.onmessage({ data: { type: 'stop' } });
    const o = [[new Float32Array(128)]];
    assert.equal(p.process([[new Float32Array(128)]], o, {}), false);
  });

  it('processorOptions.initialLevel: arranca con el mando en su sitio, sin rampa', () => {
    const q = new EnvelopeFollowerProcessor({ processorOptions: { initialLevel: 9 } });
    assert.equal(q._target, 9);
    assert.equal(q._smooth, 9);
    assert.equal(new EnvelopeFollowerProcessor({ processorOptions: {} })._target, 5);
  });

  it('ignora valores no numéricos y recorta el mando a 0-10', () => {
    p.port.onmessage({ data: { type: 'setLevel', value: 'x' } });
    assert.equal(p._target, 8);
    p.port.onmessage({ data: { type: 'setLevel', value: -3 } });
    assert.equal(p._target, 0);
  });

  it('si process() falla, da silencio, avisa una vez y sigue vivo', () => {
    const messages = [];
    p.port.postMessage = (m) => messages.push(m);
    const goodAd = p._Ad;
    p._Ad = null;
    const o = [[new Float32Array(128).fill(1)]];
    assert.equal(p.process([[new Float32Array(128).fill(0.1)]], o, {}), true);
    assert.ok(o[0][0].every(v => v === 0));
    p.process([[new Float32Array(128).fill(0.1)]], o, {});
    assert.deepEqual(messages.map(m => m.type), ['process-error']);
    p._Ad = goodAd;
    const y = run(p, 256, sine(0.05, 440));
    assert.ok(y.some(v => v !== 0));
  });
});
