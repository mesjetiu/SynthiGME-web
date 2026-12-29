/**
 * Batalla: cada worklet del sonido, a golpes y sin navegador. Mandos en sus extremos y a saltos, entradas vacías, a cero,
 * enormes, NaN e infinitas, mensajes a destiempo y mal formados, dormir y despertar en medio; a 44100, 48000 y 96000 y con
 * bloques de 128, 256 y 512. Todo sale de una semilla: un fallo se repite.
 *
 * Se vigila que de números buenos no salga nunca uno malo ni un nivel disparado, que nadie deje de vivir, que tras la paliza
 * suene como uno recién hecho, y que ni el tono ni el nivel cambien con la frecuencia de muestreo.
 *
 * SEMILLAS=200 node --test tests/worklets/batalla.test.js   una noche entera de golpes, en vez de los tres de siempre
 * CIFRAS=1   lo que ha dado cada uno
 */
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';

import { clasesDe } from '../mocks/motorDeAudio.js';
import * as configs from '../../src/assets/js/configs/index.js';
import { opcionesDelWorklet } from '../../src/assets/js/utils/filtroD100.js';

const SEMILLAS = Number(process.env.SEMILLAS) || 3;
const FRECUENCIAS = [44100, 48000, 96000];
const BLOQUES = [128, 256, 512];
/** Lo que se aguanta de más tras una muestra rota: los bloques que tarda en limpiarse. */
const PARA_LIMPIARSE = 4;

const azar = (semilla) => { let s = semilla >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
const seno = (hz, v, mas = 0) => (t) => mas + v * Math.sin(2 * Math.PI * hz * t);
const cuadrada = (hz, v) => (t) => ((t * hz) % 1 < 0.5 ? v : 0);
const dormir = (d) => ({ type: 'setDormant', dormant: d });
const mandos = (o) => Object.entries(o).map(([type, value]) => ({ type, value }));

/**
 * nombre: { fichero, clase, opciones, salidas (canales de cada una), entradas (cuántas), mensajes(r) (uno al azar), tope (lo más que
 * puede dar con entradas de hasta 1000 unidades), y `normal`: lo que se le pone para oírlo, por segundos }
 */
const DIALES_ENV = ['setDelay', 'setAttack', 'setDecay', 'setSustain', 'setRelease', 'setEnvelopeLevel', 'setSignalLevel'];
const BOTONES = ['masterReset', 'runForward', 'runReverse', 'stop', 'resetSequence', 'stepForward', 'stepReverse', 'testOP'];
const filtro = (paso) => ({
  fichero: 'synthiFilter', clase: 'synthi-filter', opciones: () => opcionesDelWorklet(configs.filterConfig[paso]), entradas: 1, tope: 3.2,
  normal: { entradas: [null], parametros: { cutoffControl: 0, response: 10, level: 1 }, tono: true }
});
const CASOS = {
  'canal de salida': {
    fichero: 'outputChannel', clase: 'output-channel', opciones: () => configs.outputChannelConfig.circuito, salidas: [1, 1, 1, 1], entradas: 2, tope: 3.2,
    mensajes: () => ({ type: 'enableMeter' }), normal: { entradas: [seno(330, 0.8), seno(5, 0.4)], parametros: { fader: -3, filtro: 0.4, abierto: 1, pan: -0.3 }, tono: true }
  },
  oscilador: {
    fichero: 'synthOscillator', clase: 'synth-oscillator', opciones: () => ({ mode: 'multi', frequency: 440 }), salidas: [1, 1], entradas: 1, tope: 8,
    mensajes: (r) => [{ type: 'resetPhase' }, { type: 'deGolpe', si: r() < 0.5 }][r() * 2 | 0], alFinal: [{ type: 'deGolpe', si: false }],
    normal: { entradas: [null], parametros: { frequency: 441.7, detune: 300, pulseWidth: 0.3, sineLevel: 0.5, sawLevel: 0.4, triLevel: 0.6, pulseLevel: 0.3 }, tono: true }
  },
  'filtro de paso bajo': filtro('lowPass'),
  'filtro de paso alto': filtro('highPass'),
  envolvente: {
    fichero: 'envelopeShaper', clase: 'envelope-shaper', salidas: [1, 1], entradas: 8, tope: 3.2,
    opciones: () => { const { circuito, signalLevelCurve, ramps } = configs.envelopeShaperConfig; return { circuito, logBase: signalLevelCurve.logBase, ramps }; },
    mensajes: (r) => (r() < 0.2 ? { type: 'setMode', value: r() * 5 | 0 } : r() < 0.2 ? { type: 'gate', value: r() < 0.5 }
      : { type: DIALES_ENV[r() * 7 | 0], value: [0, 10, r() * 10, -5][r() * 4 | 0], deGolpe: [undefined, true, 'momento'][r() * 3 | 0] }),
    normal: { entradas: [seno(440, 0.8)], // Por Gated antes de Free Run: ahí puede haberse quedado parada (design/caza-bugs-2026-12/sonido.md, «Apuntado»)
      mensajes: [...mandos({ gate: false, setMode: 2 }), ...mandos({ setMode: 1, setDelay: 0, setAttack: 3, setDecay: 3, setSustain: 0, setRelease: 3, setEnvelopeLevel: 5, setSignalLevel: 8 })], tono: true }
  },
  secuenciador: {
    fichero: 'sequencer', clase: 'sequencer', salidas: [13], entradas: 8, tope: 5, dormir: (value) => ({ type: 'setDormant', value }),
    mensajes: (r) => [{ type: 'button', value: BOTONES[r() * 8 | 0] }, { type: 'setClockRate', value: r() * 10 }, { type: 'setRunClock', value: r() < 0.5 },
      { type: 'setKnob', knob: 'voltageA', value: r() * 10 }, { type: 'setSwitch', switch: 'abKey1', value: r() < 0.5 }][r() * 5 | 0],
    normal: { entradas: [], mensajes: [{ type: 'setRunClock', value: true }, { type: 'setClockRate', value: 8 }], canal: 12, tono: true }
  },
  'modulador de anillo': {
    fichero: 'ringModulator', clase: 'ring-modulator', opciones: () => configs.ringModulatorConfig, entradas: 2, tope: 3.2,
    normal: { entradas: [seno(330, 1.5), seno(210, 1.5)], parametros: { level: 0.8 }, tono: true }
  },
  'reverberación': {
    fichero: 'springReverb', clase: 'spring-reverb', opciones: () => configs.reverberationConfig, entradas: 1, tope: 3.2,
    normal: { entradas: [seno(330, 0.4)], parametros: { mixControl: -1, level: 0.8 }, tono: true, asienta: 4, margen: 1 }   // a 44100 los muelles van a 11025: un seno fijo cae en otro punto de su peine
  },
  eco: {
    fichero: 'echoADL', clase: 'echo-adl', opciones: () => ({ initialDelay: 3, initialMix: 5, initialFeedback: 6 }), entradas: 1, tope: 3.2,
    mensajes: (r) => ({ type: ['setDelay', 'setMix', 'setFeedback'][r() * 3 | 0], value: r() * 10, deGolpe: [undefined, true, 'momento'][r() * 3 | 0] }),
    normal: { entradas: [seno(330, 0.8)], parametros: { level: 0.8 }, mensajes: mandos({ setDelay: 2, setMix: 6, setFeedback: 2 }), tono: true, asienta: 4 }
  },
  'altura a voltaje': {
    fichero: 'pitchToVoltageConverter', clase: 'pitch-to-voltage-converter', opciones: () => configs.pitchToVoltageConverterConfig, entradas: 1, tope: 5,
    normal: { entradas: [seno(660, 0.8)], parametros: { spread: 1 }, asienta: 3 }
  },
  azar: {
    fichero: 'randomCV', clase: 'random-cv', opciones: () => configs.randomVoltageConfig ?? configs.randomCVConfig, salidas: [1, 1, 1], entradas: 0, tope: 3.2,
    normal: { entradas: [], parametros: { mean: 12, variance: 0, voltage1: 1, voltage2: 1, key: 1 }, canal: 2, tono: true }
  },
  ruido: {
    fichero: 'noiseGenerator', clase: 'noise-generator', opciones: () => configs.noiseConfig, entradas: 0, tope: 3.2,
    normal: { entradas: [], parametros: { colour: -0.8, level: 0.7 } }
  }
};

const deVerdad = { azar: Math.random, sr: globalThis.sampleRate, frame: Object.getOwnPropertyDescriptor(globalThis, 'currentFrame') };
const clases = {};
before(async () => {
  globalThis.sampleRate = 48000;
  globalThis.AudioWorkletProcessor = class { constructor() { this.port = { sent: [], postMessage(m) { this.sent.push(m); } }; } };
  for (const f of new Set(Object.values(CASOS).map(c => c.fichero))) {
    Object.assign(clases, await clasesDe(fileURLToPath(new URL(`../../src/assets/js/worklets/${f}.worklet.js`, import.meta.url))));
  }
});
after(() => {
  Math.random = deVerdad.azar;
  globalThis.sampleRate = deVerdad.sr;
  if (deVerdad.frame) Object.defineProperty(globalThis, 'currentFrame', deVerdad.frame); else delete globalThis.currentFrame;
});

/** Un worklet en marcha. Los parámetros le llegan como los da el navegador: dentro de sus márgenes, y nunca NaN. */
class EnMarcha {
  constructor(caso, fs, bloque, semilla) {
    Object.assign(this, { caso, fs, bloque, cuadro: 0, dados: azar(semilla) });
    this.clase = clases[caso.clase];
    this.descriptores = this.clase.parameterDescriptors ?? [];
    this.dentro(() => { this.nodo = new this.clase({ processorOptions: caso.opciones?.() ?? {} }); });
  }
  dentro(f) {
    globalThis.sampleRate = this.fs;
    Object.defineProperty(globalThis, 'currentFrame', { configurable: true, value: this.cuadro });
    Math.random = this.dados;
    try { return f(); } finally { Math.random = deVerdad.azar; }
  }
  mensaje(data) { this.dentro(() => this.nodo.port.onmessage({ data })); }
  duerme(si) { this.mensaje((this.caso.dormir ?? dormir)(si)); }
  /** `entradas`: un Float32Array o nada por entrada; `pone`: de cada parámetro, un número o una función de la muestra. */
  corre(entradas, pone = {}) {
    const n = this.bloque;
    const sale = (this.caso.salidas ?? [1]).map(c => Array.from({ length: c }, () => new Float32Array(n)));
    const parametros = {};
    for (const { name, defaultValue, minValue, maxValue, automationRate } of this.descriptores) {
      const v = pone[name] ?? defaultValue;
      const uno = (x) => (Number.isNaN(x) ? defaultValue : Math.min(maxValue, Math.max(minValue, x)));
      parametros[name] = typeof v === 'function' && automationRate !== 'k-rate' ? Float32Array.from({ length: n }, (_, i) => uno(v(i))) : Float32Array.of(uno(typeof v === 'function' ? v(0) : v));
    }
    const vive = this.dentro(() => this.nodo.process(entradas.map(x => (x ? [x] : [])), sale, parametros));
    this.cuadro += n;
    return { vive, canales: sale.flat() };
  }
  /** Segundos de lo normal; devuelve un canal seguido. */
  normal(segundos, { entradas, parametros, canal = 0 }) {
    const bloques = Math.ceil(segundos * this.fs / this.bloque);
    const suena = new Float32Array(bloques * this.bloque);
    for (let b = 0; b < bloques; b++) {
      const llenas = Array.from({ length: this.caso.entradas }, (_, k) => (entradas[k] ? Float32Array.from({ length: this.bloque }, (_, i) => entradas[k]((this.cuadro + i) / this.fs)) : null));
      suena.set(this.corre(llenas, parametros).canales[canal], b * this.bloque);
    }
    return suena;
  }
}

/** Lo que entra en una pelea: cada clase, para un bloque. */
const ENTRADAS = {
  vacia: () => null,
  cero: () => () => 0,
  constante: (r) => { const v = r() * 6 - 3; return () => v; },
  ruido: (r) => () => r() * 4 - 2,
  golpes: (r) => { const v = r() * 60 - 30; return () => (r() < 0.05 ? v : -v); },
  fuerte: (r) => () => (r() * 2 - 1) * 1000,
  enorme: (r) => { const v = [1e6, 1e20, 3e38][r() * 3 | 0]; return () => (r() < 0.5 ? v : -v); },
  diminuta: (r) => () => (r() - 0.5) * 1e-40,
  rota: (r) => () => [NaN, Infinity, -Infinity, 0.5][r() * 4 | 0],
  unaRota: (r) => { const cual = r() < 0.5 ? 127 : r() * 128 | 0; const mala = [NaN, Infinity, -Infinity][r() * 3 | 0]; return (i) => (i === cual ? mala : 0.5); }
};
const BUENAS = ['vacia', 'cero', 'constante', 'ruido', 'golpes', 'fuerte', 'diminuta'];

const eleccion = (r, lista) => lista[r() * lista.length | 0];
function parametroAlAzar(r, { minValue: a, maxValue: b, defaultValue }) {
  return eleccion(r, [a, b, defaultValue, a + (b - a) * r(), () => (r() < 0.5 ? a : b), () => a + (b - a) * r(), () => NaN, (i) => a + (b - a) * ((i % 100) / 100)]);
}

function pelear(caso, fs, bloque, semilla, clasesDeEntrada, vigila) {
  const r = azar(semilla);
  const w = new EnMarcha(caso, fs, bloque, semilla + 1);
  let desde = PARA_LIMPIARSE;               // bloques desde la última muestra rota
  let entra = [], pone = {};
  for (let b = 0; b < 250; b++) {
    if (r() < 0.25) entra = Array.from({ length: caso.entradas }, () => eleccion(r, clasesDeEntrada));
    if (r() < 0.2) pone = Object.fromEntries(w.descriptores.map(d => [d.name, parametroAlAzar(r, d)]));
    if (r() < 0.06) w.duerme(r() < 0.5);
    if (caso.mensajes) while (r() < 0.2) w.mensaje(caso.mensajes(r));
    if (r() < 0.02) w.mensaje({ type: 'algo que no existe', value: NaN });
    const llenas = entra.map(k => { const f = ENTRADAS[k](r); return f && Float32Array.from({ length: bloque }, (_, i) => f(i)); });
    desde = entra.some(k => k === 'rota' || k === 'unaRota') ? 0 : desde + 1;
    const { vive, canales } = w.corre(llenas, pone);
    assert.equal(vive, true, `bloque ${b}: deja de vivir`);
    if (desde >= PARA_LIMPIARSE) vigila(canales, b, entra, w);
  }
  w.duerme(false);
  for (const m of caso.alFinal ?? []) w.mensaje(m);
  return w;
}

const eficaz = (x) => { let s = 0; for (const v of x) s += v * v; return Math.sqrt(s / x.length); };
const media = (x) => x.reduce((a, b) => a + b, 0) / x.length;
const db = (a, b) => 20 * Math.log10(a / b);
/** Hercios, por los cruces hacia arriba de su media, con las esquinas del ruido alisadas. */
function hercios(x, fs) {
  const m = media(x), margen = 0.1 * eficaz(x.map(v => v - m));
  let abajo = false, primero = NaN, ultimo = NaN, veces = -1;
  for (let i = 1; i < x.length; i++) {
    if (x[i] - m < -margen) abajo = true;
    else if (abajo && x[i] - m > margen) { abajo = false; veces++; ultimo = i; if (Number.isNaN(primero)) primero = i; }
  }
  return veces > 0 ? veces * fs / (ultimo - primero) : 0;
}

describe('batalla: los worklets del sonido, a golpes', () => {
  for (const [nombre, caso] of Object.entries(CASOS)) {
    it(`${nombre}: de números buenos, nunca uno malo ni un nivel disparado`, () => {
      let pico = 0;
      for (let s = 1; s <= SEMILLAS; s++) for (const [k, fs] of FRECUENCIAS.entries()) {
        const bloque = BLOQUES[(s + k) % 3];
        pelear(caso, fs, bloque, 1000 * s + k, BUENAS, (canales, b, entra, w) => {
          for (const [c, x] of canales.entries()) for (let i = 0; i < x.length; i++) {
            if (!Number.isFinite(x[i])) assert.fail(`semilla ${s}, ${fs} Hz, bloque ${b}, canal ${c}, muestra ${i}: ${x[i]}; entraba ${entra}`);
            if (Math.abs(x[i]) > pico) pico = Math.abs(x[i]);
          }
          assert.ok(!w.nodo.port.sent.some(m => m.type === 'process-error'), JSON.stringify(w.nodo.port.sent.at(-1)));
        });
      }
      if (process.env.CIFRAS) console.log(nombre, 'pico', pico);
      assert.ok(pico <= caso.tope, `llega a ${pico}, y su tope es ${caso.tope}`);
    });

    it(`${nombre}: tras números enormes, NaN e infinitos, suena como uno recién hecho`, () => {
      const { normal } = caso;
      const { asienta = 1.5 } = normal;
      for (let s = 1; s <= SEMILLAS; s++) {
        const fs = FRECUENCIAS[s % 3], bloque = BLOQUES[(s + 1) % 3];
        const roto = pelear(caso, fs, bloque, 7000 * s, caso.entradas ? Object.keys(ENTRADAS) : BUENAS, (canales, b, entra) => {
          for (const x of canales) for (const v of x) if (!Number.isFinite(v)) assert.fail(`semilla ${s}, bloque ${b}: sigue en ${v}; entraba ${entra}`);
        });
        const [a, b] = [roto, new EnMarcha(caso, fs, bloque, 5)].map((w) => {
          for (const m of normal.mensajes ?? []) w.mensaje(m);
          w.normal(asienta, normal);
          return w.normal(1, normal);
        });
        if (process.env.CIFRAS) console.log(nombre, s, 'nuevo', eficaz(b), hercios(b, fs), 'tras la paliza', eficaz(a), hercios(a, fs));
        assert.ok(eficaz(b) > 0.01, 'el nuevo no suena: así no se comprueba nada');
        assert.ok(Math.abs(db(eficaz(a), eficaz(b))) < 1, `semilla ${s}: uno nuevo da ${eficaz(b)}, y este ${eficaz(a)}`);
      }
    });

    it(`${nombre}: el mismo nivel${caso.normal.tono ? ' y el mismo tono' : ''} a 44100, 48000 y 96000`, () => {
      const { normal } = caso;
      const [a, ...otros] = FRECUENCIAS.map((fs) => {
        const w = new EnMarcha(caso, fs, 128, 5);
        for (const m of normal.mensajes ?? []) w.mensaje(m);
        w.normal(normal.asienta ?? 1.5, normal);
        const x = w.normal(2, normal);
        return { fs, nivel: eficaz(x), hz: hercios(x, fs) };
      });
      if (process.env.CIFRAS) console.log(nombre, [a, ...otros].map(o => `${o.fs}: ${o.nivel.toFixed(4)} ${o.hz.toFixed(2)} Hz`).join('  '));
      for (const o of otros) {
        assert.ok(Math.abs(db(o.nivel, a.nivel)) < (normal.margen ?? 0.5), `a ${o.fs}, ${db(o.nivel, a.nivel).toFixed(2)} dB`);
        if (normal.tono) assert.ok(Math.abs(1200 * Math.log2(o.hz / a.hz)) < 5, `a ${o.fs}, ${o.hz} Hz, y a ${a.fs}, ${a.hz}`);
      }
    });
  }

  it('canal de salida: una muestra rota no llega a la aguja, que no volvería a moverse', () => {
    const w = new EnMarcha(CASOS['canal de salida'], 48000, 128, 1);
    w.mensaje({ type: 'enableMeter' });
    w.corre([new Float32Array(128).fill(NaN), null]);
    w.normal(2, CASOS['canal de salida'].normal);
    const medidas = w.nodo.port.sent.filter(m => m.type === 'meter');
    assert.ok(medidas.length > 3);
    for (const { peak, rms, signal, dc } of medidas) assert.ok(Number.isFinite(peak + rms + signal + dc), JSON.stringify({ peak, rms, signal, dc }));
  });

  it('eco: un retardo que no es un número no lo deja dando vueltas, y luego suena', () => {
    const caso = CASOS.eco, w = new EnMarcha(caso, 48000, 128, 1);
    w.dentro(() => w.nodo.process([[new Float32Array(128)]], [[new Float32Array(128)]], { delayCV: Float32Array.of(NaN), mixCV: Float32Array.of(0), level: Float32Array.of(1) }));
    assert.ok(eficaz(w.normal(1, caso.normal)) > 0.1);
  });
});
