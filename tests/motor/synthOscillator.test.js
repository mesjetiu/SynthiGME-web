// El oscilador del motor en C++ (motor/synthOscillator.h) da lo mismo que su worklet, muestra a muestra.
// Las pasadas largas: SEMILLAS=50 ASAN=1 GASTO=1 node --test tests/motor/synthOscillator.test.js
import { before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { limitesDeFrecuencia } from '../../src/assets/js/utils/osciladorD100.js';
import { alAzar, comparar, compilar, exigir, exigirFicha, FRECUENCIAS, gasto, llena, ruido, salta, seno, testsDeHoy } from './modulo.comparar.mjs';

const { SEMILLAS = 3, ASAN, GASTO } = process.env;
const BAJO = limitesDeFrecuencia(true), ALTO = limitesDeFrecuencia(false);
/** Los doce de la aplicación nacen igual (createMultiOscillator); lo que los distingue va por los parámetros */
const MODULO = {
  nombre: 'synth-oscillator', fichero: 'src/assets/js/worklets/synthOscillator.worklet.js', entradas: 1, salidas: [1, 1], mezcla: { canales: 1, explicita: true },
  variantes: [{ mode: 'multi', frequency: 10 }, { mode: 'multi', frequency: 261.6 }],
  inicio: { frequency: 220, minFrequency: ALTO.min, maxFrequency: ALTO.max, sineLevel: 0.7, sawLevel: 0.4, triLevel: 0.6, pulseLevel: 0.5 },
  gira: { frequency: [1, 2000], detune: [-2400, 2400], pulseWidth: [0, 1], symmetry: [0, 1], gain: [0, 1], sineLevel: [0, 1], sawLevel: [0, 1], triLevel: [0, 1], pulseLevel: [0, 1],
    minFrequency: [BAJO.min, ALTO.min], maxFrequency: [BAJO.max, ALTO.max], sinMano: [0, 127] },
  admite: { 0: [-2, 2], frequency: [-200, 900], detune: [-4800, 4800], pulseWidth: [-0.7, 0.7], symmetry: [-1, 1], gain: [-1, 1], sineLevel: [-1, 1], sawLevel: [-1, 1], triLevel: [-1, 1], pulseLevel: [-1, 1] },
  mensajes: [() => ({ type: 'setDormant', dormant: true }), () => ({ type: 'setDormant', dormant: false }), () => ({ type: 'setDormant', dormant: false }), () => ({ type: 'deGolpe', si: true }), () => ({ type: 'deGolpe', si: false }), () => ({ type: 'deGolpe', si: false }), () => ({ type: 'resetPhase' })],
  final: { type: 'stop' }
};
/** El de una onda sola: la aplicación no lo usa, pero está, y se le cambian la onda y el modo sonando */
const UNA = { ...MODULO, salidas: [1], variantes: ['pulse', 'sine', 'triangle', 'sawtooth'].map(waveform => ({ waveform, frequency: 440 })),
  mensajes: [...MODULO.mensajes, ...['pulse', 'sine', 'triangle', 'sawtooth'].map(waveform => () => ({ type: 'setWaveform', waveform })), () => ({ type: 'setMode', mode: 'multi' }), () => ({ type: 'setMode', mode: 'single' })] };

const girando = (param, f, cada = 2) => Array.from({ length: 150 }, (_, i) => ({ b: 5 + i * cada, valor: [param, f(i / 150)] }));
const con = (donde, ...señales) => ({ señales, gestos: señales.flatMap((_, i) => [{ b: 20 + 90 * i, enchufa: [i, donde] }, { b: 80 + 90 * i, suelta: [i, donde] }]) });
const casos = (fs) => Object.entries({
  parado: {},
  'grave, en el margen bajo': { gestos: [{ b: 0, valor: ['minFrequency', BAJO.min] }, { b: 0, valor: ['maxFrequency', BAJO.max] }, { b: 0, valor: ['frequency', 7] }] },
  'cambio de margen, sonando': { gestos: [[60, BAJO, 3], [150, ALTO, 900], [240, BAJO, 40]].flatMap(([b, l, f]) => [{ b, valor: ['frequency', f] }, { b, valor: ['maxFrequency', l.max] }, { b, valor: ['minFrequency', l.min] }]) },
  'la altura, girando': { gestos: girando('frequency', x => 50 * 100 ** x) },
  'la altura, girando despacio': { gestos: girando('frequency', x => 50 * 100 ** x, 25) },
  ...Object.fromEntries(['symmetry', 'sineLevel', 'sawLevel', 'triLevel', 'pulseLevel', 'pulseWidth'].map(p => [`${p}, girando`, { gestos: girando(p, x => Math.abs(Math.sin(9 * x))) }])),
  'detune, por bloque': { gestos: girando('detune', x => 2400 * Math.sin(9 * x)) },
  'sin mano: un patch que llega sonando': { gestos: [40, 60, 61, 90, 130].flatMap((b, i) => [{ b, valor: ['sinMano', [127, 0, 8, 1, 126][i]] }, ...['frequency', 'sineLevel', 'triLevel', 'symmetry'].map((p, k) => ({ b, valor: [p, k ? (i * 3 + k) % 5 / 5 : 100 + 90 * i] }))]) },
  'FM a ritmo de audio, y hasta los topes': con('detune', [seno(fs, 330, 1200)], [seno(fs, 50, 12000)], [ruido(fs, 2400)]),
  'el ancho de pulso, por la matriz': con('pulseWidth', [seno(fs, 97, 0.4)], [seno(fs, 3, 2)], [new Float32Array(128)]),
  'los demás, muestra a muestra': { señales: [[seno(fs, 5, 0.3)]], gestos: ['symmetry', 'sineLevel', 'sawLevel', 'triLevel', 'pulseLevel', 'frequency'].map((p, i) => ({ b: 10 + 40 * i, enchufa: [0, p] })) },
  sincronismo: con(0, [llena(fs / 100 | 0, fs, i => (i < 90 ? 1 : -1))], [seno(fs, 313, 1.5)], [ruido(fs, 1)], [new Float32Array(128)]),
  'sincronismo en estéreo': con(0, [seno(fs, 100, 2), seno(fs, 100, 1)]),
  'dormir y despertar, con los mandos cambiados': { gestos: [40, 41, 120, 200, 201, 260].flatMap((b, i) => [{ b, mensaje: { type: 'setDormant', dormant: i % 2 === 0 } }, { b, valor: ['frequency', 100 + 77 * i] }, { b, valor: ['sineLevel', i / 6] }]) },
  'nacer dormido': { gestos: [{ b: 0, mensaje: { type: 'setDormant', dormant: true } }, { b: 30, mensaje: { type: 'setDormant', dormant: false } }, ...girando('frequency', x => 300 + 300 * x)] },
  'de golpe, y vuelta': { gestos: [{ b: 50, mensaje: { type: 'deGolpe', si: true } }, { b: 150, mensaje: { type: 'deGolpe', si: false } }, ...girando('frequency', x => 100 + 900 * x), ...girando('sawLevel', x => x)] },
  'la fase, a cero': { gestos: [33, 99].map(b => ({ b, mensaje: { type: 'resetPhase' } })) },
  stop: { gestos: [{ b: 100, mensaje: { type: 'stop' } }, { b: 150, mensaje: { type: 'resetPhase' } }] }
}).map(([nombre, c]) => ({ nombre, fs, bloques: Math.ceil(fs / 128), opciones: MODULO.variantes[0], ...c, gestos: [...Object.entries(MODULO.inicio).map(valor => ({ b: 0, valor })), ...(c.gestos ?? [])] }));

describe('el oscilador en C++, contra su worklet', { skip: salta }, () => {
  let programa;
  before(() => { programa = compilar({ asan: !!ASAN }); });

  it('los mismos parámetros', () => exigirFicha(programa, MODULO));
  for (const fs of FRECUENCIAS) {
    for (const caso of casos(fs)) it(`${caso.nombre}, a ${fs}`, async () => { assert.ok((await exigir(programa, MODULO, caso)).pico > 0.3); });
    for (const [cual, m] of [['las cuatro ondas', MODULO], ['una onda sola', UNA]]) it(`${cual}, todo al azar, a ${fs}`, async () => {
      for (let s = 1; s <= SEMILLAS; s++) await exigir(programa, m, alAzar(m, s, fs, SEMILLAS > 9 ? 10 : 2));
    });
  }
  it('un mensaje que se salta se nota', async () => {
    const caso = casos(48000).find(c => c.nombre === 'la fase, a cero');
    const r = await comparar(programa, MODULO, caso, { otro: { ...caso, gestos: caso.gestos.filter(g => g.b !== 99) } });
    assert.ok(r.dB > -60 && r.donde.bloque === 99, JSON.stringify(r));
  });
  for (const fichero of ['osciladorD100', 'mandosOscilador', 'synthOscillatorLimites']) it(`lo que prueba hoy ${fichero}, también aquí`, () => {
    const r = testsDeHoy(programa, { ...MODULO, faltan: { minFrequency: 0 } }, `worklets/${fichero}.test.js`);
    assert.deepEqual(r.distintos, []);
    assert.ok(r.iguales > 3, JSON.stringify(r));
  });
  it('no gasta más que el worklet', { skip: !GASTO }, async () => {
    const fs = 48000, base = Object.entries(MODULO.inicio).map(valor => ({ b: 0, valor })), n = 1875;
    const mandos = ['frequency', 'symmetry', 'sineLevel', 'sawLevel', 'triLevel', 'pulseLevel'];
    for (const [nombre, c] of Object.entries({
      quieto: {},
      'girando todos los mandos': { gestos: Array.from({ length: n }, (_, b) => mandos.map((p, i) => ({ b, valor: [p, i ? 0.5 + 0.4 * Math.sin(b / 30 + i) : 300 + 200 * Math.sin(b / 40)] }))).flat() },
      'girando, con FM, ancho y sincronismo': { señales: [[seno(fs, 330, 1200)], [seno(fs, 97, 0.4)], [seno(fs, 313, 1.5)]], gestos: [...['detune', 'pulseWidth', 0].map((d, i) => ({ b: 0, enchufa: [i, d] })),
        ...Array.from({ length: n }, (_, b) => mandos.map((p, i) => ({ b, valor: [p, i ? 0.5 + 0.4 * Math.sin(b / 30 + i) : 300 + 200 * Math.sin(b / 40)] }))).flat()] }
    })) {
      const g = await gasto(programa, MODULO, { nombre, fs, bloques: n, opciones: MODULO.variantes[0], ...c, gestos: [...base, ...(c.gestos ?? [])] });
      console.log(nombre, JSON.stringify(g));
      assert.ok(g.motor.mediana <= g.worklet.mediana, nombre);
    }
  });
});
