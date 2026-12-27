/**
 * El navegador calcula el sonido en bloques de 128 muestras, pero se le pueden pedir más largos (renderSizeHint). Cada
 * worklet, con la misma entrada en bloques de 128, de 256 y de 512: ha de dar lo mismo, y avisar de lo mismo.
 *
 * Un worklet nuevo ha de apuntarse en CASOS (o en APARTE, si aquí no se puede juzgar), o el primer test falla.
 * Los parámetros por bloque (`k-rate`) van aquí quietos: con ellos moviéndose, el paso sí crece con el bloque.
 */
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

import { clasesDe } from '../mocks/motorDeAudio.js';
import * as configs from '../../src/assets/js/configs/index.js';
import envelopeShaperConfig from '../../src/assets/js/configs/modules/envelopeShaper.config.js';
import { opcionesDelWorklet } from '../../src/assets/js/utils/filtroD100.js';
import { initialControls, scopeSettings } from '../../src/assets/js/modules/oscilloscopeModel.js';

const FS = 48000;
const LARGO = 512 * 120;
const TAMANOS = [128, 256, 512];
// ANTES=<carpeta con los worklets de otra versión>: además, que con 128 den lo mismo que aquellos, sin tolerancia
const AHORA = fileURLToPath(new URL('../../src/assets/js/worklets', import.meta.url));

const azar = (semilla) => { let s = semilla; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; };
const seno = (hz, v) => (n) => v * Math.sin(2 * Math.PI * hz * n / FS);
const pulsos = (cada, ancho, v = 1.25) => (n) => (n % cada < ancho ? v : 0);
const aRatos = (f) => (n) => (n % 20000 < 9001 ? f(n) : 0);

/** nombre: { fichero, opciones, salidas (canales de cada una), entradas, parametros (función: se mueve), mensajes por muestra, tolerancia } */
const CASOS = {
  'echo-adl': { opciones: { initialDelay: 3, initialMix: 5, initialFeedback: 6 }, entradas: [aRatos(seno(330, 0.8))], parametros: { delayCV: seno(3, 0.2), mixCV: 0, level: 0.8 } },
  'envelope-follower': { opciones: { initialLevel: 9 }, entradas: [aRatos(seno(330, 0.8))] },
  'envelope-shaper': { opciones: () => ({ circuito: envelopeShaperConfig.circuito, logBase: envelopeShaperConfig.signalLevelCurve.logBase, ramps: envelopeShaperConfig.ramps }), salidas: [1, 1], entradas: [seno(440, 0.8), null, pulsos(9001, 4000), null, seno(2, 0.3)], mensajes: { 0: [['setMode', 1], ['setAttack', 3], ['setDecay', 4], ['setSustain', 6], ['setRelease', 4], ['setEnvelopeLevel', 5], ['setSignalLevel', 8]].map(([type, value]) => ({ type, value })) } },
  'frequency-meter': { opciones: { initialFunction: 0, initialRange: 0 }, entradas: [seno(1234, 1)] },
  keyboard: { opciones: () => configs.keyboardConfig?.audio, salidas: [3], entradas: [], mensajes: { 1024: { type: 'noteOn', note: 60, velocity: 90 }, 9216: { type: 'noteOn', note: 67, velocity: 40 }, 20480: { type: 'noteOff', note: 67 }, 20992: { type: 'noteOff', note: 60 } } },
  'noise-generator': { opciones: () => configs.noiseConfig, entradas: [], parametros: { colour: 0.3, level: 0.8 } },
  'output-channel': { opciones: () => configs.outputChannelConfig.circuito, salidas: [1, 1, 1, 1], entradas: [seno(330, 0.8), seno(5, 0.4)], parametros: { fader: -3, filtro: 0.4, abierto: 1, pan: -0.3 } },
  'pitch-to-voltage-converter': { opciones: () => configs.pitchToVoltageConverterConfig, entradas: [(n) => (n < 40000 ? 0.8 * Math.sin(n * n / 4e6 + n / 20) : 0)], parametros: { spread: 0.7 } },
  'random-cv': { opciones: () => configs.randomVoltageConfig ?? configs.randomCVConfig, salidas: [1, 1, 1], entradas: [], parametros: { mean: 3, variance: 0.5, voltage1: 0.8, voltage2: 0.6, key: 0.7 } },
  'ring-modulator': { opciones: () => configs.ringModulatorConfig, entradas: [seno(330, 0.8), seno(210, 0.8)], parametros: { level: 0.8 } },
  'scope-capture': { opciones: () => ({ ...configs.oscilloscopeConfig, settings: scopeSettings(initialControls(configs.oscilloscopeConfig)) }), entradas: [seno(330, 0.8), null], avisosAparte: true },
  sequencer: { salidas: [13], entradas: [pulsos(2001, 700), null, null, null, null, seno(1, 1)], mensajes: { 0: { type: 'button', value: 'runForward' } } },
  'slew-limiter': { opciones: { initialRate: 7 }, entradas: [pulsos(5000, 2500)], parametros: { slewCV: seno(2, 0.3) } },
  'spring-reverb': { opciones: () => configs.reverberationConfig, entradas: [pulsos(9000, 200)], parametros: { mixControl: seno(2, 0.5), level: 0.8 } },
  'synthi-filter': { opciones: () => opcionesDelWorklet(configs.filterConfig.lowPass), entradas: [seno(330, 0.8)], parametros: { cutoffControl: seno(2, 0.8), response: 7, level: 0.8 } },
  'synth-oscillator': {
    opciones: { mode: 'multi', frequency: 440 }, salidas: [1, 1], entradas: [pulsos(3001, 1500)],
    parametros: { frequency: (n) => (n < 20000 ? 440 : 880), minFrequency: 0.01, maxFrequency: 22050, detune: seno(3, 200), pulseWidth: 0.3, symmetry: 0.6, gain: 1, sineLevel: 0.5, sawLevel: 0.4, triLevel: 0.6, pulseLevel: 0.3 }
  }
};
/** Estos tienen los tres tamaños en su propio test. */
const APARTE = ['cruce', 'entradasMulticanal', 'recordingCapture'];

const FICHEROS = readdirSync(AHORA).filter(f => f.endsWith('.worklet.js'));
const deVerdad = { azar: Math.random, sr: globalThis.sampleRate, frame: Object.getOwnPropertyDescriptor(globalThis, 'currentFrame') };
let clases, deAntes;
const deQuien = {};
before(async () => {
  globalThis.sampleRate = FS;
  globalThis.AudioWorkletProcessor = class { constructor() { this.port = { sent: [], postMessage(m) { this.sent.push(structuredClone(m)); } }; } };
  const todas = async (carpeta) => {
    const c = {};
    for (const f of FICHEROS) { const suyas = await clasesDe(path.join(carpeta, f)); for (const n in suyas) deQuien[n] = f.split('.')[0]; Object.assign(c, suyas); }
    return c;
  };
  clases = await todas(AHORA);
  if (process.env.ANTES) deAntes = await todas(process.env.ANTES);
});
after(() => {
  Math.random = deVerdad.azar;
  globalThis.sampleRate = deVerdad.sr;
  if (deVerdad.frame) Object.defineProperty(globalThis, 'currentFrame', deVerdad.frame); else delete globalThis.currentFrame;
});

function correr(nombre, bloque, de = clases) {
  const { opciones, salidas = [1], entradas, parametros = {}, mensajes = {} } = CASOS[nombre];
  Math.random = azar(7);
  const nodo = new de[nombre]({ processorOptions: typeof opciones === 'function' ? opciones() : opciones });
  const canales = salidas.flatMap(n => Array.from({ length: n }, () => new Float32Array(LARGO)));
  for (let n = 0; n < LARGO; n += bloque) {
    Object.defineProperty(globalThis, 'currentFrame', { configurable: true, value: n });
    const llena = (f) => Float32Array.from({ length: bloque }, (_, i) => f(n + i));
    for (const data of [mensajes[n] ?? []].flat()) nodo.port.onmessage({ data });
    const sale = salidas.map(c => Array.from({ length: c }, () => new Float32Array(bloque)));
    const pone = Object.fromEntries(Object.entries(parametros).map(([k, v]) => [k, typeof v === 'function' ? llena(v) : Float32Array.of(v)]));
    nodo.process(Array.from({ length: Math.max(8, entradas.length) }, (_, k) => (entradas[k] ? [llena(entradas[k])] : [])), sale, pone);
    sale.flat().forEach((x, c) => canales[c].set(x, n));
  }
  Math.random = deVerdad.azar;
  return { canales, avisos: nodo.port.sent };
}

const mayor = (a, b) => {
  let d = 0, pico = 0;
  a.canales.forEach((x, c) => x.forEach((v, i) => { d = Math.max(d, Number.isFinite(b.canales[c][i]) ? Math.abs(v - b.canales[c][i]) : Infinity); pico = Math.max(pico, Math.abs(v)); }));
  return { d, pico };
};

describe('con bloques de 256 y de 512, cada worklet da lo mismo que con 128', () => {
  it('no falta ninguno', () => {
    const vistos = Object.keys(CASOS).map(n => deQuien[n]);
    assert.deepEqual([...vistos, ...APARTE].sort(), FICHEROS.map(f => f.split('.')[0]).sort());
  });

  for (const nombre of Object.keys(CASOS)) {
    it(nombre, () => {
      const [corto, ...largos] = TAMANOS.map(b => correr(nombre, b));
      for (const [k, largo] of largos.entries()) {
        const { d, pico } = mayor(corto, largo);
        if (process.env.CIFRAS) console.log(nombre, TAMANOS[k + 1], 'pico', pico, 'diferencia', d, 'avisos', corto.avisos.length, largo.avisos.length);
        if (!['frequency-meter', 'scope-capture'].includes(nombre)) assert.ok(pico > 0.01, 'no ha sonado nada: así no se comprueba nada');
        assert.ok(d <= (CASOS[nombre].tolerancia ?? 1e-6), `con ${TAMANOS[k + 1]} se aparta ${d}`);
        assert.ok(!largo.avisos.some(m => m.type === 'process-error'), JSON.stringify(largo.avisos.at(-1)));
        if (!CASOS[nombre].avisosAparte) assert.deepEqual(largo.avisos.map(m => m.type + m.value + m.count), corto.avisos.map(m => m.type + m.value + m.count));
      }
      if (deAntes) {
        const antes = correr(nombre, 128, deAntes);
        assert.equal(mayor(corto, antes).d, 0);
        assert.deepEqual(corto.avisos, antes.avisos);
      }
    });
  }

  it('el osciloscopio sin nada enchufado: su tiempo corre igual', () => {
    const nodos = TAMANOS.map(() => new clases['scope-capture']({ processorOptions: CASOS['scope-capture'].opciones() }));
    nodos.forEach((nodo, k) => { for (let n = 0; n < 5120; n += TAMANOS[k]) nodo.process([[], []], [[new Float32Array(TAMANOS[k])]], {}); });
    assert.deepEqual(nodos.map(n => n.time), [5120, 5120, 5120]);
  });

  it('la grabación: una pista sin nada va llena de ceros, tan larga como las otras', () => {
    for (const b of TAMANOS) {
      const nodo = new clases['recording-capture-processor']({ processorOptions: { channelCount: 2 } });
      nodo.port.onmessage({ data: { command: 'start' } });
      nodo.channelCount = 2;
      nodo.process([[new Float32Array(b).fill(1)]], [], {});
      const { channels } = nodo.port.sent.find(m => m.type === 'samples');
      assert.deepEqual(channels.map(c => c.length), [b, b]);
    }
  });
});
