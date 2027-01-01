// El generador de tensión aleatoria en el motor en C++ (motor/randomCV.h): que haga lo que dicen el plano D100-21 C1 y el Handbook, a 48.000 y a 44.100.
// Las pasadas largas: SEMILLAS=50 ASAN=1 GASTO=1 node --test tests/motor/randomCV.test.js
import { before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { randomVoltageConfig } from '../../src/assets/js/configs/index.js';
import { alAzar, azar, compilar, enC, enJs, exigirFicha, FRECUENCIAS, gasto, llena, ruido, salta, seno } from './modulo.comparar.mjs';

const { SEMILLAS = 3, ASAN, GASTO } = process.env;
const opciones = { circuito: randomVoltageConfig.circuito };
const MODULO = {
  nombre: 'random-cv', fichero: 'src/assets/js/worklets/randomCV.worklet.js', entradas: 0, salidas: [1, 1, 1],
  variantes: [opciones], inicio: { mean: 12, voltage1: 1, voltage2: 1, key: 1 },
  gira: { mean: [-12, 12], variance: [0, 1], voltage1: [0, 1], voltage2: [0, 1], key: [-1, 1] },
  admite: { mean: [-12, 12], variance: [0, 1], voltage1: [0, 1], voltage2: [0, 1], key: [-1, 1] },
  mensajes: [() => ({ type: 'setDormant', dormant: true }), () => ({ type: 'setDormant', dormant: false }), () => ({ type: 'setDormant', dormant: false })]
};

// Las cifras, escritas aquí y no leídas del código. De dónde sale cada una: module_research/random_voltage/comprobacion_2026-12.md
const V = 4;                                                  // V por unidad
const TEMPO = [[-5, 0.2], [0, 2], [2, 10.6], [5, 53]];        // Mean y disparos por segundo. C: Q11, Q12, C4 y Q13; el de abajo, del Handbook
const TOPE = 2.5;                                             // V. HB: Voltage 1 y 2, de −2,5 a +2,5
const TAU_SUBE = 31e-3, TAU_BAJA = 23.5e-3, VCC = 12;         // C: 5 µF, por R45 y R44 desde +12 V, y por R44 hacia −12
const DURA = 0.36e-3, TAU_KEY = 0.28e-3;                      // s. C: C14, R25, R73 y Q14
const ALTO = 10.7, FALTA = 4.98;                              // V. C: adonde va el pulso (12 menos Q17 y D10), y lo que le falta al empezar (R25)
const PUNTA = ALTO - FALTA * Math.exp(-DURA / TAU_KEY);       // V, al acabar: la cifra de 9,3
const AREA = ALTO * DURA - FALTA * TAU_KEY * (1 - Math.exp(-DURA / TAU_KEY));   // V·s, con Key a +5
/** Key entre pulsos, en V: la de 27K a −12 V contra el mando de 10K y los 4K7 de IC1 */
const reposo = (dial) => dial / 5 * (-12 / 27e3) / (1 / 27e3 + 1 / 10e3 + (1 - (dial + 5) / 10) / 4700);
// El reloj, pieza a pieza: la corriente de R22 en C4 hasta los 6,9 V de la unijuntura, y el par Q11/Q12 con lo que llega a su base
const VT = 0.0253, MAXIMO = 11.4 / 22e3 / (1e-6 * 6.9), R = 1 / (1 / 390 + 1 / 39e3 + 1 / 10e3 + 1 / 35e3);
const CENTRO = -VT * Math.log(MAXIMO / 2 - 1), POR_MEAN = 2.4 * R / 39e3, POR_VARIANCE = 2.2 * R / 10e3;
const ritmo = (mean, sorteo = 0) => Math.max(0.2, MAXIMO / (1 + Math.exp(-(CENTRO + POR_MEAN * mean + POR_VARIANCE * sorteo) / VT)));
/** Y al revés: qué sorteo, de −1 a 1, da ese ritmo */
const sorteoDe = (hz, mean, variance) => (-VT * Math.log(MAXIMO / hz - 1) - CENTRO - POR_MEAN * mean) / (POR_VARIANCE * variance);

const cerca = (x, y, margen, que) => assert.ok(Math.abs(x - y) <= margen, `${que}: ${x}, y no ${y} ± ${margen}`);
const dormir = (b, dormant) => ({ b, mensaje: { type: 'setDormant', dormant } });
const pico = (x) => x.reduce((m, v) => Math.max(m, Math.abs(v)), 0), media = (x) => x.reduce((m, v) => m + v, 0) / x.length;
const log10K = (d) => (100 ** (d / 10) - 1) / 99;   // W: 10K logarítmico; la base 100 es decisión nuestra
/** Lo que se aparta de «todos igual de probables entre −1 y 1» (Kolmogórov-Smirnov), y lo que se perdona: por azar, lo pasaría uno de cada mil */
const desigual = (x) => [...x].sort((a, b) => a - b).reduce((m, v, i) => Math.max(m, Math.abs((v + 1) / 2 - i / x.length), Math.abs((v + 1) / 2 - (i + 1) / x.length)), 0);
const DESIGUAL = (n) => 1.95 / Math.sqrt(n), PARECIDO = (n) => 3.29 / Math.sqrt(n);
const parecido = (x, y) => { const a = media(x), b = media(y); let xy = 0, xx = 0, yy = 0; x.forEach((v, i) => { xy += (v - a) * (y[i] - b); xx += (v - a) ** 2; yy += (y[i] - b) ** 2; }); return xy / Math.sqrt(xx * yy); };

describe('el generador de tensión aleatoria en C++', { skip: salta }, () => {
  let programa;
  before(() => { programa = compilar({ asan: !!ASAN }); });
  it('los mismos parámetros que en la web', () => exigirFicha(programa, MODULO));

  for (const fs of FRECUENCIAS) describe(`a ${fs}`, () => {
    /** Las tres salidas, seguidas y en voltios */
    const enVoltios = (sale) => [0, 1, 2].map((k) => { const x = new Float32Array(sale.length / 3); for (let b = 0; b * 128 < x.length; b++) for (let i = 0; i < 128; i++) x[b * 128 + i] = sale[(b * 3 + k) * 128 + i] * V; return x; });
    /** Los mandos, por su número en el panel */
    const suena = ({ mean = 0, variance = -5, uno = 10, dos = 10, key = 5, segundos = 2, bloques = Math.ceil(segundos * fs / 128), semilla = 1, señales = [], gestos = [] }) => {
      const puestos = Object.entries({ mean: mean * 2.4, variance: (variance + 5) / 10, voltage1: log10K(uno), voltage2: log10K(dos), key: key / 5 });
      return enVoltios(enC(programa, MODULO, { fs, bloques, opciones, semilla, señales: señales.map(x => [x]), gestos: [...puestos.map(valor => ({ b: 0, valor })), ...gestos] }).sale);
    };
    /** Los pulsos de Key: la muestra en que empieza cada uno, con sus decimales, lo que dura, hasta dónde llega y su área. Una muestra a medias es un borde, y el que ya viene empezado no cuenta */
    const pulsos = (x, dial = 5) => {
      const r = reposo(dial), lado = Math.sign(dial), desde = (ALTO - FALTA) * Math.abs(dial) / 5 - lado * r, hasta = PUNTA * Math.abs(dial) / 5 - lado * r, todos = [];
      for (let i = 0; i < x.length; i++) {
        if (Math.abs(x[i] - r) < 1e-3) continue;
        let fin = i, area = 0, punta = 0;
        for (; fin < x.length && Math.abs(x[fin] - r) >= 1e-3; fin++) { area += lado * (x[fin] - r); punta = Math.max(punta, lado * x[fin]); }
        const entra = Math.min(1, lado * (x[i] - r) / desde), sale = Math.min(1, lado * (x[fin - 1] - r) / hasta);
        if (i && fin < x.length) todos.push({ i, en: i - entra, dura: (fin - i - 2 + entra + sale) / fs, punta, area: area / fs });
        i = fin;
      }
      return todos;
    };
    const entre = (p) => p.slice(1).map((q, i) => (q.en - p[i].en) / fs);

    it('Mean: uno cada 5 s, 2, 10,6 y 53 por segundo, a −5, 0, +2 y +5; y entre medias, la curva del circuito', () => {
      const tempo = (mean) => { const t = entre(pulsos(suena({ mean, segundos: Math.max(2, 2.3 / ritmo(mean)) })[2])); for (const x of t) cerca(x * fs, media(t) * fs, 0.1, `a ${mean}, regular (muestras)`); return 1 / media(t); };
      for (const [mean, hz] of TEMPO) cerca(tempo(mean) / hz, 1, 0.01, `Mean a ${mean}, contra ${hz} por segundo`);
      for (const mean of [-3, -2, -1, 1, 3, 4]) cerca(tempo(mean) / ritmo(mean), 1, 0.01, `Mean a ${mean}, contra ${ritmo(mean)}`);
    });
    it('Variance se suma antes de la exponencial: por octavas, todas igual de probables, y sin correr el ritmo de en medio', () => {
      // A tope y con Mean a 0, de uno cada 5 s a 30 por segundo. Siempre los 20 primeros de cada semilla: contar los que caben dejaría fuera los largos
      const t = Array.from({ length: 6 }, (_, s) => entre(pulsos(suena({ variance: 5, segundos: 60, semilla: s + 1 })[2])).slice(0, 20)).flat(), hz = t.map(x => 1 / x);
      assert.equal(t.length, 120);
      cerca(ritmo(0, 1), 30, 0.5, 'la cifra de la nota');
      assert.ok(Math.max(...hz) < 30 * 1.01 && Math.max(...hz) > 22, `el más rápido: ${Math.max(...hz)}`);   // el sorteo de 22 o más, uno de cada catorce
      cerca(Math.max(...t), 5, 0.01, 'el más lento (s)');
      const suelo = (sorteoDe(0.2, 0, 1) + 1) / 2;   // los que caen en el suelo de 5 s: uno de cada siete
      cerca(t.filter(x => x > 4.99).length / 120, suelo, 3.29 * Math.sqrt(suelo * (1 - suelo) / 120), 'cuántos en el suelo');
      cerca(Math.log2([...hz].sort((a, b) => a - b)[60] / 2), 0, 1.5, 'el de en medio, 2 por segundo (octavas)');   // ±0,15 de giro del sorteo, tres desviaciones
      // A medias y con Mean a +2 no toca el suelo: de cada espera se saca su sorteo, y han de ser todos igual de probables
      const w = entre(pulsos(suena({ mean: 2, variance: 0, segundos: 60 })[2])).map(x => sorteoDe(1 / x, 2, 0.5));
      assert.ok(w.length > 300 && pico(w) < 1.01, `${w.length} sorteos, hasta ${pico(w)}`);
      assert.ok(desigual(w) < DESIGUAL(w.length), `se reparten mal: ${desigual(w)}, y no ${DESIGUAL(w.length)}`);
      assert.ok(Math.abs(parecido(w.slice(1), w.slice(0, -1))) < PARECIDO(w.length), 'uno no depende del anterior');
    });
    it('Voltage 1 y 2: de −2,5 a +2,5 V, todos igual de probables, sin parecerse entre sí ni al anterior', () => {
      for (const semilla of [1, 2, 3]) {
        // A +5 hay 18,8 ms entre disparos y lo más que resbala son 13: justo antes del siguiente ya ha llegado
        const [uno, dos, key] = suena({ mean: 5, segundos: 40, semilla }), antes = pulsos(key).map(p => p.i - 2), n = antes.length;
        assert.ok(n > 2000);
        const v = [uno, dos].map(x => antes.map(i => x[i] / TOPE));
        for (const [k, x] of v.entries()) {
          assert.ok(pico(x) <= 1 + 1e-6 && Math.max(...x) > 0.99 && Math.min(...x) < -0.99, `Voltage ${k + 1}, semilla ${semilla}: hasta ${pico(x)}`);
          assert.ok(desigual(x) < DESIGUAL(n), `Voltage ${k + 1}, semilla ${semilla}: se reparte mal: ${desigual(x)}, y no ${DESIGUAL(n)}`);
          assert.ok(Math.abs(parecido(x.slice(1), x.slice(0, -1))) < PARECIDO(n), `Voltage ${k + 1}, semilla ${semilla}: se parece al anterior`);
        }
        for (const [que, a, b] of [['entre sí', v[0], v[1]], ['al otro, uno después', v[0].slice(1), v[1].slice(0, -1)], ['al otro, uno antes', v[1].slice(1), v[0].slice(0, -1)]])
          assert.ok(Math.abs(parecido(a, b)) < PARECIDO(n), `semilla ${semilla}: se parecen ${que}: ${parecido(a, b)}`);
      }
    });
    it('no saltan, resbalan: 7,2 ms de 0 a 2,5 V, y en cada cambio, lo que tardan los 5 µF', () => {
      const tarda = (de, a) => (a > de ? TAU_SUBE * Math.log((VCC - de) / (VCC - a)) : TAU_BAJA * Math.log((VCC + de) / (VCC + a)));
      cerca(tarda(0, TOPE) * 1e3, 7, 0.3, 'la cifra de la nota (ms)');
      const [uno, dos, key] = suena({ mean: 5, segundos: 10 }), p = pulsos(key); let sube = 0, baja = 0;
      for (const x of [uno, dos]) for (let k = 1; k < p.length - 1; k++) {
        const de = x[p[k].i - 2], a = x[p[k + 1].i - 2]; let i = p[k].i - 1;   // dos antes: si dispara casi en la muestra, su primer trozo no se ve
        while (x[i] === de) i++;
        const arranca = i;
        while (x[i] !== a) i++;
        cerca((i - arranca + 0.5) / fs * 1e3, tarda(de, a) * 1e3, 0.6e3 / fs, `de ${de} a ${a} V (ms)`);
        if (a > de) sube++; else baja++;
      }
      assert.ok(sube > 100 && baja > 100);
    });
    it('los mandos de Voltage, logarítmicos y cada uno el suyo', () => {
      const final = (x, k) => x[k][x[k].length - 1], entero = suena({});
      for (const d of [0, 1, 2.5, 5, 7.5, 9]) {
        const a = suena({ uno: d }), b = suena({ dos: d });
        cerca(final(a, 0), final(entero, 0) * log10K(d), 1e-5, `Voltage 1 a ${d}`); cerca(final(a, 1), final(entero, 1), 1e-6, 'y el 2, quieto');
        cerca(final(b, 1), final(entero, 1) * log10K(d), 1e-5, `Voltage 2 a ${d}`); cerca(final(b, 0), final(entero, 0), 1e-6, 'y el 1, quieto');
      }
      assert.equal(pico(suena({ uno: 0, dos: 0 })[0]), 0);
    });
    it('Key: 0,36 ms; a +5 llega a 9,3 V y descansa en −3,2, a −5 en +1,3; recto y en los dos sentidos', () => {
      cerca(PUNTA, 9.3, 0.05, 'la cifra de la nota'); cerca(reposo(5), -3.2, 0.05, 'la cifra de la nota'); cerca(reposo(-5), 1.3, 0.05, 'la cifra de la nota');
      for (const dial of [-5, -3, -1, 1, 2.5, 4, 5]) {
        const x = suena({ mean: 5, key: dial })[2], p = pulsos(x, dial), g = Math.abs(dial) / 5, lado = Math.sign(dial);
        assert.ok(p.length > 100, `a ${dial}, ${p.length} pulsos`);
        cerca(x[p[9].i - 1], reposo(dial), 1e-4, `a ${dial}, entre pulsos (V)`);
        for (const { dura, punta, area } of p) {
          cerca(dura * 1e3, 0.36, 0.0036, `a ${dial}, lo que dura (ms)`);
          // La punta es un instante, y una muestra guarda la media de la suya: se queda hasta 0,2 V por debajo
          assert.ok(punta <= PUNTA * g + 1e-5 && punta > (PUNTA - 0.2) * g, `a ${dial}, llega a ${punta} V`);
          cerca(area / (AREA * g - lado * reposo(dial) * DURA), 1, 0.003, `a ${dial}, el área del pulso`);
        }
      }
      assert.equal(pico(suena({ mean: 5, key: 0 })[2]), 0);
    });
    it('los dos voltajes y el pulso cambian a la vez, y con la misma semilla sale siempre lo mismo', () => {
      const x = suena({ mean: 3, variance: 2, segundos: 5, semilla: 7 }), [uno, dos, key] = x, p = pulsos(key);
      for (const { i } of p) for (const y of [uno, dos]) {
        assert.ok(y[i - 2] === y[i - 3] || i - p[p.findIndex(q => q.i === i) - 1]?.i < 0.0135 * fs, 'antes del disparo está quieto');
        assert.ok(y[i + 1] !== y[i - 1], `en la muestra ${i} no cambia`);
      }
      assert.deepEqual(suena({ mean: 3, variance: 2, segundos: 5, semilla: 7 }), x);
      const otra = suena({ mean: 3, variance: 2, segundos: 5, semilla: 8 });
      assert.ok([0, 1, 2].every(k => otra[k].some((v, i) => v !== x[k][i])), 'con otra semilla, otra cosa');
    });

    /** Ni V1 ni V2 cambian más deprisa de lo que dejan los 5 µF, haya pasado lo que haya pasado */
    const resbala = ([uno, dos], que) => {
      for (const [k, x] of [uno, dos].entries()) for (let i = 1; i < x.length; i++) {
        const d = x[i] - x[i - 1], cabe = d > 0 ? (VCC - x[i - 1]) / (TAU_SUBE * fs) : (VCC + x[i - 1]) / (TAU_BAJA * fs);
        if (!(Math.abs(d) <= cabe + 1e-5)) assert.fail(`${que}: Voltage ${k + 1} salta ${d} V en la muestra ${i}, y caben ${cabe}`);
      }
    };
    /** Un mando movido como lo mueve la aplicación, con 15 ms de suavizado: cada 130 ms, a otro sitio */
    const giro = (va, segundos) => { const a = new Float32Array(segundos * fs); let g = va[0]; for (let i = 0; i < a.length; i++) { g += (va[Math.floor(i / fs / 0.13) % va.length] - g) / (0.015 * fs); a[i] = g; } return a; };
    it('mover los mandos no chasquea ni inventa disparos', () => {
      const quieto = suena({ mean: 2, segundos: 6 }), donde = pulsos(quieto[2]).map(p => p.i);
      // Los de Voltage, girando: resbala igual, y los pulsos no se enteran
      const g = giro([1, 0, 1, 0.2], 6), a = suena({ mean: 2, uno: 0, dos: 0, segundos: 6, señales: [g], gestos: [{ b: 0, enchufa: [0, 'voltage1'] }, { b: 0, enchufa: [0, 'voltage2'] }] });
      resbala(a, 'girando Voltage'); assert.deepEqual(a[2], quieto[2]); assert.ok(pico(a[0]) > 0.5);
      // Key, de punta a punta: entre pulsos, lo que se mueve el mando (6 V por vuelta entera, como mucho) y nada más
      const k = giro([1, -1, 0, 1], 6), b = suena({ mean: 2, key: 0, segundos: 6, señales: [k], gestos: [{ b: 0, enchufa: [0, 'key'] }] });
      assert.deepEqual(b[0], quieto[0]);
      const cerca_ = new Uint8Array(k.length); for (const i of donde) cerca_.fill(1, i - 1, i + DURA * fs + 3);
      for (let i = 1; i < k.length; i++) if (!cerca_[i]) assert.ok(Math.abs(b[2][i] - b[2][i - 1]) <= 6 * Math.abs(k[i] - k[i - 1]) + 1e-5, `Key salta ${b[2][i] - b[2][i - 1]} V en la muestra ${i}`);
      // Mean, a saltos: el reloj no se corta ni dispara de más. De un disparo a otro, lo cargado suma siempre uno
      const van = [2, 5, 0, 3, -5, 4], cada = 200, saltos = suena({ mean: 2, bloques: 6000, gestos: Array.from({ length: 29 }, (_, i) => ({ b: (i + 1) * cada, valor: ['mean', van[(i + 1) % 6] * 2.4] })) }), p = pulsos(saltos[2]);
      const cargado = (en) => { const t = (en + 1) / 128 / cada, n = Math.floor(t); let s = 0; for (let i = 0; i <= n; i++) s += ritmo(van[i % 6]) * (i < n ? 1 : t - n) * cada * 128 / fs; return s; };
      resbala(saltos, 'a saltos de Mean'); assert.ok(p.length > 200, `${p.length}`);
      p.forEach((q, i) => cerca(cargado(q.en) / (i + 1), 1, 0.01, `al moverse Mean, el disparo ${i}`));
    });
    it('duerme sin cortar nada y despierta donde estaba, con los mandos donde se hayan dejado', () => {
      const x = suena({ mean: 2, bloques: 1500, gestos: [dormir(300, true), dormir(600, false), dormir(900, true), { b: 950, valor: ['key', -1] }, { b: 950, valor: ['voltage1', 0.1] }, dormir(1200, false)] });
      resbala(x, 'al dormir y despertar');
      const quieto = suena({ mean: 2, bloques: 900 });
      for (const k of [0, 1, 2]) {
        const y = x[k];
        assert.deepEqual(y.subarray(0, 300 * 128), quieto[k].subarray(0, 300 * 128));
        assert.ok(y.subarray(300 * 128, 600 * 128).every(v => v === y[300 * 128]), `dormido, la salida ${k} se mueve`);
        assert.deepEqual(y.subarray(600 * 128, 900 * 128), quieto[k].subarray(300 * 128, 600 * 128), `al despertar sigue por donde iba la salida ${k}`);
      }
      assert.ok(Math.abs(x[2][300 * 128] - reposo(5)) < 1e-4, 'dormido, Key descansa');
      const luego = x[2].subarray(1200 * 128), p = pulsos(luego, -5);
      cerca(luego[0], reposo(-5), 1e-4, 'Key, donde se ha dejado'); assert.ok(p.length >= 6, `${p.length}`);
      assert.ok(pico(x[0].subarray(1210 * 128)) <= 0.25 + 1e-6, 'Voltage 1, donde se ha dejado');
      // En mitad de un pulso, dormido no se queda arriba
      const [{ i }] = pulsos(suena({ mean: 5 })[2]).filter(q => q.i % 128 > 120), b = Math.ceil(i / 128), y = suena({ mean: 5, gestos: [dormir(b, true), dormir(b + 50, false)] })[2];
      assert.ok(y[b * 128 - 1] > 5, 'no es mitad de un pulso'); assert.ok(y.subarray(b * 128, (b + 51) * 128).every(v => Math.abs(v - reposo(5)) < 1e-4));
    });

    /** Después de lo que sea, los mandos a tope: ha de ir como nuevo */
    const sigueVivo = (caso, que) => {
      const fin = caso.bloques, puestas = new Map(), gestos = caso.gestos.filter(g => g.b < fin);
      for (const g of [...gestos].sort((x, y) => x.b - y.b)) { if (g.enchufa) puestas.set(String(g.enchufa), g.enchufa); if (g.suelta) puestas.delete(String(g.suelta)); }
      gestos.push(...[...puestas.values()].map(suelta => ({ b: fin, suelta })), dormir(fin, false), ...Object.entries({ mean: 12, variance: 0, voltage1: 1, voltage2: 1, key: 1 }).map(valor => ({ b: fin, valor })));
      const x = enVoltios(enC(programa, MODULO, { ...caso, bloques: fin + Math.ceil(fs / 128), gestos }).sale);
      for (const [k, tope] of [TOPE, TOPE, PUNTA].entries()) for (let i = 0; i < x[k].length; i++) if (!(Math.abs(x[k][i]) <= tope + 1e-5)) assert.fail(`${que}: ${x[k][i]} V en la salida ${k}, muestra ${i}`);   // un NaN tampoco pasa
      resbala(x, que);
      const p = pulsos(x[2].subarray(fin * 128 + 64));
      cerca(p.length, 53, 1, `${que}: después dispara`); for (const t of entre(p)) cerca(t * 53, 1, 0.01, `${que}: después, a su ritmo`);
      for (const k of [0, 1]) assert.ok(pico(x[k].subarray(fin * 128)) > 1.5, `${que}: Voltage ${k + 1}, mudo`);
    };
    it('a tope, a cero, con los mandos rotos y con todo al azar: ni NaN ni infinitos, no pasa de sus topes ni se queda mudo', () => {
      const bloques = Math.ceil(fs / 128), dado = azar(3), roto = [NaN, Infinity, -Infinity, 3e38, -3e38, 1e-40], mandos = Object.keys(MODULO.gira);
      const caso = (n, señales = [], gestos = []) => ({ fs, bloques, opciones, semilla: n, señales: señales.map(x => [x]), gestos: [...mandos.map((m, i) => ({ b: 0, valor: [m, MODULO.gira[m][[0, 1, 1][n] ?? i % 2]] })), ...gestos] });
      for (const n of [0, 1]) sigueVivo(caso(n), n ? 'a tope' : 'a cero');
      for (const malo of roto) sigueVivo(caso(3, [llena(1000, fs, i => (i % 128 && i !== 500 ? 0.3 : malo))], mandos.map(m => ({ b: 10, enchufa: [0, m] }))), `los mandos, con ${malo}`);
      for (const m of mandos) sigueVivo(caso(4, [llena(5000, fs, () => (dado() < 0.1 ? roto[dado() * 6 | 0] : 2 * dado() - 1))], [{ b: 5, enchufa: [0, m] }]), `${m}, roto`);
      sigueVivo(caso(5, [ruido(fs, 100), seno(fs, 9000, 1e6)], mandos.map((m, i) => ({ b: 5, enchufa: [i % 2, m] }))), 'los mandos, muy pasados');
      for (let n = 1; n <= SEMILLAS; n++) sigueVivo(alAzar(MODULO, n, fs, SEMILLAS > 9 ? 10 : 2), `al azar ${n}`);
    });
    it('contra la web, de aviso: fuera de los bordes del pulso y despierto, si se aparta más de −60 dB, hay que mirar por qué', async (t) => {
      let disparos = 0;
      for (let n = 1; n <= SEMILLAS; n++) {
        const caso = alAzar(MODULO, n, fs, SEMILLAS > 9 ? 10 : 2), js = enVoltios((await enJs(MODULO, caso)).sale), c = enVoltios(enC(programa, MODULO, caso).sale), N = js[0].length;
        // Dormida, la web calla y aquí se quedan las tensiones. Y el pulso empieza y acaba en la muestra entera: allí dura 17 o 16 muestras, y aquí 0,36 ms
        const duerme = new Uint8Array(N / 128); let d = 0, va = 0; const g = caso.gestos.filter(x => x.mensaje).sort((x, y) => x.b - y.b);
        for (let b = 0; b < duerme.length; b++) { for (; g[va]?.b === b; va++) d = +g[va].mensaje.dormant; duerme[b] = d; }
        const dB = (k, vale = () => true) => { let peor = 0; for (let i = 0; i < N; i++) if (!duerme[i >> 7] && vale(i)) peor = Math.max(peor, Math.abs(js[k][i] - c[k][i])); return 20 * Math.log10(peor / [TOPE, TOPE, PUNTA][k]); };
        // Dónde están los pulsos: el mismo caso, con Key quieto a tope
        const pulso = new Uint8Array(N), aTope = enVoltios(enC(programa, MODULO, { ...caso, gestos: [...caso.gestos.filter(x => ![x.valor?.[0], x.enchufa?.[1], x.suelta?.[1]].includes('key')), { b: 0, valor: ['key', 1] }] }).sale)[2];
        for (const { i } of pulsos(aTope)) { pulso.fill(1, i - 1, i + DURA * fs + 3); disparos++; }
        for (let b = 1; b < duerme.length; b++) if (duerme[b - 1] && !duerme[b]) pulso.fill(1, b * 128, b * 128 + DURA * fs + 1);   // dormida a medio pulso, la web suelta el resto al despertar
        const r = { uno: dB(0), dos: dB(1), key: dB(2, i => !pulso[i]) };
        t.diagnostic(`semilla ${n}: ${JSON.stringify(r)}; en los pulsos, ${dB(2).toFixed(1)} dB`);
        for (const [k, v] of Object.entries(r)) assert.ok(v <= -60, `semilla ${n}, ${k}: ${v} dB`);
      }
      assert.ok(disparos > 5 * SEMILLAS, `solo ${disparos} disparos: no se ha comparado nada`);
    });
  });
  it('no gasta más que el worklet', { skip: !GASTO }, async () => {
    for (const duerme of [false, true]) {
      const g = await gasto(programa, MODULO, { ...alAzar(MODULO, 1, 48000), señales: [[seno(48000, 3)]],
        gestos: [...Object.entries(MODULO.inicio).map(valor => ({ b: 0, valor })), { b: 0, enchufa: [0, 'key'] }, ...(duerme ? [dormir(0, true)] : []), ...Array.from({ length: 3750 }, (_, b) => ({ b, valor: ['voltage1', b % 99 / 99] }))] });
      console.log(duerme ? 'dormido' : 'despierto', JSON.stringify(g));
      if (!duerme) assert.ok(g.motor.mediana <= g.worklet.mediana);
    }
  });
});
