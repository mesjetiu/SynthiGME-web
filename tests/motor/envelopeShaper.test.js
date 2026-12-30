// La envolvente del motor en C++ (motor/envelopeShaper.h) da lo mismo que su worklet, muestra a muestra, y avisa de lo mismo.
// Las pasadas largas: SEMILLAS=50 ASAN=1 GASTO=1 node --test tests/motor/envelopeShaper.test.js
import { before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { envelopeShaperConfig } from '../../src/assets/js/configs/index.js';
import { alAzar, azar, comparar, compilar, exigir, exigirFicha, FRECUENCIAS, gasto, llena, ruido, salta, seno, testsDeHoy } from './modulo.comparar.mjs';

const { SEMILLAS = 3, ASAN, GASTO } = process.env;
const { circuito, signalLevelCurve, ramps } = envelopeShaperConfig;
const opciones = { circuito, logBase: signalLevelCurve.logBase, ramps };   // las tres envolventes se crean igual (modules/envelopeShaper.js)
const [GATED_FR, FREE_RUN, GATED, TRIGGERED, HOLD] = [0, 1, 2, 3, 4];
const [SENAL, DISPARO, PUERTA, C_DELAY, C_ATTACK, C_DECAY, C_SUSTAIN, C_RELEASE] = [0, 1, 2, 3, 4, 5, 6, 7];

const DIALES = { setDelay: [0, 10], setAttack: [0, 10], setDecay: [0, 10], setSustain: [0, 10], setRelease: [0, 10], setEnvelopeLevel: [-5, 5], setSignalLevel: [0, 10] };
const golpe = (a) => { const d = a(); return d < 0.15 ? { deGolpe: true } : d < 0.3 ? { deGolpe: 'momento' } : {}; };
const girar = (type) => (a) => {   // los tiempos, casi siempre cortos: si no, en diez segundos no pasa nada
  const [min, max] = DIALES[type], d = a();
  return { type, value: d < 0.1 ? min : d < 0.2 ? max : min + (max - min) * (/Delay|Attack|Decay|Release/.test(type) ? a() ** 3 : a()), ...golpe(a) };
};
const modo = (a) => ({ type: 'setMode', value: Math.floor(a() * 5), ...golpe(a) }), boton = (a) => ({ type: 'gate', value: a() < 0.5, ...golpe(a) });
const pregunta = (a) => ({ type: 'avisaQuieto', turno: 1 + Math.floor(a() * 1000) });
const mensajes = [...Object.keys(DIALES).map(girar), modo, modo, boton, boton, boton, pregunta, pregunta];
const MODULO = {
  nombre: 'envelope-shaper', fichero: 'src/assets/js/worklets/envelopeShaper.worklet.js', entradas: 8, salidas: [1, 1], mezcla: { canales: 1, explicita: true },
  variantes: [opciones], mensajes, final: { type: 'stop' },
  admite: { [SENAL]: [-3, 3], [DISPARO]: [-2, 2], [PUERTA]: [-1, 2], [C_DELAY]: [-2, 2], [C_ATTACK]: [-2, 1], [C_DECAY]: [-2, 1], [C_SUSTAIN]: [-2, 2], [C_RELEASE]: [-2, 1] }
};

/** Al azar, con unas tomas u otras según la semilla (sin ninguna también: así se duerme), y encima alguien girando y pulsando */
function tocado(semilla, fs, segundos) {
  const a = azar(semilla + 1000), cuantas = [8, 3, 1, 0, 5][semilla % 5];
  const tomas = Object.entries(MODULO.admite).sort(() => a() - 0.5).slice(0, cuantas);
  const caso = alAzar({ ...MODULO, admite: Object.fromEntries(tomas) }, semilla, fs, segundos);
  for (let b = 0; b < caso.bloques; b += Math.floor(a() ** 3 * 120)) { caso.gestos.push({ b, mensaje: mensajes[Math.floor(a() * mensajes.length)](a) }); if (a() < 0.6) b++; }
  return caso;
}

const m = (b, type, value, mas) => ({ b, mensaje: { type, value, ...mas } }), pon = (b, n, donde) => ({ b, enchufa: [n, donde] }), quita = (b, n, donde) => ({ b, suelta: [n, donde] });
const mandos = ({ mode = GATED, delay = 0, attack = 2, decay = 3, sustain = 5, release = 3, env = 5, nivel = 8 } = {}) => [m(0, 'setMode', mode), m(0, 'setDelay', delay), m(0, 'setAttack', attack),
  m(0, 'setDecay', decay), m(0, 'setSustain', sustain), m(0, 'setRelease', release), m(0, 'setEnvelopeLevel', env), m(0, 'setSignalLevel', nivel), m(0, 'gate', false)];
/** Cada tantos segundos, abierta lo que dure */
const llave = (fs, cada, dura, v = 1.25) => llena(Math.round(cada * fs), fs, (_, t) => (t < dura ? v : 0));
const NOMBRES = ['Gated F/R', 'Free Run', 'Gated', 'Triggered', 'Hold'], TOMAS = ['Attack', 'Decay', 'Sustain', 'Release'];

const casos = (fs) => {
  const la = [seno(fs, 440)], teclas = [llave(fs, 0.23, 0.1)], conTeclas = { señales: [la, teclas], enchufes: [pon(3, 0, SENAL), pon(5, 1, PUERTA)] };
  return Object.entries({
    'sin tocar nada, y preguntando': { gestos: [m(20, 'setSustain', 3), ...[2, 50, 51].map(b => ({ b, mensaje: { type: 'avisaQuieto', turno: b } }))], callada: true },
    ...Object.fromEntries(NOMBRES.flatMap((nombre, mode) => [
      [`${nombre}, con teclas`, { ...conTeclas, gestos: [...mandos({ mode }), quita(200, 1, PUERTA), pon(290, 1, PUERTA), m(340, 'setMode', (mode + 1) % 5)] }],
      [`${nombre}, con Delay, más corto y más largo que la tecla`, { ...conTeclas, gestos: [...mandos({ mode, delay: 0.63 }), m(130, 'setDelay', 0.66), m(230, 'setDelay', 0.7)] }],
      [`${nombre}, disparada con sonido`, { señales: [la, [llena(Math.round(0.3 * fs), fs, (_, t) => (t < 0.05 ? 1.2 * Math.sin(2 * Math.PI * 220 * t) : 0))]],
        enchufes: [pon(0, 0, SENAL), pon(9, 1, DISPARO), quita(260, 1, DISPARO)], gestos: mandos({ mode }) }],
      [`${nombre}, con el botón`, { ...conTeclas, enchufes: [pon(0, 0, SENAL)], gestos: [...mandos({ mode, release: 1 }), m(20, 'gate', true), m(70, 'gate', false), m(100, 'gate', true), m(100, 'gate', false), m(101, 'gate', true),
        m(130, 'gate', true), m(131, 'gate', false), m(131, 'gate', true), m(180, 'gate', false)] }]
    ])),
    'Free Run al mínimo': { señales: [la], enchufes: [pon(0, 0, SENAL)], gestos: mandos({ mode: FREE_RUN, attack: 0, decay: 0, sustain: 0, release: 0 }) },
    ...Object.fromEntries(Object.entries(DIALES).map(([type, [min, max]]) => [`girando ${type.slice(3)}`, { ...conTeclas,
      gestos: [...mandos({ mode: GATED_FR, attack: 1, decay: 1, release: 1 }), ...Array.from({ length: 340 }, (_, b) => m(b, type, min + (max - min) * (b % 60) / 59 * (type === 'setDelay' ? 0.1 : 1)))] }])),
    ...Object.fromEntries([GATED, FREE_RUN].flatMap(mode => [...TOMAS.map((t, i) => [t, C_ATTACK + i]), ['Delay', C_DELAY]].map(([t, donde]) => [`${NOMBRES[mode]}, con señal en ${t}`, {
      señales: [la, teclas, [seno(fs, 3, 0.8)], [ruido(fs, 0.5)], [llena(1001, fs, i => (i < 500 ? 0.4 : -0.3))]], enchufes: conTeclas.enchufes,
      gestos: [...mandos({ mode, delay: t === 'Delay' ? 1.2 : 0 }), pon(20, 2, donde), quita(130, 2, donde), pon(150, 3, donde), quita(220, 3, donde), pon(221, 4, donde)] }]))),
    'todas las tomas a la vez': { señales: [la, teclas, ...[2, 3, 5, 7, 11].map(hz => [seno(fs, hz, 0.4)])], enchufes: conTeclas.enchufes, gestos: [...mandos({ mode: FREE_RUN, attack: 1, decay: 1 }), ...[0, 1, 2, 3, 4].map(i => pon(10 * i, 2 + i, C_DELAY + i))] },
    'sonido en estéreo, y dos maneras de abrirla a la vez': { señales: [[seno(fs, 300).slice(0, fs / 2 | 0), ruido(fs)], [seno(fs, 2, 1)], [ruido(fs, 0.4)]], enchufes: [pon(0, 0, SENAL), pon(0, 1, PUERTA), pon(200, 2, DISPARO)], gestos: mandos() },
    'a tope, que recorta': { señales: [[seno(fs, 1234, 6)], teclas], enchufes: conTeclas.enchufes, gestos: mandos({ nivel: 10, sustain: 10 }) },
    'los niveles de golpe': { ...conTeclas, gestos: [...mandos({ mode: HOLD, sustain: 8 }), m(80, 'setSignalLevel', 2, { deGolpe: true }), m(110, 'setEnvelopeLevel', -4, { deGolpe: 'momento' }),
      m(111, 'setSignalLevel', 10, { deGolpe: 'momento' }), m(180, 'setSustain', 3, { deGolpe: 'momento' }), m(181, 'setEnvelopeLevel', 5), m(220, 'setSignalLevel', 5, { deGolpe: 'momento' }), m(221, 'setEnvelopeLevel', 1, { deGolpe: true })] },
    ...Object.fromEntries([0, 1, 2, 3, 4, 5, 6, 7].map(e => [`un NaN y un infinito por la toma ${e}`, { señales: [la, teclas, [llena(700, fs, i => (i === 300 ? NaN : i === 650 ? Infinity : 0.1))]],
      enchufes: conTeclas.enchufes.filter(g => g.enchufa[1] !== e), gestos: [...mandos({ mode: e % 2 ? GATED : FREE_RUN, delay: 0.7 }), pon(60, 2, e), quita(150, 2, e), ...(e === PUERTA ? [pon(151, 1, PUERTA)] : [])] }])),
    'se duerme, y la despiertan una tecla, un mando y el botón': { señales: [la, [llave(fs, 5, 0.02)], [new Float32Array(1)]], enchufes: [pon(0, 1, PUERTA), quita(30, 1, PUERTA)], gestos: [...mandos({ attack: 0, release: 0, sustain: 2 }),
      ...[5, 60, 61, 90, 140, 200, 260, 300].map(b => ({ b, mensaje: { type: 'avisaQuieto', turno: b } })), m(100, 'setSustain', 4), m(101, 'setEnvelopeLevel', 2), m(150, 'gate', true), m(150, 'gate', false), pon(210, 2, PUERTA), pon(230, 0, SENAL), quita(250, 0, SENAL), m(280, 'gate', true)] },
    'stop': { ...conTeclas, gestos: [...mandos(), { b: 120, mensaje: { type: 'stop' } }, m(150, 'gate', true)] }
  }).map(([nombre, { enchufes = [], gestos, ...c }]) => ({ nombre, fs, bloques: Math.ceil(fs / 128), opciones, ...c, gestos: [...gestos, ...enchufes] }));
};

describe('la envolvente en C++, contra su worklet', { skip: salta }, () => {
  let programa;
  before(() => { programa = compilar({ asan: !!ASAN }); });

  it('los mismos parámetros: ninguno', () => exigirFicha(programa, MODULO));
  for (const fs of FRECUENCIAS) {
    for (const caso of casos(fs)) it(`${caso.nombre}, a ${fs}`, async () => {
      const { pico, avisos } = await exigir(programa, MODULO, caso);
      assert.ok(caso.callada ? avisos > 0 && !pico : pico > 0.1 && avisos > 0, JSON.stringify({ pico, avisos }));
    });
    it(`todo al azar, a ${fs}`, async () => {
      let avisos = 0;
      for (let s = 1; s <= SEMILLAS; s++) avisos += (await exigir(programa, MODULO, tocado(s, fs, SEMILLAS > 9 ? 10 : 2))).avisos;
      assert.ok(avisos > SEMILLAS);
    });
  }
  // Los otros tres tardan de veinte segundos a un minuto: solo en las largas
  const deHoy = [['worklets/envelopeShaper.worklet', 71], ['worklets/avisaQuieto', 1], ...(SEMILLAS > 9 ? [['worklets/suenaIgual', 252], ['worklets/batalla', 1], ['integration/tensionSinSuavizar', 1]] : [])];
  for (const [fichero, cuantos] of deHoy) {
    it(`lo que prueba hoy ${fichero}, también aquí`, () => {
      const r = testsDeHoy(programa, MODULO, `${fichero}.test.js`);
      if (GASTO) console.log(fichero, JSON.stringify(r));
      assert.deepEqual(r.distintos, []);
      assert.ok(r.iguales >= cuantos, JSON.stringify(r));
    });
  }
  it('si se estropea, se nota', async () => {
    const caso = casos(48000).find(c => c.nombre === 'Gated, con teclas'), sin = caso.gestos.find(g => g.mensaje?.type === 'setDecay');
    const roto = await comparar(compilar({ sabotaje: ['envelopeShaper.h', 'LN10 = 2.302585092994046', 'LN10 = 2.302815351503345'] }), MODULO, caso);
    const falta = await comparar(programa, MODULO, caso, { otro: { ...caso, gestos: caso.gestos.filter(g => g !== sin) } });
    if (GASTO) console.log(JSON.stringify({ roto, falta }));
    assert.ok(roto.distintas > 0);
    assert.ok(falta.distintas > 0);
  });
  it('no gasta más que el worklet', { skip: !GASTO }, async () => {
    const fs = 48000, bloques = 3750, base = { fs, bloques, opciones, semilla: 1 };
    const señales = [[seno(fs, 440)], [llave(fs, 0.05, 0.02)], ...[2, 3, 5, 7, 11].map(hz => [seno(fs, hz, 0.4)]), [seno(fs, 220)]];
    const tomas = [pon(0, 0, SENAL), pon(0, 7, DISPARO), pon(0, 1, PUERTA), ...[0, 1, 2, 3, 4].map(i => pon(0, 2 + i, C_DELAY + i))];
    const cortos = { mode: FREE_RUN, attack: 0, decay: 0, sustain: 0, release: 0 };
    const girando = Array.from({ length: bloques }, (_, b) => Object.entries(DIALES).filter(([t]) => t !== 'setDelay').map(([t, [min, max]]) => m(b, t, min + (max - min) * (b % 97) / 96 * (/Attack|Decay|Release/.test(t) ? 0.2 : 1)))).flat();
    for (const [nombre, caso] of Object.entries({
      dormida: { gestos: mandos() },
      'abierta y con sonido': { señales, gestos: [...mandos({ mode: HOLD }), pon(0, 0, SENAL), pon(0, 1, PUERTA)] },
      'Free Run al mínimo': { señales, gestos: [...mandos(cortos), pon(0, 0, SENAL)] },
      'con todas las tomas': { señales, gestos: [...mandos(cortos), ...tomas] },
      'además, girando': { señales, gestos: [...mandos(cortos), ...tomas, ...girando] }
    })) {
      const g = await gasto(programa, MODULO, { ...base, ...caso });
      console.log(nombre, JSON.stringify(g));
      assert.ok(g.motor.mediana <= g.worklet.mediana, nombre);
    }
  });
});
