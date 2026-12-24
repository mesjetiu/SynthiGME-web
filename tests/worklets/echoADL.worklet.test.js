/**
 * Tests para echoADL.worklet.js — Echo A.D.L. (BBD SAD 4096, plano D100-09 C1)
 *
 * Fija lo que sale del plano y lo que se midió al implementarlo:
 * - Reloj del 4046 y retardo = 4096 / (2·f): ~28 ms a ~571 ms («about ½ s»)
 * - El retardo medido con un impulso coincide con el calculado
 * - La directa pasa siempre (Mix a 0 = solo directa) y el eco sale invertido
 * - Filtros de 3 polos: el eco pierde los agudos (−3 dB a ~5,5 kHz)
 * - Con reloj lento, el BBD submuestrea: el eco largo es más oscuro y con alias
 * - Feedback: lazo > 1 cerca del tope → autooscilación limitada por el recorte
 * - CV de Delay (positivo alarga) y de Mix (positivo resta eco, como en el plano)
 * - Dormancia, stop y protección de process()
 *
 * Referencia: module_research/echo/NOTAS.md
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
await import('../../src/assets/js/worklets/echoADL.worklet.js');
const EchoADLProcessor = registered['echo-adl'];
const M = globalThis.__echoADLMath;
const O = M.DEFAULTS;
/** Lo que gana la directa, de la matriz a la salida: IC1, IC7 e IC11. */
const DIRECTA = 0.27 * 3.3 * 11;

/** Crea un procesador con los mandos ya en su sitio (sin rampa). */
function makeProcessor(knobs = {}) {
  const p = new EchoADLProcessor({ processorOptions: {} });
  for (const [key, value] of Object.entries(knobs)) {
    p.port.onmessage({ data: { type: `set${key[0].toUpperCase()}${key.slice(1)}`, value } });
  }
  p._smooth = { ...p._target };
  return p;
}

/** Corre n muestras; input(i) da la entrada, cv(i) los CV (digitales). El Level, donde la directa sale a ×1. */
function run(p, n, input = () => 0, cv = {}, level = 1 / DIRECTA) {
  const out = new Float32Array(n);
  const B = 128;
  for (let s = 0; s < n; s += B) {
    const inp = new Float32Array(B);
    const d = new Float32Array(B);
    const m = new Float32Array(B);
    for (let j = 0; j < B; j++) {
      inp[j] = input(s + j);
      d[j] = cv.delay ? cv.delay(s + j) : 0;
      m[j] = cv.mix ? cv.mix(s + j) : 0;
    }
    const o = [[new Float32Array(B)]];
    const alive = p.process([[inp]], o, { delayCV: d, mixCV: m, level: [level] });
    assert.equal(alive, true);
    out.set(o[0][0].subarray(0, Math.min(B, n - s)), s);
  }
  return out;
}

function peak(arr, from = 0, to = arr.length) {
  let p = 0;
  for (let i = from; i < to; i++) p = Math.max(p, Math.abs(arr[i]));
  return p;
}

function rms(arr, from = 0, to = arr.length) {
  let s = 0;
  for (let i = from; i < to; i++) s += arr[i] * arr[i];
  return Math.sqrt(s / (to - from));
}

/** Amplitud de una componente sinusoidal (correlación con seno y coseno). */
function toneAmplitude(arr, freq, from, to) {
  let re = 0, im = 0;
  for (let i = from; i < to; i++) {
    const w = 2 * Math.PI * freq * i / SR;
    re += arr[i] * Math.cos(w);
    im += arr[i] * Math.sin(w);
  }
  return 2 * Math.hypot(re, im) / (to - from);
}

/** Índice del primer máximo absoluto a partir de `from`. */
function argPeak(arr, from) {
  let best = 0, at = from;
  for (let i = from; i < arr.length; i++) {
    if (Math.abs(arr[i]) > best) { best = Math.abs(arr[i]); at = i; }
  }
  return at;
}

// ═══════════════════════════════════════════════════════════════════════════
// LAS CUENTAS DEL PLANO
// ═══════════════════════════════════════════════════════════════════════════

describe('Echo A.D.L. — reloj y retardo (4046 + SAD 4096)', () => {
  it('registra el procesador como "echo-adl"', () => {
    assert.ok(EchoADLProcessor);
  });

  it('Delay a 10: reloj mínimo (1/(270K·1,032 nF) ≈ 3,59 kHz) y ~571 ms', () => {
    const f = M.clockFrequency(10, 0, O);
    assert.ok(Math.abs(f - 3589) < 1, `f = ${f}`);
    const d = M.delayForClock(f, O);
    assert.ok(d > 0.55 && d < 0.6, `retardo ${d} s («about ½ second»)`);
  });

  it('Delay a 0: reloj máximo, retardo de ~28 ms', () => {
    const d = M.delayForClock(M.clockFrequency(0, 0, O), O);
    assert.ok(d > 0.025 && d < 0.031, `retardo ${d} s`);
  });

  it('el mando es lineal en el reloj: el retardo crece hacia 10', () => {
    let prev = 0;
    for (let dial = 0; dial <= 10; dial += 0.5) {
      const d = M.delayForClock(M.clockFrequency(dial, 0, O), O);
      assert.ok(d >= prev, `dial ${dial}`);
      prev = d;
    }
    // A mitad de recorrido el reloj está a medio camino, no el retardo
    const mid = M.clockFrequency(5, 0, O);
    assert.ok(mid > 35000 && mid < 45000, `reloj a mitad: ${mid}`);
  });

  it('un CV positivo en el nodo DELAY alarga el retardo (como girar hacia «+»)', () => {
    const base = M.clockFrequency(5, 0, O);
    assert.ok(M.clockFrequency(5, 2, O) < base);
    assert.ok(M.clockFrequency(5, -2, O) > base);
  });

  it('el diodo D3 no deja bajar del reloj mínimo', () => {
    assert.equal(M.clockFrequency(10, 8, O), O.vcoMinHz);
  });
});

describe('Echo A.D.L. — Mix (RV5 LOG → IC5 → OTA 3080)', () => {
  it('Mix a 0: sin corriente de control, sin eco', () => {
    assert.equal(M.otaControlCurrent(0, 0, O), 0);
  });

  it('Mix a 10: ~27 µA y el eco a unos −4 dB de la directa', () => {
    const i = M.otaControlCurrent(10, 0, O);
    assert.ok(i > 25e-6 && i < 29e-6, `Iabc ${i}`);
    const g = M.otaSmallSignalGain(i, O);
    assert.ok(g > 0.55 && g < 0.66, `ganancia ${g}`);
  });

  it('crece con el mando y de forma progresiva (potenciómetro LOG)', () => {
    const g = (d) => M.otaSmallSignalGain(M.otaControlCurrent(d, 0, O), O);
    assert.ok(g(3) < g(5) && g(5) < g(7) && g(7) < g(10));
    assert.ok(g(5) < 0.1 * g(10), 'a mitad, menos de −20 dB del máximo');
  });

  it('según el plano, un CV positivo en V/C BLEND resta eco', () => {
    const i0 = M.otaControlCurrent(7, 0, O);
    assert.ok(M.otaControlCurrent(7, 1, O) < i0);
    assert.ok(M.otaControlCurrent(7, -1, O) > i0);
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// EL SONIDO, MEDIDO
// ═══════════════════════════════════════════════════════════════════════════

describe('Echo A.D.L. — directa y eco', () => {
  it('Level a tope: la directa sale ×9,8, y topa en 10,5 V (IC7 e IC11)', () => {
    const p = makeProcessor({ delay: 5, mix: 0, feedback: 0 });
    const seno = (v) => (i) => v / 4 * Math.sin(2 * Math.PI * 440 * i / SR);
    const a = toneAmplitude(run(p, SR, seno(0.5), {}, 1), 440, SR / 2, SR) * 4;
    assert.ok(Math.abs(a - 0.5 * DIRECTA) < 0.05, `amplitud ${a} V`);
    assert.ok(Math.abs(peak(run(p, SR / 2, seno(4), {}, 1)) * 4 - 10.5) < 0.1);
  });

  it('Mix a 0: la directa pasa sin perder graves', () => {
    const p = makeProcessor({ delay: 5, mix: 0, feedback: 0 });
    const y = run(p, SR, (i) => 0.25 * Math.sin(2 * Math.PI * 440 * i / SR));
    const a = toneAmplitude(y, 440, SR / 2, SR);
    assert.ok(Math.abs(a - 0.25) < 0.01, `amplitud ${a}`);
  });

  it('la directa sale filtrada por IC7 (330K ‖ 100p, polo a 4,8 kHz)', () => {
    const p = makeProcessor({ delay: 5, mix: 0 });
    const y = run(p, SR, (i) => 0.25 * Math.sin(2 * Math.PI * 8000 * i / SR));
    const a = toneAmplitude(y, 8000, SR / 2, SR) / 0.25;
    assert.ok(a > 0.4 && a < 0.6, `ganancia a 8 kHz ${a}`);
  });

  for (const dial of [0, 5, 10]) {
    it(`Delay ${dial}: el eco de un impulso llega cuando dice el reloj`, () => {
      const p = makeProcessor({ delay: dial, mix: 10 });
      const y = run(p, SR, (i) => (i >= 100 && i < 148 ? 0.5 : 0));
      const expected = M.delayForClock(M.clockFrequency(dial, 0, O), O);
      const at = argPeak(y, 100 + Math.round(0.02 * SR));
      const measured = (at - 124) / SR;
      assert.ok(Math.abs(measured - expected) < 0.002,
        `medido ${measured * 1000} ms, esperado ${expected * 1000} ms`);
    });
  }

  it('el eco sale invertido respecto a la directa (IC2 invierte, IC7 suma)', () => {
    const p = makeProcessor({ delay: 0, mix: 10 });
    const y = run(p, SR / 4, (i) => (i >= 100 && i < 148 ? 0.5 : 0));
    const at = argPeak(y, 100 + Math.round(0.02 * SR));
    assert.ok(y[124] > 0, 'la directa conserva el signo');
    assert.ok(y[at] < 0, 'el eco llega con el signo cambiado');
  });

  it('el eco corto pierde los agudos: 8 kHz cae más de 25 dB frente a 1 kHz', () => {
    const tone = (f) => {
      const p = makeProcessor({ delay: 0, mix: 10 });
      // Solo el eco: tono de 0,1 s y se mide tras el corte
      const y = run(p, SR / 2, (i) => (i < 4800 ? 0.2 * Math.sin(2 * Math.PI * f * i / SR) : 0));
      const start = 4800 + 300;
      return toneAmplitude(y, f, start, start + 960);
    };
    const ratioDb = 20 * Math.log10(tone(8000) / tone(1000));
    assert.ok(ratioDb < -25, `8 kHz frente a 1 kHz: ${ratioDb.toFixed(1)} dB`);
  });

  it('con el reloj lento el BBD submuestrea: un 2,5 kHz sale con alias', () => {
    // A 3,6 kHz de reloj, 2,5 kHz se refleja en ~1,1 kHz
    const p = makeProcessor({ delay: 10, mix: 10 });
    const f = 2500;
    const y = run(p, SR, (i) => (i < 9600 ? 0.2 * Math.sin(2 * Math.PI * f * i / SR) : 0));
    const start = Math.round(0.571 * SR) + 1000;
    const alias = O.vcoMinHz - f;
    const aAlias = toneAmplitude(y, alias, start, start + 4800);
    assert.ok(aAlias > 0.05, `alias a ${alias} Hz: ${aAlias}`);
  });
});

describe('Echo A.D.L. — realimentación', () => {
  it('sin entrada y con Feedback bajo, el eco no se sostiene', () => {
    const p = makeProcessor({ delay: 3, mix: 10, feedback: 7 });
    const y = run(p, 2 * SR);
    assert.ok(rms(y, SR, 2 * SR) < 1e-3);
  });

  it('con Feedback al tope autooscila solo (Handbook) y el recorte lo acota', () => {
    const p = makeProcessor({ delay: 3, mix: 10, feedback: 10 });
    const y = run(p, 4 * SR);
    const r = rms(y, 3 * SR, 4 * SR);
    assert.ok(r > 0.1, `rms ${r}`);
    assert.ok(peak(y) < 3, `pico ${peak(y)}`);
  });

  it('las repeticiones decaen con Feedback a 8', () => {
    const p = makeProcessor({ delay: 0, mix: 10, feedback: 8 });
    const y = run(p, SR / 2, (i) => (i >= 100 && i < 148 ? 0.5 : 0));
    const T = Math.round(M.delayForClock(M.clockFrequency(0, 0, O), O) * SR);
    const first = peak(y, 124 + T - 200, 124 + T + 200);
    const second = peak(y, 124 + 2 * T - 200, 124 + 2 * T + 200);
    assert.ok(second > 0.05 * first && second < first, `${first} → ${second}`);
  });
});

describe('Echo A.D.L. — CV por la matriz', () => {
  it('el CV de Delay alarga el retardo medido', () => {
    const p = makeProcessor({ delay: 5, mix: 10 });
    const cvVolts = 3;
    const y = run(p, SR, (i) => (i >= 100 && i < 148 ? 0.5 : 0), { delay: () => cvVolts / 4 });
    const expected = M.delayForClock(M.clockFrequency(5, cvVolts, O), O);
    const measured = (argPeak(y, 100 + Math.round(0.02 * SR)) - 124) / SR;
    assert.ok(Math.abs(measured - expected) < 0.002, `${measured} vs ${expected}`);
    assert.ok(expected > M.delayForClock(M.clockFrequency(5, 0, O), O));
  });

  it('un CV negativo de Mix abre el eco con el mando a 0', () => {
    const p = makeProcessor({ delay: 0, mix: 0 });
    const y = run(p, SR / 4, (i) => (i >= 100 && i < 148 ? 0.5 : 0), { mix: () => -24 / 4 });
    const at = argPeak(y, 100 + Math.round(0.02 * SR));
    assert.ok(Math.abs(y[at]) > 0.05, `eco ${y[at]}`);
  });
});

describe('Echo A.D.L. — ciclo de vida', () => {
  let p;
  beforeEach(() => { p = makeProcessor({ delay: 5, mix: 10, feedback: 5 }); });

  it('dormido devuelve silencio', () => {
    p.port.onmessage({ data: { type: 'setDormant', dormant: true } });
    const y = run(p, 1024, () => 0.5);
    assert.equal(peak(y), 0);
  });

  it('stop hace que process() devuelva false', () => {
    p.port.onmessage({ data: { type: 'stop' } });
    const o = [[new Float32Array(128)]];
    assert.equal(p.process([[new Float32Array(128)]], o, { delayCV: [0], mixCV: [0], level: [1] }), false);
  });

  it('processorOptions.initial*: arranca con los mandos en su sitio, sin rampa', () => {
    const q = new EchoADLProcessor({
      processorOptions: { initialDelay: 8, initialMix: 3, initialFeedback: 42 }
    });
    assert.deepEqual(q._target, { delay: 8, mix: 3, feedback: 10 });
    assert.deepEqual(q._smooth, q._target);
    assert.notStrictEqual(q._smooth, q._target);
    const d = new EchoADLProcessor({ processorOptions: { initialMix: 'x' } });
    assert.deepEqual(d._target, { delay: 5, mix: 0, feedback: 0 });
  });

  it('ignora valores no numéricos y recorta los mandos a 0-10', () => {
    p.port.onmessage({ data: { type: 'setDelay', value: 'x' } });
    assert.equal(p._target.delay, 5);
    p.port.onmessage({ data: { type: 'setFeedback', value: 42 } });
    assert.equal(p._target.feedback, 10);
  });

  it('si process() falla, da silencio, avisa una vez y sigue vivo', () => {
    const messages = [];
    p.port.postMessage = (m) => messages.push(m);
    p._runBbd = () => { throw new Error('fallo'); };
    const o = [[new Float32Array(128).fill(1)]];
    assert.equal(p.process([[new Float32Array(128)]], o, { delayCV: [0], mixCV: [0], level: [1] }), true);
    assert.equal(peak(o[0][0]), 0);
    p.process([[new Float32Array(128)]], o, { delayCV: [0], mixCV: [0], level: [1] });
    assert.deepEqual(messages.map(m => m.type), ['process-error']);
  });
});
