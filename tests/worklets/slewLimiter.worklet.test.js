/**
 * Tests para slewLimiter.worklet.js — Slew Limiter (plano D100-06 C1)
 *
 * Fija lo que sale del plano y lo que se midió al implementarlo:
 * - Iabc = (V_IC5 + 11,4 V) / 1M2 y pendiente = Iabc / 0,1 µF: ~92 V/s con el
 *   mando a 0, lineal con el mando, y salida congelada pasado ~9,5
 * - La salida sigue a la entrada con ganancia 1 y sin invertir
 * - La subida es una rampa recta (no una exponencial)
 * - Bajar es un poco más rápido que subir (saturaciones de IC2)
 * - CV: positivo frena; negativo acelera hasta que IC5 satura
 * - Con audio, una cuadrada sale triángulo
 * - Dormancia, stop y protección de process()
 *
 * Referencia: module_research/slew_limiters/NOTAS.md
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
await import('../../src/assets/js/worklets/slewLimiter.worklet.js');
const SlewLimiterProcessor = registered['slew-limiter'];
const M = globalThis.__slewLimiterMath;
const O = M.DEFAULTS;

/** Crea un procesador con el mando ya en su sitio (sin rampa). */
function makeProcessor(rate = 0) {
  const p = new SlewLimiterProcessor({ processorOptions: {} });
  p.port.onmessage({ data: { type: 'setRate', value: rate } });
  p._smooth = p._target;
  return p;
}

/** Corre n muestras; input(i) da la entrada y cv(i) el CV (digitales). */
function run(p, n, input = () => 0, cv = () => 0) {
  const out = new Float32Array(n);
  const B = 128;
  for (let s = 0; s < n; s += B) {
    const inp = new Float32Array(B);
    const c = new Float32Array(B);
    for (let j = 0; j < B; j++) {
      inp[j] = input(s + j);
      c[j] = cv(s + j);
    }
    const o = [[new Float32Array(B)]];
    const alive = p.process([[inp]], o, { slewCV: c });
    assert.equal(alive, true);
    out.set(o[0][0].subarray(0, Math.min(B, n - s)), s);
  }
  return out;
}

/** Primera muestra en la que la salida (en voltios) llega a v. */
function timeToReach(y, volts) {
  for (let i = 0; i < y.length; i++) {
    if (y[i] * 4 >= volts) return i / SR;
  }
  return Infinity;
}

describe('Slew Limiter — mando y corriente de control (D100-06 C1)', () => {
  it('registra el procesador como "slew-limiter"', () => {
    assert.equal(typeof SlewLimiterProcessor, 'function');
  });

  it('mando a 0: 11,4 V / 1M2 = 9,5 µA y ~92 V/s', () => {
    const iabc = M.abcCurrent(M.controlVoltage(0, 0, O), O);
    assert.ok(Math.abs(iabc - 9.5e-6) < 1e-8, `${iabc}`);
    const rate = M.riseRate(0, 0, O);
    assert.ok(rate > 90 && rate < 93, `${rate}`);
  });

  it('la pendiente baja lineal con el mando (10K LIN entre 0 y +12 V)', () => {
    const r0 = M.riseRate(0, 0, O);
    const r25 = M.riseRate(2.5, 0, O);
    const r5 = M.riseRate(5, 0, O);
    assert.ok(Math.abs((r0 - r25) - (r25 - r5)) < 1e-9);
    assert.ok(r5 < r0 / 2);
  });

  it('pasado ~9,5 el OTA no da corriente: la salida se congela', () => {
    assert.ok(M.riseRate(9.4, 0, O) > 0);
    assert.equal(M.riseRate(9.6, 0, O), 0);
    assert.equal(M.riseRate(10, 0, O), 0);
  });

  it('un CV positivo frena; uno negativo acelera hasta que IC5 satura', () => {
    const base = M.riseRate(0, 0, O);
    assert.ok(M.riseRate(0, 4, O) < base);
    const fast = M.riseRate(0, -12, O);
    assert.ok(fast > 1.8 * base && fast < 2 * base, `${fast / base}`);
    // Pasada la saturación, más CV negativo no hace nada
    assert.equal(M.riseRate(0, -40, O), fast);
  });
});

describe('Slew Limiter — respuesta', () => {
  it('sigue a la entrada con ganancia 1 y sin invertir', () => {
    const p = makeProcessor(0);
    const y = run(p, SR / 2, () => 0.5);
    assert.ok(Math.abs(y[y.length - 1] - 0.5) < 1e-6, `${y[y.length - 1]}`);
    const q = makeProcessor(0);
    const z = run(q, SR / 2, () => -0.3);
    assert.ok(Math.abs(z[z.length - 1] + 0.3) < 1e-6);
  });

  it('un escalón de 4 V sube en rampa recta a la pendiente calculada', () => {
    const p = makeProcessor(0);
    const y = run(p, SR / 10, () => 1);
    const rate = M.riseRate(0, 0, O);
    const t = timeToReach(y, 3.99);
    assert.ok(Math.abs(t - 3.99 / rate) < 0.001, `${t} vs ${3.99 / rate}`);
    // Recta: a mitad de tiempo, mitad de camino
    const half = Math.round(SR * 2 / rate);
    assert.ok(Math.abs(y[half] * 4 - 2) < 0.02, `${y[half] * 4}`);
  });

  it('con el mando a 5 tarda más del doble que a 0', () => {
    const t0 = timeToReach(run(makeProcessor(0), SR / 5, () => 0.5), 1.99);
    const t5 = timeToReach(run(makeProcessor(5), SR / 5, () => 0.5), 1.99);
    assert.ok(t5 > 2 * t0, `${t5} vs ${t0}`);
  });

  it('bajar es un poco más rápido que subir (IC2 satura más abajo)', () => {
    const { up, down } = M.slewRates(1e-5, O);
    assert.ok(down > up && down < 1.03 * up, `${down / up}`);
  });

  it('mando a 10: la salida se queda donde estaba', () => {
    const p = makeProcessor(0);
    run(p, SR / 4, () => 0.25);
    p.port.onmessage({ data: { type: 'setRate', value: 10 } });
    p._smooth = 10;
    const y = run(p, SR / 4, () => -1);
    // Solo lo que se mueve mientras IC5 (polo de 4,8 kHz) llega a su sitio
    assert.ok(Math.abs(y[y.length - 1] - 0.25) < 0.002, `${y[y.length - 1]}`);
    assert.equal(y[y.length - 1], y[SR / 8]);
  });

  it('un CV positivo en SLEW CONTROL alarga la subida', () => {
    const t0 = timeToReach(run(makeProcessor(0), SR / 5, () => 0.5), 1.99);
    const tcv = timeToReach(run(makeProcessor(0), SR / 5, () => 0.5, () => 1), 1.99);
    assert.ok(tcv > 1.3 * t0, `${tcv} vs ${t0}`);
  });

  it('con audio, una cuadrada de 20 Hz sale triángulo de ~2,3 V pp', () => {
    const p = makeProcessor(0);
    const period = SR / 20;
    const y = run(p, SR, (i) => ((i % period) < period / 2 ? 1 : -1));
    let lo = Infinity, hi = -Infinity;
    // El último periodo: bajar es algo más rápido que subir y el triángulo
    // deriva despacio hacia abajo, así que se mide uno solo
    for (let i = SR - period; i < SR; i++) {
      lo = Math.min(lo, y[i]);
      hi = Math.max(hi, y[i]);
    }
    const pp = (hi - lo) * 4;
    const expected = M.riseRate(0, 0, O) / 40;   // media onda de 25 ms
    assert.ok(Math.abs(pp - expected) < 0.1, `${pp} vs ${expected}`);
  });
});

describe('Slew Limiter — ciclo de vida', () => {
  let p;
  beforeEach(() => { p = makeProcessor(3); });

  it('dormido devuelve silencio', () => {
    p.port.onmessage({ data: { type: 'setDormant', dormant: true } });
    const y = run(p, 1024, () => 0.5);
    assert.ok(y.every(v => v === 0));
  });

  it('stop hace que process() devuelva false', () => {
    p.port.onmessage({ data: { type: 'stop' } });
    const o = [[new Float32Array(128)]];
    assert.equal(p.process([[new Float32Array(128)]], o, { slewCV: [0] }), false);
  });

  it('processorOptions.initialRate: arranca con el mando en su sitio, sin rampa', () => {
    const q = new SlewLimiterProcessor({ processorOptions: { initialRate: 7 } });
    assert.equal(q._target, 7);
    assert.equal(q._smooth, 7);
    assert.equal(new SlewLimiterProcessor({ processorOptions: {} })._target, 0);
    assert.equal(new SlewLimiterProcessor({ processorOptions: { initialRate: 30 } })._target, 10);
  });

  it('ignora valores no numéricos y recorta el mando a 0-10', () => {
    p.port.onmessage({ data: { type: 'setRate', value: 'x' } });
    assert.equal(p._target, 3);
    p.port.onmessage({ data: { type: 'setRate', value: 42 } });
    assert.equal(p._target, 10);
  });

  it('si process() falla, da silencio, avisa una vez y sigue vivo', () => {
    const messages = [];
    p.port.postMessage = (m) => messages.push(m);
    p._ic1.process = () => { throw new Error('fallo'); };
    const o = [[new Float32Array(128).fill(1)]];
    assert.equal(p.process([[new Float32Array(128)]], o, { slewCV: [0] }), true);
    assert.ok(o[0][0].every(v => v === 0));
    p._ic1.process = () => { throw new Error('fallo'); };
    p.process([[new Float32Array(128)]], o, { slewCV: [0] });
    assert.deepEqual(messages.map(m => m.type), ['process-error']);
  });
});
