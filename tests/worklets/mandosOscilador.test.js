/**
 * Un mando de un oscilador girado a mano (F1i3b): va en línea recta hasta el último valor, la altura en octavas, y llega
 * en 50 ms, igual subiendo que bajando. Un MIDI girado despacio no hace escalones. De golpe, lo que ha de ir de golpe.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { AudioEngine } from '../../src/assets/js/core/engine.js';
import { applyOscStateImmediate } from '../../src/assets/js/core/oscillatorState.js';

globalThis.AudioWorkletProcessor ??= class { constructor() { this.port = { onmessage: null, postMessage() {} }; } };
globalThis.sampleRate ??= 48000;
let Oscilador;
const registrar = globalThis.registerProcessor;
globalThis.registerProcessor = (nombre, clase) => { if (nombre === 'synth-oscillator') Oscilador = clase; };
await import('../../src/assets/js/worklets/synthOscillator.worklet.js?mandos');
globalThis.registerProcessor = registrar;

const N = 128, BLOQUE_MS = 1000 * N / sampleRate;
const REPOSO = { frequency: 440, minFrequency: 1, maxFrequency: 20000, detune: 0, pulseWidth: 0.5, symmetry: 0.5, gain: 1, sineLevel: 1, sawLevel: 0, triLevel: 0, pulseLevel: 0 };
function oscilador(cambios = {}) {
  const osc = new Oscilador({ processorOptions: { mode: 'multi' } }), p = { ...REPOSO, ...cambios };
  /** Pasa `ms` y devuelve las muestras del mando `campo`. */
  const pasar = (ms, campo = '_smoothedFreq') => {
    const sale = [];
    for (let b = 0; b < Math.round(ms / BLOQUE_MS); b++) {
      osc.process([[]], [[new Float32Array(N)], [new Float32Array(N)]], Object.fromEntries(Object.entries(p).map(([k, v]) => [k, Float32Array.of(v)])));
      sale.push(...osc._blocks[campo]);
    }
    return sale;
  };
  pasar(200);
  return { osc, p, pasar };
}
const tarda = (sale, meta) => 1000 * sale.indexOf(Math.fround(meta)) / sampleRate;

describe('los mandos de los osciladores, al girarlos', () => {
  for (const [de, a] of [[440, 880], [880, 440], [100, 1600], [1600, 100]]) {
    it(`de ${de} a ${a} Hz en 50 ms, y a mitad de camino, a mitad de las octavas`, () => {
      const { p, pasar } = oscilador({ frequency: de });
      p.frequency = a;
      const f = pasar(100);
      assert.ok(Math.abs(tarda(f, a) - 50) < 0.1, `tarda ${tarda(f, a)} ms`);
      assert.ok(Math.abs(Math.log2(f[Math.round(0.025 * sampleRate)] / Math.sqrt(de * a))) < 0.01);
      assert.equal(f.at(-1), a, 'exacta');
    });
  }

  for (const [nombre, campo] of [['sineLevel', '_smoothedSineLevel'], ['sawLevel', '_smoothedSawLevel'], ['triLevel', '_smoothedTriLevel'], ['pulseLevel', '_smoothedPulseLevel'], ['symmetry', '_smoothedSymmetry']]) {
    it(`${nombre}, en 50 ms y sin un paso mayor que otro`, () => {
      const { p, pasar } = oscilador({ [nombre]: 1 });
      p[nombre] = 0;
      const v = pasar(100, campo);
      assert.ok(Math.abs(v.indexOf(0) / sampleRate * 1000 - 50) < 0.1);
      for (let i = 1; i < v.length; i++) assert.ok(v[i - 1] - v[i] < 1.01 / (0.05 * sampleRate));
    });
  }

  it('arrastrando, 50 ms desde el último valor, y sin pararse por el camino', () => {
    const { p, pasar } = oscilador({ frequency: 200 });
    const f = [];
    for (let i = 1; i <= 30; i++) { p.frequency = 200 * 2 ** (i / 30); f.push(...pasar(16)); }
    for (let i = 1; i < f.length; i++) assert.ok(f[i] > f[i - 1]);
    const fin = pasar(100);
    assert.ok(tarda(fin, 400) < 50 && tarda(fin, 400) > 30);
  });

  it('un MIDI despacio, un valor cada 80 ms: la altura no se para entre uno y otro; y el gesto siguiente, en 50', () => {
    const { p, pasar } = oscilador({ frequency: 200 });
    for (let i = 1; i <= 4; i++) { p.frequency = 200 * 2 ** (i / 8); pasar(80); }
    const f = [];
    for (let i = 5; i <= 12; i++) { p.frequency = 200 * 2 ** (i / 8); f.push(...pasar(80)); }
    for (let i = 1; i < f.length; i++) assert.ok(f[i] > f[i - 1], `se para en ${1000 * i / sampleRate} ms`);
    pasar(300);
    p.frequency = 300;
    assert.ok(Math.abs(tarda(pasar(100), 300) - 50) < 0.1);
  });

  it('cambiar de margen a media vuelta: la frecuencia salta, y no sigue la recta de antes', () => {
    const { p, pasar } = oscilador();
    p.frequency = 880; pasar(16);
    p.frequency = 44; p.minFrequency = 0.1;
    assert.ok(pasar(60).every(v => v === 44));
  });

  it('cargando, de golpe, aunque hubiera un mando a medio camino', () => {
    const { osc, p, pasar } = oscilador();
    p.frequency = 880; p.sineLevel = 0.2; pasar(16);
    osc.port.onmessage({ data: { type: 'deGolpe', si: true } });
    p.frequency = 100; p.sineLevel = 0.7;
    assert.ok(pasar(60).every(v => v === 100));
    assert.ok(pasar(8, '_smoothedSineLevel').every(v => v === Math.fround(0.7)));
  });

  describe('sin una mano (deshacer, un tutorial, reiniciar)', () => {
    const avisar = (osc, mandos) => osc.port.onmessage({ data: { type: 'alMomento', mandos } });
    for (const antes of [true, false]) it(`la altura, de golpe, y el nivel, en 5 ms y sin escalón, llegue el aviso ${antes ? 'antes' : 'después'} que el valor`, () => {
      const { osc, p, pasar } = oscilador(), mandos = { frequency: 880, sineLevel: Math.fround(0.2) };
      pasar(16);
      if (antes) { avisar(osc, mandos); pasar(8); }
      p.frequency = 880; p.sineLevel = 0.2;
      if (!antes) { pasar(BLOQUE_MS); avisar(osc, mandos); }
      const nivel = [...pasar(BLOQUE_MS, '_smoothedSineLevel')];
      assert.ok(osc._blocks._smoothedFreq.every(v => v === 880));
      nivel.push(...pasar(8, '_smoothedSineLevel'));
      assert.ok(Math.max(...nivel.slice(1).map((v, i) => Math.abs(v - nivel[i]))) < 0.005);
      assert.equal(nivel[Math.round(0.0051 * sampleRate)], Math.fround(0.2));
    });

    it('la mano que gira a la vez otro mando, o el mismo después, sigue suave', () => {
      const { osc, p, pasar } = oscilador();
      pasar(16);
      avisar(osc, { frequency: 880 });
      p.frequency = 880; p.sineLevel = 0.2;
      assert.ok(pasar(16, '_smoothedSineLevel').at(-1) > 0.6);
      p.frequency = 440;
      assert.ok(pasar(16).at(-1) > 600);
    });

    it('un aviso cuyo valor no llega, caduca', () => {
      const { osc, p, pasar } = oscilador();
      avisar(osc, { frequency: 880 });
      pasar(300);
      p.frequency = 880;
      assert.ok(pasar(16).at(-1) < 600);
    });
  });
});

describe('cómo le llegan al worklet', () => {
  it('sin rampa ni adelanto, menos el ancho de pulso, que lleva la suya', async () => {
    const pedido = [], parametro = (nombre) => ({ value: 0,
      cancelScheduledValues() { pedido.push([nombre, 'cancelar']); }, setValueAtTime(v, t) { pedido.push([nombre, 'valor', v, t]); }, setTargetAtTime() { pedido.push([nombre, 'rampa']); } });
    const antes = globalThis.AudioWorkletNode;
    globalThis.AudioWorkletNode = class { constructor() { const m = new Map(); this.parameters = { get: (n) => m.get(n) ?? m.set(n, parametro(n)).get(n) }; this.port = { postMessage() {} }; } connect() {} };
    try {
      const motor = Object.assign(Object.create(AudioEngine.prototype), { audioCtx: { currentTime: 3 }, workletReady: true });
      const nodo = motor.createMultiOscillator({});
      for (const n of ['Frequency', 'Symmetry', 'SineLevel', 'SawLevel', 'TriLevel', 'PulseLevel', 'PulseWidth']) nodo[`set${n}`](0.5);
    } finally { globalThis.AudioWorkletNode = antes; }
    assert.deepEqual(pedido, [...['frequency', 'symmetry', 'sineLevel', 'sawLevel', 'triLevel', 'pulseLevel'].map(n => [n, 'valor', 0.5, 3]), ['pulseWidth', 'rampa']]);
  });

  it('al poner el estado entero, el margen va detrás de la frecuencia: con él salta el worklet', () => {
    const orden = [];
    applyOscStateImmediate({ _useWorklet: true, osc: { setFrequency: () => orden.push('frecuencia'), setFrequencyLimits: () => orden.push('margen') } }, { freq: 100, rangeLow: true }, { currentTime: 0 });
    assert.deepEqual(orden, ['frecuencia', 'margen']);
  });
});
