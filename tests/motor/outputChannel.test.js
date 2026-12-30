// El canal de salida del motor en C++ (motor/outputChannel.h) da lo mismo que su worklet, muestra a muestra, y los mismos avisos.
// Las pasadas largas: SEMILLAS=50 GASTO=1 node --test tests/motor/outputChannel.test.js, y otra vez con ASAN=1 en vez de GASTO.
import { before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { outputChannelConfig } from '../../src/assets/js/configs/index.js';
import { alAzar, azar, comparar, compilar, exigir, exigirFicha, FRECUENCIAS, gasto, llena, ruido, salta, seno, testsDeHoy } from './modulo.comparar.mjs';

const { SEMILLAS = 3, ASAN, GASTO } = process.env;
const opciones = outputChannelConfig.circuito;   // los ocho canales se crean igual (core/engine.js); lo que cambia es dónde están sus mandos
const mide = () => ({ type: 'enableMeter' }), pregunta = (a) => ({ type: 'avisaQuieto', turno: 1 + Math.floor(a() * 99) });
const RECORRIDO = { fader: [-12, 0], filtro: [-1, 1], abierto: [0, 1], pan: [-1, 1] };
const MODULO = {
  nombre: 'output-channel', fichero: 'src/assets/js/worklets/outputChannel.worklet.js', entradas: 2, salidas: [1, 1, 1, 1], mezcla: { canales: 1, explicita: true },
  variantes: [opciones], gira: RECORRIDO, admite: { 1: [-2.5, 2.5] }, mensajes: [mide, pregunta, pregunta], final: { type: 'stop' }
};
const MATRIZ = 0, CONTROL = 1;   // sus dos entradas

/** Al azar, con los mandos donde caigan al nacer, y la matriz a ratos: con silencios que dejan vaciarse los condensadores, y otros que no */
function tocado(semilla, fs, segundos) {
  const caso = alAzar(MODULO, semilla, fs, segundos), a = azar(semilla + 1000), n = caso.señales.length;
  const suenan = [[seno(fs, 40 * 100 ** a(), 0.05 + a())], [ruido(fs, 2 * a(), semilla)], [llena(1000 + 3000 * a() | 0, fs, i => (i % 500 < 250 ? 1.5 : -1.5))], [llena(9, fs, () => 0.5)], [seno(fs, 100), ruido(fs, 0.5, semilla)]]
    .map(s => s.map(c => c.slice(0, Math.min(...s.map(x => x.length)))));
  caso.señales.push(...suenan);
  caso.gestos.unshift(...Object.entries(RECORRIDO).map(([p, [min, max]]) => ({ b: 0, valor: [p, min + (max - min) * a()] })));
  if (a() < 0.8) caso.gestos.unshift({ b: 0, mensaje: mide() });
  const pasan = (s) => 1 + Math.floor(s * fs / 128);
  for (let b = pasan(0.2 * a()); b < caso.bloques;) {
    const cual = n + Math.floor(a() * suenan.length), hasta = b + pasan(a() ** 2);
    caso.gestos.push({ b, enchufa: [cual, MATRIZ] }, { b: hasta, suelta: [cual, MATRIZ] });
    if (a() < 0.6) caso.gestos.push({ b: hasta + Math.floor(a() * 5), mensaje: pregunta(a) });
    b = hasta + pasan(a() < 0.5 ? 0.2 * a() : 1 + 1.5 * a());
  }
  return caso;
}

const pon = (b, p, v) => ({ b, valor: [p, v] }), di = (b, type, mas) => ({ b, mensaje: { type, ...mas } });
const enchufa = (b, s, donde = MATRIZ) => ({ b, enchufa: [s, donde] }), suelta = (b, s, donde = MATRIZ) => ({ b, suelta: [s, donde] });
const gira = (p, v) => Array.from({ length: 300 }, (_, b) => pon(b + 20, p, v(b)));
const casos = (fs) => {
  const tono = [seno(fs, 330, 0.5)], fuerte = [seno(fs, 1000, 4)], cuadrada = [llena(480, fs, i => (i < 240 ? 1 : -1))], malo = [llena(20000, fs, i => (i === 700 ? NaN : i === 2900 ? Infinity : i === 4000 ? -Infinity : Math.sin(i / 20)))];
  const lento = [seno(fs, 3, 1)], rapido = [seno(fs, 700, 0.6, -0.5)], enorme = [ruido(fs, 6)], corto = Math.ceil(fs / 128), suena = [enchufa(0, 0)];
  return Object.entries({
    'recién creado, sin nada': { gestos: [], calla: true },
    parado: { gestos: suena },
    'girando el fader': { gestos: [...suena, ...gira('fader', b => -12 * (b % 60) / 59)] },
    'girando el filtro': { gestos: [...suena, ...gira('filtro', b => Math.sin(b / 15))], señales: [cuadrada] },
    'el filtro, a saltos y apenas': { gestos: [...suena, ...gira('filtro', b => (b % 20 < 10 ? (b % 40 < 20 ? 1 : -1) : (b % 20) * 4e-6))], señales: [cuadrada] },
    'girando el panorama': { gestos: [...suena, ...gira('pan', b => Math.cos(b / 9))] },
    'abriendo y cerrando el silencio': { gestos: [...suena, ...[30, 60, 61, 90, 200].map((b, i) => pon(b, 'abierto', i % 2))] },
    'todos los mandos a la vez': { gestos: [...suena, ...gira('fader', b => -6 + 6 * Math.sin(b)), ...gira('filtro', b => Math.sin(b / 7)), ...gira('pan', b => Math.sin(b / 5)), ...gira('abierto', b => b % 9 / 8)] },
    'los topes: a tope y pasándose': { gestos: [...suena, enchufa(60, 1, CONTROL), pon(150, 'filtro', 1), pon(250, 'fader', -4)], señales: [fuerte, lento] },
    'el control, lento, de audio y desmedido': { gestos: [...suena, pon(0, 'fader', -3), enchufa(40, 1, CONTROL), suelta(120, 1, CONTROL), enchufa(130, 2, CONTROL), suelta(220, 2, CONTROL), enchufa(221, 3, CONTROL)], señales: [tono, lento, rapido, enorme] },
    'solo el control, sin nada en la matriz': { gestos: [enchufa(10, 1, CONTROL), enchufa(100, 0), suelta(150, 0)], señales: [tono, lento] },
    'lo que no son números': { gestos: [...suena, enchufa(150, 1, CONTROL), suelta(250, 1, CONTROL)], señales: [malo, malo] },
    'en estéreo, que se junta': { gestos: [...suena, enchufa(50, 0, CONTROL)], señales: [[seno(fs, 100, 0.7), seno(fs, 200, 0.7).slice(0, seno(fs, 100).length)].map((c, _, l) => c.slice(0, Math.min(...l.map(x => x.length))))] },
    'dormir y despertar, vaciado y a medio vaciar, con los mandos cambiados': {
      bloques: 6 * corto, gestos: [...suena, suelta(corto >> 1, 0), pon(corto, 'filtro', 0.7), enchufa(corto + 5, 0), suelta(corto + 90, 0), pon(3 * corto, 'filtro', -1), pon(3 * corto, 'pan', -0.8), pon(3 * corto, 'fader', -2), pon(3 * corto, 'abierto', 0.5), enchufa(3 * corto + 9, 0), suelta(4 * corto, 0), enchufa(5 * corto + 77, 0)]
    },
    'le preguntan si está quieto': {
      bloques: 8 * corto, avisan: 'quieto', gestos: [di(0, 'enableMeter'), di(3, 'avisaQuieto', { turno: 1 }), ...suena, di(corto, 'avisaQuieto', { turno: 2 }), suelta(2 * corto, 0), di(3 * corto, 'avisaQuieto', { turno: 3 }), enchufa(5 * corto, 0), suelta(5 * corto + 9, 0), di(5 * corto + 20, 'avisaQuieto', { turno: 4 }), di(7 * corto + 60, 'avisaQuieto', { turno: 5 })]
    },
    'el medidor, desde el principio y desde la mitad': { bloques: 3 * corto, avisan: 'meter', gestos: [...suena, di(100, 'enableMeter'), ...gira('fader', b => -3 * (b % 60) / 59), suelta(corto, 0), enchufa(2 * corto, 1)], señales: [tono, [llena(999, fs, i => 0.4 + 0.3 * Math.sin(i / 5))]] },
    'el medidor, con lo que no son números': { avisan: 'meter', gestos: [di(0, 'enableMeter'), ...suena], señales: [malo] },
    stop: { gestos: [...suena, di(0, 'enableMeter'), di(100, 'stop'), di(150, 'avisaQuieto', { turno: 1 })] }
  }).map(([nombre, c]) => ({ nombre, fs, bloques: corto, opciones, señales: [tono, tono], ...c, gestos: [pon(0, 'fader', 0), ...c.gestos] }));
};

describe('el canal de salida en C++, contra su worklet', { skip: salta }, () => {
  let programa;
  before(() => { programa = compilar({ asan: !!ASAN }); });

  it('los mismos parámetros', () => exigirFicha(programa, MODULO));
  for (const fs of FRECUENCIAS) {
    for (const caso of casos(fs)) it(`${caso.nombre}, a ${fs}`, async () => {
      const { pico, avisos } = await exigir(programa, MODULO, caso);
      assert.ok(caso.calla ? pico === 0 : pico > 0.1);
      assert.ok(!caso.avisan || avisos > 1);
    });
    it(`todo al azar, a ${fs}`, async () => {
      let avisos = 0;
      for (let s = 1; s <= SEMILLAS; s++) avisos += (await exigir(programa, MODULO, tocado(s, fs, SEMILLAS > 9 ? 10 : 3))).avisos;
      assert.ok(avisos > 10);
    });
  }
  for (const [fichero, cuantos] of [['outputChannel.worklet', 20], ['avisaQuieto', 1]]) it(`lo que prueba hoy ${fichero}, también aquí`, () => {
    const r = testsDeHoy(programa, MODULO, `worklets/${fichero}.test.js`);
    if (GASTO) console.log(fichero, JSON.stringify(r));
    assert.deepEqual(r.distintos, []);
    assert.ok(r.iguales >= cuantos, JSON.stringify(r));
  });
  it('si se estropea, se nota', async () => {
    const caso = casos(48000).find(c => c.nombre.startsWith('le preguntan')), otro = (i) => ({ otro: { ...caso, gestos: caso.gestos.filter((_, k) => k !== i) } });
    const roto = await comparar(compilar({ sabotaje: ['outputChannel.h', '2 * abre * filtro', '2.0002 * abre * filtro'] }), MODULO, caso);
    const sinPregunta = await comparar(programa, MODULO, caso, otro(caso.gestos.findIndex(g => g.mensaje?.turno === 3)));
    const sinMedidor = await comparar(programa, MODULO, caso, otro(caso.gestos.findIndex(g => g.mensaje?.type === 'enableMeter')));
    if (GASTO) console.log(JSON.stringify({ roto, sinPregunta, sinMedidor }));
    assert.ok(roto.distintas > 0 && roto.donde.canal === 1);
    assert.ok(sinPregunta.avisoMal && sinMedidor.avisoMal);
  });
  it('no gasta más que el worklet', { skip: !GASTO }, async () => {
    const fs = 48000, base = { nombre: 'gasto', fs, bloques: 3750, opciones, señales: [[seno(fs, 330, 0.5)], [seno(fs, 700, 0.5, -0.5)], [seno(fs, 330, 4)]] };
    const todos = Array.from({ length: 3750 }, (_, b) => [pon(b, 'fader', -3 + 3 * Math.sin(b)), pon(b, 'filtro', Math.sin(b / 7)), pon(b, 'pan', Math.sin(b / 5)), pon(b, 'abierto', b % 9 / 8)]).flat();
    for (const [nombre, gestos] of Object.entries({
      dormido: [], quieto: [pon(0, 'fader', 0), enchufa(0, 0)], 'quieto, con medidor': [pon(0, 'fader', 0), enchufa(0, 0), di(0, 'enableMeter')], 'girando todo': [enchufa(0, 0), di(0, 'enableMeter'), ...todos],
      'girando todo, con control de audio y topando': [enchufa(0, 2), enchufa(0, 1, CONTROL), di(0, 'enableMeter'), ...todos]
    })) {
      const g = await gasto(programa, MODULO, { ...base, gestos });
      console.log(nombre, JSON.stringify(g));
      // La regla es del peor caso, girando. Quieto van empatados (motor/LEEME.md), y el empate baila con lo que haga el ordenador
      assert.ok(g.motor.mediana <= g.worklet.mediana * (nombre.startsWith('quieto') ? 1.1 : 1), nombre);
    }
  });
});
