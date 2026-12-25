/**
 * Los worklets que pueden tener algo a medias al quedarse sin pines dicen cuándo se quedan quietos,
 * que es cuando se les saca del grafo (utils/latido.js): antes, se cortaría algo.
 */
import { describe, it, before } from 'node:test';
import assert from 'node:assert/strict';
import { envelopeShaperConfig, outputChannelConfig } from '../../src/assets/js/configs/index.js';

const N = 128;
const hechos = {};

before(async () => {
  globalThis.sampleRate = 48000;
  globalThis.currentFrame = 0;
  globalThis.AudioWorkletProcessor = class {
    constructor() { this.port = { sent: [], postMessage(m) { this.sent.push(m); } }; }
  };
  globalThis.registerProcessor = (nombre, clase) => { hechos[nombre] = clase; };
  for (const f of ['outputChannel', 'envelopeShaper', 'sequencer']) await import(`../../src/assets/js/worklets/${f}.worklet.js?quieto`);
});

const manda = (p, data) => p.port.onmessage({ data });
const quietos = (p) => p.port.sent.filter(m => m.type === 'quieto').map(m => m.turno);
const salidas = (cuantas, canales = 1) => Array.from({ length: cuantas }, () => Array.from({ length: canales }, () => new Float32Array(N)));

describe('avisaQuieto', () => {
  it('el canal de salida contesta cuando ya no da nada, y no mientras le entre algo', () => {
    const p = new hechos['output-channel']({ processorOptions: outputChannelConfig.circuito });
    const mandos = { fader: [0], filtro: [0], abierto: [1], pan: [0] };
    const bloque = (v) => { const s = salidas(4); p.process(v === null ? [[], []] : [[new Float32Array(N).fill(v)], []], s, mandos); return Math.max(...s[1][0].map(Math.abs)); };
    for (let i = 0; i < 50; i++) bloque(0.5);
    manda(p, { type: 'avisaQuieto', turno: 3 });
    for (let i = 0; i < 400; i++) bloque(0.5);
    assert.deepEqual(quietos(p), []);
    let ultimo = 0;
    for (let i = 0; i < 48000 && !quietos(p).length; i++) ultimo = bloque(null);
    assert.deepEqual(quietos(p), [3]);
    assert.equal(ultimo, 0);
    for (let i = 0; i < 400; i++) bloque(null);
    assert.deepEqual(quietos(p), [3], 'una sola vez por pregunta');
  });

  it('la envolvente espera a que acabe el ciclo y se apague el piloto; en Free Run no contesta nunca', () => {
    const { circuito, signalLevelCurve, ramps } = envelopeShaperConfig;
    const p = new hechos['envelope-shaper']({ processorOptions: { circuito, logBase: signalLevelCurve.logBase, ramps } });
    const pasa = (n) => { for (let i = 0; i < n; i++) p.process([], salidas(2)); };
    manda(p, { type: 'gate', value: true });
    manda(p, { type: 'avisaQuieto', turno: 1 });
    pasa(2000);
    assert.deepEqual(quietos(p), []);
    manda(p, { type: 'gate', value: false });
    pasa(20000);
    assert.deepEqual(quietos(p), [1]);
    assert.equal(p.port.sent.filter(m => m.type === 'active').at(-1).value, false);
    manda(p, { type: 'setMode', value: 1 });
    manda(p, { type: 'avisaQuieto', turno: 2 });
    pasa(5000);
    assert.deepEqual(quietos(p), [1]);
  });

  it('el reloj del secuenciador va, al volver, por donde iría si no se le hubiera apartado', () => {
    const canales = 20;
    const uno = new hechos.sequencer({ processorOptions: {} }), otro = new hechos.sequencer({ processorOptions: {} });
    const bloque = (p) => p.process([], salidas(1, canales), {});
    for (const p of [uno, otro]) {
      manda(p, { type: 'setClockRate', value: 6 });
      manda(p, { type: 'setDormant', value: true });
    }
    manda(uno, { type: 'avisaQuieto', turno: 1 });
    globalThis.currentFrame = 0;
    for (let b = 0; b < 5000; b++, globalThis.currentFrame += N) {
      // A mitad, otro reloj: lo de antes cuenta con el suyo
      if (b === 3000) for (const p of [uno, otro]) manda(p, { type: 'setClockRate', value: 4 });
      if (!quietos(uno).length || b >= 4000) bloque(uno);
      bloque(otro);
    }
    assert.deepEqual(quietos(uno), [1]);
    const falta = Math.abs(uno._clockPhase - otro._clockPhase);
    assert.ok(Math.min(falta, 1 - falta) < 1e-6, `${uno._clockPhase} y ${otro._clockPhase}`);
  });
});
