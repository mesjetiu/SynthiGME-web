// El modulador de anillo en el motor en C++ (motor/ringModulator.h): que haga lo que dicen el plano D100-05 C1 y el Handbook, a 48.000 y a 44.100.
// Las pasadas largas: SEMILLAS=50 ASAN=1 GASTO=1 node --test tests/motor/ringModulator.test.js
import { before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { ringModulatorConfig } from '../../src/assets/js/configs/index.js';
import { alAzar, azar, comparar, compilar, enC, exigirFicha, FRECUENCIAS, gasto, llena, ruido, salta, seno } from './modulo.comparar.mjs';

const { SEMILLAS = 3, ASAN, GASTO } = process.env;
const opciones = { circuito: ringModulatorConfig.circuito };
const MODULO = {
  nombre: 'ring-modulator', fichero: 'src/assets/js/worklets/ringModulator.worklet.js', entradas: 2, salidas: [1],
  variantes: [opciones], inicio: { level: 0.5 }, gira: { level: [0, 1] }, admite: { 0: [-5, 5], 1: [-5, 5], level: [0, 1] },
  mensajes: [() => ({ type: 'setDormant', dormant: true }), () => ({ type: 'setDormant', dormant: false }), () => ({ type: 'setDormant', dormant: false })],
  final: { type: 'stop' }
};

// Las cifras, escritas aquí y no leídas del código. De dónde sale cada una: module_research/ring_modulators/comprobacion_2026-12.md
const V = 4;                                  // V por unidad
const DIVISOR = 2200 / 2320;                  // C: R3 contra R2 + R3, en cada entrada
const ESCALA = 10, GANANCIA = 4.3;            // C: el 4214AP divide entre 10; 1 + R11/R12 (330K y 100K)
const FUGA = 5e-3 / 8;                        // HB: con 8 V en una sola entrada salen 5 mV
const TOPE_ENTRA = 10, TOPE_SALE = 10.5;      // C: LF355 y 3140, a ±12 V
const CORTE_ENTRA = 2.9, CORTE_SALE = 4.1;    // Hz. C: 47 µF y 47 µF en serie contra 2K32; 0,47 µF contra 82K
const SUMA = (a, b) => a * b * DIVISOR ** 2 / ESCALA * GANANCIA / 2;   // V, la suma y la resta de dos senos de a y b voltios
const dB = (x) => 20 * Math.log10(x);
const cerca = (x, y, margen, que) => assert.ok(Math.abs(x - y) <= margen, `${que}: ${x}, y no ${y} ± ${margen}`);
const dormir = (b, dormant) => ({ b, mensaje: { type: 'setDormant', dormant } });

describe('el modulador de anillo en C++', { skip: salta }, () => {
  let programa;
  before(() => { programa = compilar({ asan: !!ASAN }); });
  it('los mismos parámetros que en la web', () => exigirFicha(programa, MODULO));

  for (const fs of FRECUENCIAS) describe(`a ${fs}`, () => {
    /** Lo que sale, en voltios, con `a` y `b` (también en voltios) enchufadas desde el principio */
    const suena = ({ a, b, level = 1, segundos = 2, bloques = Math.ceil(segundos * fs / 128), señales = [], gestos = [] }) => {
      const van = [a, b].map(x => x && x.map(v => v / V));
      const s = [...van.map(x => [x ?? new Float32Array(1)]), ...señales.map(x => [x])];
      return enC(programa, MODULO, { fs, bloques, opciones, señales: s, gestos: [{ b: 0, valor: ['level', level] }, ...van.flatMap((x, i) => (x ? [{ b: 0, enchufa: [i, i] }] : [])), ...gestos] })
        .sale.map(v => v * V);
    };
    /** Los voltios que hay a f, en los últimos `segundos`, donde f ha de caber entera */
    const nota = (x, f, segundos = 1) => {
      const n = Math.round(segundos * fs), y = x.subarray(x.length - n), w = 2 * Math.PI * f / fs; let re = 0, im = 0;
      for (let i = 0; i < n; i++) { re += y[i] * Math.cos(w * i); im += y[i] * Math.sin(w * i); }
      return 2 * Math.hypot(re, im) / n;
    };
    const pico = (x) => x.reduce((m, v) => Math.max(m, Math.abs(v)), 0), salto = (x) => x.reduce((m, v, i) => (i ? Math.max(m, Math.abs(v - x[i - 1])) : 0), 0);
    const s = (hz, v, centro = 0) => seno(fs, hz, v, centro);

    it('A · B / 10: dos senos de 4 V dan la suma y la resta, con 3,1 V cada una, y de las notas de partida solo lo que se cuela', () => {
      cerca(SUMA(4, 4), 3.1, 0.01, 'la cifra de la nota');
      const x = suena({ a: s(1000, 4), b: s(300, 4) });
      for (const f of [1300, 700]) cerca(dB(nota(x, f) / SUMA(4, 4)), 0, 0.05, `${f} Hz (dB)`);
      for (const f of [1000, 300]) cerca(nota(x, f) / (4 * FUGA), 1, 0.05, `lo que se cuela a ${f} Hz`);
      for (const f of [1600, 2000, 600, 2300]) assert.ok(nota(x, f) < 1e-4, `${f} Hz no estaba: ${nota(x, f)} V`);
      const mitad = suena({ a: s(1000, 2), b: s(300, 4) });
      cerca(nota(mitad, 1300) / SUMA(2, 4), 1, 0.005, 'con la mitad en A, la mitad');
      const octava = suena({ a: s(500, 4), b: s(500, 4) });
      cerca(dB(nota(octava, 1000) / SUMA(4, 4)), 0, 0.05, 'la misma nota en las dos da su octava (dB)');
      cerca(octava.subarray(-fs).reduce((m, v) => m + v, 0) / fs, 0, 1e-3, 'y sin continua: C7 la quita');
    });
    it('con una sola entrada se cuelan 5 mV de 8 V, y sin ninguna, nada', () => {
      for (const que of ['a', 'b']) cerca(nota(suena({ [que]: s(1000, 8) }), 1000) * 1e3, 5, 0.25, `solo ${que} (mV)`);
      assert.ok(pico(suena({})) < 1e-9);
    });
    it('una tensión fija no pasa: no abre la otra entrada ni cambia el producto, y a 2,9 Hz pasa a −3 dB', () => {
      for (const fija of [4, -9]) cerca(nota(suena({ a: s(1000, 4), b: llena(1, fs, () => fija) }), 1000) / (4 * FUGA), 1, 0.05, `con ${fija} V en B`);
      const x = suena({ a: s(1000, 4), b: s(300, 4, 3) });
      cerca(dB(nota(x, 1300) / SUMA(4, 4)), 0, 0.05, 'un seno sobre 3 V, como sin ellos (dB)');
      // Enteras en 10 segundos. La de entrada, en las dos bandas de una nota de 1000 Hz
      const lenta = (f, otra) => { const g = (hz) => llena(fs * 10, fs, (_, t) => 4 * Math.sin(2 * Math.PI * hz * t)); return otra ? suena({ a: g(f), b: g(otra), segundos: 11 }) : suena({ a: g(1000), b: g(f), segundos: 11 }); };
      const entra = (f) => { const y = lenta(f); return [1000 - f, 1000 + f].map(g => dB(nota(y, g, 10) / SUMA(4, 4))); };
      for (const v of entra(CORTE_ENTRA)) cerca(v, -3.01, 0.1, 'a 2,9 Hz (dB)');
      for (const v of entra(CORTE_ENTRA / 29)) cerca(v, -29.25, 0.2, 'a 0,1 Hz, a 6 dB por octava');
      cerca(dB(nota(lenta(1000, 1000 + CORTE_SALE), CORTE_SALE, 10) / SUMA(4, 4)), -3.01, 0.1, 'la resta de dos notas a 4,1 Hz una de otra (dB)');
    });
    it('la entrada topa en ±10 V', () => {
      cerca(dB(nota(suena({ a: s(1000, 9.9), b: s(300, 1) }), 1300) / SUMA(9.9, 1)), 0, 0.05, 'con 9,9 V, entera (dB)');
      const c = TOPE_ENTRA / 30, recortado = 2 / Math.PI * 30 * (Math.asin(c) + c * Math.sqrt(1 - c * c));   // el fundamental de un seno de 30 V cortado a 10
      const a = s(1000, 30), b = s(300, 1);
      cerca(dB(nota(suena({ a, b }), 1300) / SUMA(recortado, 1)), 0, 0.1, 'A, con 30 V (dB)');
      cerca(dB(nota(suena({ a: b, b: a }), 1300) / SUMA(recortado, 1)), 0, 0.1, 'B, con 30 V (dB)');
    });
    it('la salida topa en 10,5 V, y el mando va antes del tope, en todo su recorrido', () => {
      const fuerte = suena({ a: s(1000, 10), b: s(300, 10) });
      assert.ok(pico(fuerte) <= TOPE_SALE * (1 + 1e-6), `pasa: ${pico(fuerte)}`); cerca(pico(fuerte), TOPE_SALE, 0.05, 'llega');
      assert.ok(nota(fuerte, 1900) > 0.1, 'a tope, recorta');
      // Con el mando a 0,25 no llega al tope: limpio. Si el mando fuera detrás, saldría recortado
      const baja = suena({ a: s(1000, 10), b: s(300, 10), level: 0.25 });
      cerca(dB(nota(baja, 1300) / (SUMA(10, 10) / 4)), 0, 0.05, 'con el mando antes del tope (dB)');
      assert.ok(nota(baja, 1900) < 1e-3, `recorta con el mando bajo: ${nota(baja, 1900)}`);
      for (const d of [0.5, 1, 2.5, 5, 7.5, 9, 10]) {   // W: 10K logarítmico; la base 100 es decisión nuestra
        const g = (100 ** (d / 10) - 1) / 99;
        cerca(dB(nota(suena({ a: s(1000, 4), b: s(300, 4), level: g }), 1300) / (SUMA(4, 4) * g)), 0, 0.05, `el mando a ${d} (dB)`);
      }
      assert.ok(pico(suena({ a: s(1000, 10), b: s(300, 10), level: 0 })) < 1e-9, 'a 0, callado');
    });
    it('dos notas agudas: su suma no vuelve como una nota ajena', (t) => {
      // Notas de hasta 20.000 Hz, que son las que se oyen: 60 dB por debajo de la resta. Decisión nuestra, el plano no tiene muestras
      const resta = SUMA(4, 4), ajena = (a, b) => dB(nota(suena({ a: s(a, 4), b: s(b, 4) }), fs - a - b) / resta);
      const peor = { dB: -Infinity };
      for (const a of [14000, 16000, 18000, 19000, 20000]) for (const b of [10000, 12500, 15000, 17500, 20000]) {
        if (fs - a - b > 20000 || a === b || [a, b].includes(fs - a - b)) continue;   // si cae en una de las dos, lo que se mide es lo que se cuela
        const d = ajena(a, b); if (d > peor.dB) Object.assign(peor, { dB: d, a, b, vuelve: fs - a - b });
      }
      t.diagnostic(`de dos notas de hasta 20.000 Hz a ${fs}, lo peor que vuelve: ${JSON.stringify(peor)}`);
      assert.ok(peor.dB < -60, JSON.stringify(peor));
      // Lo que no llega a esos 60: por encima de 20.000 Hz, a 44.100, la media banda no separa una nota de su espejo. Se deja dicho, con su cifra
      if (fs === 44100) cerca(ajena(21000, 20000), -27, 1, 'dos notas que no se oyen dan una que sí, a 3.100 Hz (dB)');
      cerca(dB(nota(suena({ a: s(9000, 4), b: s(17000, 4) }), 8000) / resta), 0, 0.05, 'la resta de 9.000 y 17.000, entera (dB)');
      const d = ajena(9000, 17000);
      t.diagnostic(`9.000 y 17.000 Hz a ${fs}: la suma vuelve a ${fs - 26000} Hz, ${d.toFixed(1)} dB por debajo de la resta`);
      assert.ok(d < (fs - 26000 > 20000 ? -50 : -60), `9.000 y 17.000: ${d} dB`);   // a 48.000 cae en 22.000 Hz, donde no se oye y el filtro aún baja
    });

    // Un bloque es un periodo de A y medio de B: al empezar cada bloque par las dos cruzan el cero, y un corte ahí no está en la señal
    const A = llena(128, fs, i => 4 * Math.sin(2 * Math.PI * i / 128)), B = llena(256, fs, i => 4 * Math.sin(2 * Math.PI * i / 256)), W = fs / 128;
    const trozo = (x, de, a) => x.subarray(de * 128, a * 128), nivel = (x, b) => { const y = trozo(x, b, b + 20); let re = 0, im = 0; for (let i = 0; i < y.length; i++) { re += y[i] * Math.cos(3 * Math.PI * i / 128); im += y[i] * Math.sin(3 * Math.PI * i / 128); } return 2 * Math.hypot(re, im) / y.length; };
    it('mover el mando no chasquea', () => {
      // Como lo mueve la aplicación, con 15 ms de suavizado: de 10 a 0, a 10, a 5 y a 10, y otra vez
      const va = [0, 1, 0.1, 1], giro = new Float32Array(1000 * 128); let g = 1;
      for (let i = 0; i < giro.length; i++) { if (i >= 100 * 128) g += (va[Math.floor(i / 128 / 50) % 4] - g) / (0.015 * fs); giro[i] = g; }
      const x = suena({ a: A, b: B, level: 0, bloques: 1000, señales: [giro], gestos: [{ b: 0, enchufa: [2, 'level'] }] });
      const quieta = salto(trozo(x, 60, 99)), alto = pico(trozo(x, 60, 99)), movida = salto(trozo(x, 100, 1000));
      assert.ok(movida <= 1.001 * quieta + alto / (0.015 * fs), `salta ${movida}, y quieta ${quieta}`);
    });
    it('cambiar lo que entra no chasquea, y lo nuevo sale entero', () => {
      const C = llena(64, fs, i => 2 * Math.sin(2 * Math.PI * i / 64) / V), x = suena({ a: A, b: B, bloques: 900, señales: [C], gestos: [
        { b: 200, suelta: [0, 0] }, { b: 300, enchufa: [0, 0] }, { b: 400, suelta: [1, 1] }, { b: 500, enchufa: [1, 1] }, { b: 600, suelta: [0, 0] }, { b: 600, enchufa: [2, 0] }, { b: 700, suelta: [2, 0] }, { b: 700, enchufa: [0, 0] }] });
      const quieta = salto(trozo(x, 150, 199));
      for (const [que, b] of [['quitar A', 200], ['poner A', 300], ['quitar B', 400], ['poner B', 500], ['cambiar A', 600], ['volver', 700]]) {
        const y = salto(trozo(x, b - 2, b + 90)); assert.ok(y <= 1.15 * quieta, `al ${que}: salta ${y}, y quieta ${quieta}`);
      }
      for (const b of [170, 370, 570, 870]) cerca(dB(nivel(x, b) / nivel(x, 170)), 0, 0.1, `el nivel en el bloque ${b} (dB)`);
      cerca(dB(nivel(x, 170) / SUMA(4, 4)), 0, 0.1, `la suma, ${1.5 * W} Hz (dB)`);
      for (const b of [270, 470]) assert.ok(nivel(x, b) < 0.01, `sin una de las dos no hay suma: ${nivel(x, b)}`);
    });
    it('duerme callado y despierta sin un salto, con el mando donde se haya dejado', () => {
      const x = suena({ a: A, b: B, bloques: 900, gestos: [dormir(200, true), { b: 250, valor: ['level', 0.25] }, dormir(300, false), dormir(500, true), { b: 550, valor: ['level', 1] }, dormir(600, false)] });
      const quieta = salto(trozo(x, 150, 199));
      assert.equal(pico(trozo(x, 200, 300)), 0); assert.equal(pico(trozo(x, 500, 600)), 0);
      for (const b of [200, 300, 500, 600]) assert.ok(salto(trozo(x, b - 2, b + 90)) <= 1.15 * quieta, `en el bloque ${b}: salta ${salto(trozo(x, b - 2, b + 90))}, y quieta ${quieta}`);
      for (const [b, es] of [[370, 0.25], [670, 1]]) cerca(dB(nivel(x, b) / SUMA(4, 4) / es), 0, 0.1, `despierto, en el bloque ${b} (dB)`);
      // Dormido a media nota y ya sin nada enchufado, al despertar no suelta lo que le quedaba
      const y = suena({ a: s(1000, 4), b: s(330, 4), bloques: 400, gestos: [dormir(201, true), { b: 250, suelta: [0, 0] }, { b: 250, suelta: [1, 1] }, dormir(300, false)] });
      assert.ok(pico(trozo(y, 300, 400)) < 1e-9, `suelta ${pico(trozo(y, 300, 400))} V`);
    });

    /** Todo al azar, y cuando una entrada se queda libre, una señal nuestra en ella: si no, casi nunca están las dos. Nunca dos en una, que el comparador no suma */
    const conSeñal = (n, segundos) => {
      const caso = alAzar({ ...MODULO, final: null }, n, fs, segundos), k = caso.señales.length, nuestra = [true, true];
      const gestos = [0, 1].map(d => ({ b: 0, enchufa: [k + d, d] }));
      for (const g of [...caso.gestos].sort((x, y) => x.b - y.b)) {
        const d = (g.enchufa ?? g.suelta)?.[1];
        if (typeof d !== 'number') { gestos.push(g); continue; }
        if (g.enchufa && nuestra[d]) gestos.push({ b: g.b, suelta: [k + d, d] });
        gestos.push(g); nuestra[d] = !g.enchufa;
        if (g.suelta) gestos.push({ b: g.b, enchufa: [k + d, d] });
      }
      return { ...caso, señales: [...caso.señales, [s(700, 1)], [ruido(fs, 1, n)]], gestos };
    };

    /** Después de lo que sea, dos senos limpios: ha de sonar como nuevo */
    const sigueVivo = (caso, que) => {
      const fin = caso.bloques, puestas = new Map(), gestos = caso.gestos.filter(g => g.b < fin), seg = Math.ceil(1.5 * fs / 128);
      for (const g of [...gestos].sort((x, y) => x.b - y.b)) { if (g.enchufa) puestas.set(String(g.enchufa), g.enchufa); if (g.suelta) puestas.delete(String(g.suelta)); }
      const n = caso.señales.length, señales = [...caso.señales, [s(1000, 1)], [s(300, 1)]];
      gestos.push(...[...puestas.values()].map(suelta => ({ b: fin, suelta })), dormir(fin, false), { b: fin, valor: ['level', 1] }, { b: fin, enchufa: [n, 0] }, { b: fin, enchufa: [n + 1, 1] });
      const { sale } = enC(programa, MODULO, { ...caso, bloques: fin + seg, señales, gestos }), x = sale.map(v => v * V);
      for (let i = 0; i < x.length; i++) assert.ok(Math.abs(x[i]) <= TOPE_SALE * (1 + 1e-6), `${que}: ${x[i]} V en la muestra ${i}`);   // un NaN tampoco pasa
      cerca(dB(nota(x, 1300) / SUMA(4, 4)), 0, 0.05, `${que}: después suena (dB)`);
    };
    it('a tope, a cero, con las entradas rotas y con todo al azar: ni NaN ni infinitos, no pasa del tope ni se queda mudo', () => {
      const bloques = Math.ceil(fs / 128), dado = azar(3), roto = [NaN, Infinity, -Infinity, 3e38, -3e38, 1e-40];
      const caso = (señales, gestos, level = 1) => ({ fs, bloques, opciones, señales: señales.map(x => [x]), gestos: [{ b: 0, valor: ['level', level] }, { b: 0, enchufa: [0, 0] }, { b: 0, enchufa: [1, 1] }, ...gestos] });
      const cuadrada = (hz, v) => llena(fs, fs, (_, t) => (t * hz % 1 < 0.5 ? v : -v));
      sigueVivo(caso([cuadrada(1000, 1e6), cuadrada(1700, 1e6)], []), 'a tope');
      sigueVivo(caso([ruido(fs, 100), ruido(fs, 100, 9)], []), 'ruido muy pasado');
      sigueVivo(caso([new Float32Array(1), new Float32Array(1)], [], 0), 'a cero');
      for (const malo of roto) sigueVivo(caso([llena(1000, fs, i => (i === 500 ? malo : Math.sin(i / 9))), s(300, 1)], []), `una muestra de ${malo}`);
      sigueVivo(caso([llena(5000, fs, () => (dado() < 0.1 ? roto[dado() * 6 | 0] : 2 * dado() - 1)), llena(7000, fs, () => (dado() < 0.1 ? roto[dado() * 6 | 0] : 2 * dado() - 1))], []), 'las dos, rotas');
      sigueVivo(caso([s(1000, 1), s(300, 1), llena(900, fs, i => (i % 90 ? 0 : roto[i / 90 % 3]))], [{ b: 10, enchufa: [2, 'level'] }]), 'el mando, roto');
      for (let n = 1; n <= SEMILLAS; n++) sigueVivo(conSeñal(n, SEMILLAS > 9 ? 10 : 2), `al azar ${n}`);
    });
    it('contra la web, de aviso: si se aparta más de −60 dB, hay que mirar por qué', async (t) => {
      let suenan = 0;
      for (let n = 1; n <= SEMILLAS; n++) {
        const r = await comparar(programa, MODULO, conSeñal(n, SEMILLAS > 9 ? 10 : 2));
        t.diagnostic(`semilla ${n}: ${r.dB} dB, ${r.distintas} muestras distintas`);
        assert.ok(r.dB <= -60 && !r.avisoMal, `semilla ${n}: ${JSON.stringify({ ...r, dB: String(r.dB) })}`);
        suenan += r.pico > 0.1;
      }
      assert.ok(suenan > SEMILLAS / 2, `solo suenan ${suenan}: no se ha comparado nada`);   // alguna se pasa callada, con el mando abajo o dormida
    });
  });
  it('no gasta más que el worklet', { skip: !GASTO }, async () => {
    const g = await gasto(programa, MODULO, { ...alAzar(MODULO, 1, 48000), señales: [[seno(48000, 1000)], [seno(48000, 300)]],
      gestos: [{ b: 0, enchufa: [0, 0] }, { b: 0, enchufa: [1, 1] }, ...Array.from({ length: 3750 }, (_, b) => ({ b, valor: ['level', b % 99 / 99] }))] });
    console.log(JSON.stringify(g));
    assert.ok(g.motor.mediana <= g.worklet.mediana);
  });
});
