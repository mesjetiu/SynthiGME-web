// El seguidor de envolvente en el motor en C++ (motor/envelopeFollower.h): que haga lo que dicen los planos D100-14 C1 y W, a 48.000 y a 44.100.
// Las pasadas largas: SEMILLAS=50 ASAN=1 GASTO=1 node --test tests/motor/envelopeFollower.test.js
import { before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { envelopeFollowerConfig } from '../../src/assets/js/configs/index.js';
import { alAzar, azar, comparar, compilar, enC, enJs, exigirFicha, FRECUENCIAS, gasto, llena, ruido, salta, seno } from './modulo.comparar.mjs';

const { SEMILLAS = 3, ASAN, GASTO } = process.env;
const conMando = (initialLevel) => ({ ...envelopeFollowerConfig.audio, initialLevel });
const poner = (b, value, deGolpe) => ({ b, mensaje: { type: 'setLevel', value, ...(deGolpe && { deGolpe }) } });
const dormir = (b, dormant) => ({ b, mensaje: { type: 'setDormant', dormant } });
const MUEVE = [(a) => poner(0, 10 * a()).mensaje, (a) => poner(0, 10 * a(), true).mensaje, (a) => poner(0, 10 * a(), 'momento').mensaje, (a) => poner(0, a() < 0.5 ? 0 : 10).mensaje];
const MODULO = {
  nombre: 'envelope-follower', fichero: 'src/assets/js/worklets/envelopeFollower.worklet.js', entradas: 1, salidas: [1],
  variantes: [0, 2, 9, 10].map(conMando), admite: { 0: [-0.5, 0.5] }, mensajes: MUEVE
};
const DUERME = { ...MODULO, mensajes: [...MUEVE, () => dormir(0, true).mensaje, () => dormir(0, false).mensaje, () => dormir(0, false).mensaje] };

// Las cifras, escritas aquí y no leídas del código. De dónde sale cada una: module_research/envelope_followers/NOTAS.md
const V = 4;                                         // V por unidad
const OHMIOS = 110e3, CORTE = 1.45;                  // C: el pin de 100K y R1, 10K. Con C1, 1 µF, 1,45 Hz
const IS = 2.52e-9, NVT = 1.752 * 0.02585;           // 1N4148, el modelo habitual: el plano no lo dice
// C: R11/(R6+R8) para la corriente que entra (señal positiva, D1); para la que sale (negativa, D4), (1 + R11/((R6+R8) ‖ R10)) · R12/(R7+R9+R12).
// O sea 28,2 y 30,3: pesa un 7,5 % más el semiciclo NEGATIVO. En las notas la frase dice lo contrario que sus propias cifras; mandan las cifras
const POS = 220 / 7.8, NEG = (1 + 220 / 7.8 + 220 / 100) * 220 / 227.8;
const POLOS = [33, 41];                              // Hz. C: R11 con C4, y R6 ‖ R8 con C3
const TOPE = 10.5;                                   // V. C: 3140 a ±12 V
const MANDO_S = 0.015, MOMENTO_S = 0.0012;           // decisión nuestra: lo que tarda el mando en llegar, con la mano y sin ella
const dB = (x) => 20 * Math.log10(x);
const cerca = (x, y, margen, que) => assert.ok(Math.abs(x - y) <= margen, `${que}: ${x}, y no ${y} ± ${margen}`);
/** Lo que da el rectificador a A2 con `v` voltios en la entrada, en voltios de la salida de A2 */
const A2 = (v) => NVT * Math.log1p(Math.abs(v) / OHMIOS / IS) * (v > 0 ? POS : NEG);
/** Un ciclo de un seno de `v` voltios, por A2: su media (n = 0) o su armónico n */
const armonico = (v, n) => { const P = 20000; let re = 0, im = 0; for (let i = 0; i < P; i++) { const w = 2 * Math.PI * (i + 0.5) / P, y = A2(v * Math.sin(w)); re += y * Math.cos(n * w); im += y * Math.sin(n * w); } return Math.hypot(re, im) * (n ? 2 : 1) / P; };
const SALE = (v) => armonico(v, 0);
/** Los dos polos: cuánto dejan pasar a f, y cuánto han subido a los t segundos de un escalón */
const PASA = (f) => POLOS.reduce((g, p) => g / Math.hypot(1, f / p), 1);
const SUBIDA = (t) => { const [p, q] = POLOS.map(x => 2 * Math.PI * x); return 1 - (q * Math.exp(-p * t) - p * Math.exp(-q * t)) / (q - p); };
const TARDA = (y) => { let t = 0; while (SUBIDA(t) < y) t += 1e-6; return t; };
/** Lo más que puede cambiar la salida de una muestra a otra si A2 pasa de golpe de 0 a 14 V, lo que pide una señal de 4 V con el tope quitado */
const SALTO = (fs) => { let m = 0; for (let t = 0; t < 0.03; t += 1 / fs) m = Math.max(m, SUBIDA(t + 1 / fs) - SUBIDA(t)); return 14 * m; };

describe('el seguidor de envolvente en C++', { skip: salta }, () => {
  let programa;
  before(() => { programa = compilar({ asan: !!ASAN }); });
  it('los mismos parámetros que en la web', () => exigirFicha(programa, MODULO));

  for (const fs of FRECUENCIAS) describe(`a ${fs}`, () => {
    const s = (hz, v, centro = 0) => seno(fs, hz, v, centro), B = (segundos) => Math.round(segundos * fs / 128);
    /** Lo que sale, en voltios, con `x` (también en voltios) enchufada desde el principio */
    const suena = ({ x, mando = 10, segundos = 1, señales = [], gestos = [] }) => enC(programa, MODULO, {
      fs, bloques: B(segundos), opciones: conMando(mando), señales: [x ?? new Float32Array(1), ...señales].map(y => [y.map(v => v / V)]),
      gestos: [...(x ? [{ b: 0, enchufa: [0, 0] }] : []), ...gestos]
    }).sale.map(v => v * V);
    const final = (x, segundos = 0.5) => x.subarray(x.length - Math.round(segundos * fs)), media = (x) => x.reduce((m, v) => m + v, 0) / x.length;
    const pico = (x) => x.reduce((m, v) => Math.max(m, Math.abs(v)), 0), salto = (x) => x.reduce((m, v, i) => (i ? Math.max(m, Math.abs(v - x[i - 1])) : 0), 0);
    const nivel = (x, segundos) => media(final(x, segundos)), vaiven = (x) => { const y = final(x); return y.reduce((m, v) => Math.max(m, v), -99) - y.reduce((m, v) => Math.min(m, v), 99); };
    const nota = (x, f) => { const y = final(x, 1), w = 2 * Math.PI * f / fs; let re = 0, im = 0; for (let i = 0; i < y.length; i++) { re += y[i] * Math.cos(w * i); im += y[i] * Math.sin(w * i); } return 2 * Math.hypot(re, im) / y.length; };

    it('0,9 V por cada 6 dB con el mando a 10: 1,2 mV dan 1,6 V; 1 V, 9,9 V; arriba topa en 10,5 V', (t) => {
      const da = (v) => nivel(suena({ x: s(1000, v) }));
      cerca(da(0.0012), 1.6, 0.05, '1,2 mV'); cerca(da(1), 9.9, 0.05, '1 V');   // las dos están redondeadas a décimas
      const pasos = [];
      for (let v = 0.0012; v <= 1; v *= 2) cerca(da(v), SALE(v), 0.02, `${(v * 1e3).toFixed(1)} mV`);
      for (let v = 1; v > 0.002; v /= 2) pasos.push(da(v) - da(v / 2));
      t.diagnostic(`por cada 6 dB, de 1 V abajo: ${pasos.map(p => p.toFixed(3))} V`);
      for (const p of pasos.slice(0, 6)) cerca(p, 0.9, 0.04, 'por cada 6 dB, de 1 V a 16 mV');
      // Más abajo la corriente se acerca a Is y el diodo se tuerce, también en el plano: eso lo mira SALE, arriba, nivel a nivel
      cerca((da(1) - da(0.0012)) / Math.log2(1 / 0.0012), (9.9 - 1.6) / Math.log2(1 / 0.0012), 0.01, 'de media, de 1,2 mV a 1 V');
      for (const v of [2, 4, 10]) { const x = suena({ x: s(1000, v) }); cerca(nivel(x), TOPE, 1e-3, `${v} V`); assert.ok(pico(x) <= TOPE * (1 + 1e-6), `pasa: ${pico(x)}`); }
      assert.ok(pico(suena({})) < 1e-9, 'sin señal, 0 V');
    });
    it('da lo mismo de 50 a 15.000 Hz, quieto, y con ruido', (t) => {
      // En el plano nada baja antes de ahí. 0,1 V son 0,7 dB de entrada: decisión nuestra, lo que se perdona por ir a muestras
      const va = SALE(1), peor = { V: 0 };
      for (const hz of [50, 100, 440, 1000, 1001, 3001, 4801, 7351, 8001, 11026, 12001, 14001, 15000]) {
        const x = suena({ x: s(hz, 1), segundos: 1.5 }), d = Math.abs(nivel(x) - va);
        if (d > peor.V) Object.assign(peor, { V: d, hz });
        cerca(nivel(x), va, 0.1, `${hz} Hz`);
        if (hz > 900) assert.ok(vaiven(x) < 0.06, `${hz} Hz: va y viene ${vaiven(x)} V`);
      }
      t.diagnostic(`de 50 a 15.000 Hz, lo que más se aparta: ${JSON.stringify(peor)}`);
      const a = azar(11), blanco = llena(fs * 4, fs, () => 0.2 * Math.sqrt(-2 * Math.log(1 - a())) * Math.cos(2 * Math.PI * a()));
      let espera = 0, peso = 0; for (let z = 0.0005; z < 6; z += 0.001) { const p = Math.exp(-z * z / 2); espera += p * (A2(0.2 * z) + A2(-0.2 * z)) / 2; peso += p; }
      const r = nivel(suena({ x: blanco, segundos: 4.5 }), 4);
      t.diagnostic(`ruido blanco de 0,2 V eficaces: ${r.toFixed(3)} V, y ${(espera / peso).toFixed(3)} en el plano`);
      cerca(r, espera / peso, 0.12, 'ruido blanco');
    });
    it('el mando: a 10, derecho; a 5, nada; a 0, lo mismo del revés', () => {
      for (const [v, todo] of [[0.1, SALE(0.1)], [4, TOPE]]) for (const d of [0, 1, 2.5, 4, 5, 6, 7.5, 9, 10]) cerca(nivel(suena({ x: s(1000, v), mando: d })), todo * (2 * d / 10 - 1), 0.02, `con ${v} V, a ${d}`);
      assert.ok(pico(suena({ x: s(1000, 4), mando: 5 })) < 1e-9, 'a 5, nada');
    });
    it('onda completa, y el semiciclo negativo pesa un 7,5 % más', () => {
      // Una cuadrada lenta: da tiempo a ver cada semiciclo por separado, y C1 los descarga igual
      const medio = 50 * 128, x = suena({ x: llena(2 * medio, fs, i => (i < medio ? 0.1 : -0.1)), segundos: 2 }), fin = Math.floor(x.length / (2 * medio)) * 2 * medio;
      const neg = x[fin - 1], pos = x[fin - 1 - medio];
      assert.ok(pos > 4 && neg > 4, `los dos para arriba: ${pos} y ${neg}`);
      cerca(neg / pos, NEG / POS, 0.002, 'negativo entre positivo');
      cerca(NEG / POS, 1.075, 0.001, 'la cifra de la nota');
    });
    it('sube y baja con dos polos, a 33 y 41 Hz, y deja el rizado que toca con una nota grave', (t) => {
      const v = 0.02, va = SALE(v), a = B(0.6);
      // Encendida desde el principio, sube; y al soltarla, baja
      const y = suena({ x: s(2000, v), segundos: 1, gestos: [{ b: a, suelta: [0, 0] }] }), cuando = (desde, llega) => { let i = desde; while (!llega(y[i] / va)) i++; return (i - desde) / fs * 1e3; };
      const mide = {};
      for (const p of [0.1, 0.5, 0.9]) { const ms = TARDA(p) * 1e3; mide[`sube ${p}`] = [cuando(0, r => r >= p), ms]; mide[`baja ${p}`] = [cuando(a * 128, r => r <= 1 - p), ms]; }
      t.diagnostic(`ms, medido y del plano: ${JSON.stringify(mide)}`);
      for (const [que, [es, ha]] of Object.entries(mide)) cerca(es, ha, que === 'baja 0.9' ? 1.2 : 0.5, `${que} (ms)`);   // al final de la bajada aún se descarga C1
      // El doble de la nota es la onda completa, y pasa por los dos polos. La nota misma es lo que un semiciclo pesa más que el otro: llega igual
      // a los dos nodos, C3 no la ve (está entre ellos) y solo la frena R11 con C4
      const g = suena({ x: s(40, 0.1), segundos: 2 });
      cerca(nota(g, 80) / (armonico(0.1, 2) * PASA(80)), 1, 0.03, 'el rizado a 80 Hz de una nota de 40');
      cerca(nota(g, 40) / (armonico(0.1, 1) / Math.hypot(1, 40 / POLOS[0])), 1, 0.03, 'el rizado a 40 Hz');
      t.diagnostic(`el rizado de una nota de 40 Hz y 0,1 V: ${nota(g, 80).toFixed(3)} V a 80 Hz y ${nota(g, 40).toFixed(3)} a 40`);
    });
    it('una tensión fija no pasa: a 1,45 Hz, −3 dB', () => {
      const fija = suena({ x: Float32Array.of(5), segundos: 3 });
      assert.ok(pico(final(fija)) < 1e-3, `con 5 V fijos salen ${pico(final(fija))}`);
      for (const c of [3, -5]) cerca(nivel(suena({ x: s(1000, 0.1, c), segundos: 3 })), SALE(0.1), 0.02, `un seno sobre ${c} V`);
      for (const f of [CORTE, CORTE / 10]) {
        const n = Math.round(fs / f), y = suena({ x: llena(n, fs, i => 0.5 * Math.sin(2 * Math.PI * i / n)), segundos: 2.02 / f + 1 });
        cerca(media(y.subarray(y.length - n)), SALE(0.5 / Math.hypot(1, CORTE / f)), 0.03, `a ${f} Hz`);
      }
    });

    it('mover el mando no chasquea', () => {
      const x = s(1000, 1), va = SALE(1), quieta = salto(final(suena({ x })));
      const mover = (deGolpe) => suena({ x, segundos: 1.6, gestos: [0, 10, 5, 7, 0, 10].map((v, i) => poner(B(0.3 + 0.2 * i), v, deGolpe)) });
      for (const [que, tarda] of [[undefined, MANDO_S], ['momento', MOMENTO_S]]) {
        const y = mover(que), salta = salto(y.subarray(B(0.2) * 128));
        assert.ok(salta <= 1.02 * (quieta + 2 * va / (tarda * fs)), `${que}: salta ${salta}`);
        cerca(nivel(y, 0.1), va, 0.03, `${que}: y llega`);
      }
    });
    it('cambiar lo que entra no chasquea, y lo nuevo sale entero', () => {
      const y = suena({ x: s(1000, 4), segundos: 6, señales: [s(700, 0.01), s(440, 0.3, 2)], gestos: [
        { b: B(0.5), suelta: [0, 0] }, { b: B(2), enchufa: [1, 0] }, { b: B(2.5), suelta: [1, 0] }, { b: B(2.5), enchufa: [0, 0] }, { b: B(3), suelta: [0, 0] }, { b: B(3), enchufa: [2, 0] }] });
      assert.ok(salto(y) <= SALTO(fs), `salta ${salto(y)}, y puede ${SALTO(fs)}`);
      const en = (t) => media(y.subarray(B(t) * 128 - 4410, B(t) * 128));
      cerca(en(0.5), TOPE, 1e-3, '4 V'); assert.ok(en(2) < 0.01, `suelto: ${en(2)}`); cerca(en(2.5), SALE(0.01), 0.03, '10 mV'); cerca(en(3), TOPE, 1e-3, 'otra vez 4 V'); cerca(en(6), SALE(0.3), 0.03, '0,3 V sobre 2 V fijos');
    });
    it('se duerme sin un corte, calla del todo, y despierta donde está lo que entra', () => {
      for (const centro of [0, 3]) {   // dormido, lo que entra pasa a ir sobre 3 V fijos: al despertar no han de contar como señal
        const y = suena({ x: s(1000, 0.1), segundos: 4, señales: [s(1000, 0.1, centro)], gestos: [dormir(B(2), true), poner(B(2.1), 2.5), { b: B(2.1), suelta: [0, 0] }, { b: B(2.1), enchufa: [1, 0] }, dormir(B(3.5), false)] });
        const trozo = (a, b) => y.subarray(B(a) * 128, B(b) * 128);
        assert.ok(salto(trozo(1.9, 4)) <= SALTO(fs), `salta ${salto(trozo(1.9, 4))}`);
        assert.equal(pico(trozo(2.2, 3.5)), 0);
        for (const [a, b] of [[3.54, 3.6], [3.9, 4]]) cerca(media(trozo(a, b)), -SALE(0.1) / 2, 0.05, `despierto, sobre ${centro} V, a los ${Math.round((a - 3.5) * 1e3)} ms`);
      }
    });

    /** Después de lo que sea, un seno limpio: ha de dar lo suyo */
    const sigueVivo = (caso, que) => {
      const fin = caso.bloques, puestas = new Map(), gestos = caso.gestos.filter(g => g.b < fin);
      for (const g of [...gestos].sort((x, y) => x.b - y.b)) { if (g.enchufa) puestas.set(String(g.enchufa), g.enchufa); if (g.suelta) puestas.delete(String(g.suelta)); }
      gestos.push(...[...puestas.values()].map(suelta => ({ b: fin, suelta })), dormir(fin, false), poner(fin, 10), { b: fin, enchufa: [caso.señales.length, 0] });
      const x = enC(programa, MODULO, { ...caso, bloques: fin + B(2), señales: [...caso.señales, [s(1000, 0.1 / V)]], gestos }).sale.map(v => v * V);
      for (let i = 0; i < x.length; i++) assert.ok(Math.abs(x[i]) <= TOPE * (1 + 1e-6), `${que}: ${x[i]} V en la muestra ${i}`);   // un NaN tampoco pasa
      cerca(nivel(x, 0.1), SALE(0.1), 0.05, `${que}: después`);
    };
    it('a tope, a cero, con la entrada rota y con todo al azar: ni NaN ni infinitos, no pasa del tope ni se queda mudo', () => {
      const dado = azar(3), roto = [NaN, Infinity, -Infinity, 3e38, -3e38, 1e-40];
      const caso = (x, gestos = [], mando = 10) => ({ fs, bloques: B(1), opciones: conMando(mando), señales: [[x]], gestos: [{ b: 0, enchufa: [0, 0] }, ...gestos] });
      sigueVivo(caso(llena(fs, fs, (_, t) => (t * 1000 % 1 < 0.5 ? 1e6 : -1e6))), 'a tope');
      sigueVivo(caso(ruido(fs, 100)), 'ruido muy pasado');
      sigueVivo(caso(new Float32Array(1), [], 0), 'a cero');
      for (const malo of roto) sigueVivo(caso(llena(1000, fs, i => (i === 500 ? malo : Math.sin(i / 9)))), `una muestra de ${malo}`);
      sigueVivo(caso(llena(5000, fs, () => (dado() < 0.1 ? roto[dado() * 6 | 0] : 2 * dado() - 1))), 'rota');
      sigueVivo(caso(s(1000, 1), roto.slice(0, 3).map((v, i) => poner(10 + i, v))), 'el mando, roto');
      for (let n = 1; n <= SEMILLAS; n++) sigueVivo(alAzar(DUERME, n, fs, SEMILLAS > 9 ? 10 : 2), `al azar ${n}`);
    });
    it('contra la web, de aviso: se aparta porque allí el rectificador solo mira en las muestras', async (t) => {
      // La web con ocho veces más muestras es la que da la nota buena: a ella se ha de parecer el motor, más que la web de hoy
      for (const hz of [1000, 8001]) {
        const x = (f) => ({ fs: f, bloques: Math.ceil(f / 128), opciones: conMando(10), señales: [[seno(f, hz, 0.25)]], gestos: [{ b: 0, enchufa: [0, 0] }] });
        const motor = enC(programa, MODULO, x(fs)).sale, hoy = (await enJs(MODULO, x(fs))).sale, fina = (await enJs(MODULO, x(8 * fs))).sale;
        const aparta = (y) => dB(y.subarray(0, fs * 0.9 | 0).reduce((m, v, i) => (i < fs / 4 ? m : Math.max(m, Math.abs(v - fina[8 * i]))), 0) / 2.5);
        t.diagnostic(`${hz} Hz, contra la web a ${8 * fs}: el motor, ${aparta(motor).toFixed(1)} dB; la web de hoy, ${aparta(hoy).toFixed(1)}`);
        assert.ok(aparta(motor) < aparta(hoy) - 6);
      }
      let suenan = 0;
      for (let n = 1; n <= SEMILLAS; n++) {
        const r = await comparar(programa, MODULO, alAzar(MODULO, n, fs, SEMILLAS > 9 ? 10 : 2));
        t.diagnostic(`semilla ${n}: ${r.dB} dB, ${r.distintas} muestras distintas`);
        assert.ok(!r.avisoMal, JSON.stringify(r)); suenan += r.pico > 0.1;
      }
      assert.ok(suenan > SEMILLAS / 2, `solo suenan ${suenan}: no se ha comparado nada`);
    });
  });
  it('no gasta más que el worklet', { skip: !GASTO }, async () => {
    const g = await gasto(programa, MODULO, { ...alAzar(MODULO, 1, 48000), señales: [[seno(48000, 1000, 0.25)]], opciones: conMando(10), gestos: [{ b: 0, enchufa: [0, 0] }, ...Array.from({ length: 375 }, (_, b) => poner(10 * b, b % 11))] });
    console.log(JSON.stringify(g));
    assert.ok(g.motor.mediana <= g.worklet.mediana);
  });
});
