// El conversor de altura en tensión en el motor en C++ (motor/pitchToVoltageConverter.h): que haga lo que dicen los planos D100-25 C1 y W1, a 48.000
// y a 44.100. Las pasadas largas: SEMILLAS=50 ASAN=1 GASTO=1 node --test tests/motor/pitchToVoltageConverter.test.js
// Con WEB=1 pasa por la misma vara el worklet de hoy, para saber qué da él.
import { before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { pitchToVoltageConverterConfig } from '../../src/assets/js/configs/index.js';
import { alAzar, azar, comparar, compilar, enC, enJs, exigirFicha, FRECUENCIAS, gasto, llena, ruido, salta } from './modulo.comparar.mjs';

const { SEMILLAS = 3, ASAN, GASTO, WEB } = process.env;
const opciones = { circuito: pitchToVoltageConverterConfig.circuito };
const dormir = (b, dormant) => ({ b, mensaje: { type: 'setDormant', dormant } });
const MODULO = {
  nombre: 'pitch-to-voltage-converter', fichero: 'src/assets/js/worklets/pitchToVoltageConverter.worklet.js', entradas: 1, salidas: [1],
  variantes: [opciones], inicio: { spread: 1 }, gira: { spread: [0, 1] }, admite: { 0: [-0.5, 0.5] }
};
const DUERME = { ...MODULO, mensajes: [() => dormir(0, true).mensaje, () => dormir(0, false).mensaje, () => dormir(0, false).mensaje] };

// Las cifras, escritas aquí y no leídas del código. De dónde sale cada una: module_research/pitch_to_voltage_converter/comprobacion_2026-12.md
const V = 4;                                          // V por unidad
const REFERENCIA = 320, CENT = 1 / 1200;              // C: «ADJUST FOR 0V… 320 HZ», y 1 V por octava
const OCTAVAS = (hz) => Math.log2(hz / REFERENCIA);
// Lo que va detrás de la rampa: A10 (27K, 150 n y 220 n, ganancia 2), C16 (270 Ω, 10 µ) y dos veces 18K con 0,22 µ
const W10 = 204, Q10 = 0.626, TAU16 = 2.7e-3, TAU22 = 3.96e-3;
const PASA = (hz) => { const s = 2 * Math.PI * hz; return 1 / Math.hypot(1 - (s / W10) ** 2, s / W10 / Q10) / Math.hypot(1, s * TAU16) / (1 + (s * TAU22) ** 2); };
/** Lo más deprisa que pueden mover la salida esos cinco polos, por cada voltio de escalón en la rampa: V/s */
const PENDIENTE = (() => {
  const dt = 1e-6; let y = 0, v = 0, a = 0, b = 0, c = 0, m = 0;
  for (let t = 0; t < 0.1; t += dt) { v += (W10 * W10 * (1 - y) - W10 / Q10 * v) * dt; y += v * dt; a += (y - a) * dt / TAU16; b += (a - b) * dt / TAU22; const d = (b - c) / TAU22; c += d * dt; m = Math.max(m, d); }
  return m;
})();
// La rampa va de −4 V (sin disparos: 50 ms desde los 320 Hz) a un disparo por muestra
const ABAJO = -4, ARRIBA = (fs) => Math.log2(fs / REFERENCIA), SALTO = (fs) => 1.02 * PENDIENTE * (ARRIBA(fs) - ABAJO) / fs;
const cerca = (x, y, margen, que) => assert.ok(Math.abs(x - y) <= margen, `${que}: ${x}, y no ${y} ± ${margen}`);

const mcd = (a, b) => (b ? mcd(b, a % b) : a), TAU = 2 * Math.PI;
/** Una onda sin aliasing, en voltios de pico, que se repite justa: `hz`, entero */
const onda = (fs, hz, suma) => llena(fs / mcd(fs, hz), fs, (i) => suma(TAU * (i * hz % fs) / fs, Math.floor(20000 / hz)));
const ONDAS = {
  seno: (fs, hz, v = 2) => onda(fs, hz, (w) => v * Math.sin(w)),
  sierra: (fs, hz, v = 2) => onda(fs, hz, (w, N) => { let s = 0; for (let n = 1; n <= N; n++) s += Math.sin(n * w) / n; return v * s * 2 / Math.PI; }),
  cuadrada: (fs, hz, v = 2) => onda(fs, hz, (w, N) => { let s = 0; for (let n = 1; n <= N; n += 2) s += Math.sin(n * w) / n; return v * s * 4 / Math.PI; }),
  /** La fundamental con el 40 % de la energía, y lo demás en la octava */
  floja: (fs, hz, v = 2) => onda(fs, hz, (w) => v * (Math.sqrt(0.4) * Math.sin(w) + Math.sqrt(0.6) * Math.sin(2 * w + 1)))
};

describe('el conversor de altura en tensión en C++', { skip: salta }, () => {
  let programa;
  before(() => { programa = compilar({ asan: !!ASAN }); });
  const pasar = async (caso) => (WEB ? (await enJs(MODULO, caso)).sale : enC(programa, MODULO, caso).sale);
  it('los mismos parámetros que en la web', () => exigirFicha(programa, MODULO));

  for (const fs of FRECUENCIAS) describe(`a ${fs}`, () => {
    const B = (segundos) => Math.round(segundos * fs / 128);
    const mando = (b, x) => ({ b, valor: ['spread', x] });
    /** Lo que sale, en voltios, con `x` (también en voltios) enchufada desde el principio */
    const suena = async ({ x, spread = 1, segundos = 0.9, señales = [], gestos = [] }) => (await pasar({
      fs, bloques: B(segundos), opciones, señales: [x ?? new Float32Array(1), ...señales].map(y => [y.map(v => v / V)]),
      gestos: [mando(0, spread), ...(x ? [{ b: 0, enchufa: [0, 0] }] : []), ...gestos]
    })).map(v => v * V);
    const final = (x, segundos = 0.4) => x.subarray(x.length - Math.round(segundos * fs)), media = (x) => x.reduce((m, v) => m + v, 0) / x.length;
    const pico = (x) => x.reduce((m, v) => Math.max(m, Math.abs(v)), 0), salto = (x) => x.reduce((m, v, i) => (i ? Math.max(m, Math.abs(v - x[i - 1])) : 0), 0);
    const tiembla = (x) => { const y = final(x); return (y.reduce((m, v) => Math.max(m, v), -99) - y.reduce((m, v) => Math.min(m, v), 99)) / 2 / CENT; };
    const centavos = (x, hz) => (media(final(x)) - OCTAVAS(hz)) / CENT;

    it('0 V en 320 Hz y 1 V por octava, de 150 a 8.000 Hz, con seno, sierra y cuadrada: a menos de un cent', async (t) => {
      const mal = [];
      for (const que of ['seno', 'sierra', 'cuadrada']) {
        const peor = { cents: 0 };
        for (const hz of [150, 200, 250, 320, 441, 640, 1000, 1280, 2000, 2560, 3001, 4000, 5120, 6007, 7351, 8000]) {
          const c = centavos(await suena({ x: ONDAS[que](fs, hz) }), hz);
          if (Math.abs(c) > Math.abs(peor.cents)) Object.assign(peor, { cents: +c.toFixed(3), hz });
          if (!(Math.abs(c) < 1)) mal.push(`${que} ${hz} Hz: ${c.toFixed(2)}`);
        }
        t.diagnostic(`${que}: lo que más se aparta, ${JSON.stringify(peor)}`);
      }
      assert.deepEqual(mal, []);
    });
    it('a cualquier nivel, y sobre una tensión fija, la misma nota', async () => {
      // 50 mV es más del doble de lo más flojo que oye; 20 V, cinco pines a tope sumados. El logaritmo de A2 está para esto
      for (const v of [0.05, 0.3, 1, 4, 20]) for (const hz of [200, 640, 3001]) cerca(centavos(await suena({ x: ONDAS.sierra(fs, hz, v) }), hz), 0, 1, `${hz} Hz a ${v} V (cents)`);
      cerca(centavos(await suena({ x: ONDAS.sierra(fs, 640).map(v => v + 3), segundos: 3 }), 640), 0, 1, 'sobre 3 V fijos (cents)');
    });
    it('por abajo tiembla: a 100 Hz, ±11 cents, y a 150, ±2', async (t) => {
      for (const [hz, debe, margen] of [[100, 11, 2], [150, 2, 1]]) for (const que of ['seno', 'sierra', 'cuadrada']) {
        const x = await suena({ x: ONDAS[que](fs, hz) }), es = tiembla(x);
        t.diagnostic(`${que} de ${hz} Hz: ±${es.toFixed(2)} cents, y de media ${centavos(x, hz).toFixed(2)}`);
        cerca(es, debe, margen, `${que} de ${hz} Hz (cents)`);
        cerca(centavos(x, hz), 0, 1, `${que} de ${hz} Hz, de media (cents)`);
      }
      for (const hz of [320, 1280, 7351]) { const es = tiembla(await suena({ x: ONDAS.sierra(fs, hz) })); assert.ok(es < 1, `a ${hz} Hz tiembla ±${es} cents`); }   // en el plano, nada: 0,1 a 320
    });
    it('con la fundamental al 40 % de la energía, sigue la fundamental', async (t) => {
      const peor = { cents: 0 }, mal = [];
      for (const hz of [100, 150, 200, 320, 440, 640, 1000, 2000, 3001, 4000, 6007, 8000]) {
        const c = centavos(await suena({ x: ONDAS.floja(fs, hz), segundos: 1.4 }), hz);
        if (Math.abs(c) > Math.abs(peor.cents)) Object.assign(peor, { cents: +c.toFixed(3), hz });
        if (!(Math.abs(c) < 5)) mal.push(`${hz} Hz: ${c.toFixed(1)}`);   // 5 cents, decisión nuestra: el plano solo dice que no se va a la octava
      }
      t.diagnostic(`lo que más se aparta: ${JSON.stringify(peor)}`);
      assert.deepEqual(mal, []);
    });

    it('un salto de octava: la mitad en 38 ms y casi todo en 54', async (t) => {
      // Según en qué punto del ciclo pille el salto, hasta 10 ms menos. Las dos cifras son las de la nota: de 320 a 640 Hz, con una sierra que
      // salta a los 0,3 s, o sea con el ciclo al 43 %, que es donde más tarda
      const mide = {};
      for (const [de, a] of [[320, 640], [640, 1280], [1280, 640]]) for (const parte of [0.43, 0, 0.25, 0.75]) {
        const n = Math.round((0.5 + parte / de) * fs), antes = ONDAS.sierra(fs, de), luego = ONDAS.sierra(fs, a);
        const y = await suena({ x: llena(fs, fs, i => (i < n ? antes[i % antes.length] : luego[i % luego.length])), segundos: 0.9 });
        const llega = (p) => { let i = n; while (i < y.length && !((y[i] - OCTAVAS(de)) / (OCTAVAS(a) - OCTAVAS(de)) >= p)) i++; return +((i - n) / fs * 1e3).toFixed(1); };
        (mide[`${de} → ${a}`] ??= []).push([llega(0.5), llega(0.99)]);
      }
      t.diagnostic(`ms hasta la mitad y hasta el 99 %, con el ciclo al 43, 0, 25 y 75 %: ${JSON.stringify(mide)}`);
      const [[m, c]] = mide['320 → 640']; cerca(m, 38, 3, 'la mitad (ms)'); cerca(c, 54, 3, 'casi todo (ms)');
      // De lo demás no hay cifra: ni antes de lo que dejan los cinco polos solos (17,7 ms, y el ciclo que falte), ni más de la mitad más
      for (const [que, l] of Object.entries(mide)) for (const [m, c] of l) assert.ok(m > 15 && m < 57 && c < 81, `${que}: ${m} y ${c} ms`);
    });
    it('un vibrato de ±60 cents a 6 Hz sale entero', async (t) => {
      // Frecuencia modulada en octavas; entran seis vueltas justas por segundo
      let fase = 0; const x = llena(3 * fs, fs, (_, s) => { fase += TAU * 440 * 2 ** (0.05 * Math.sin(TAU * 6 * s)) / fs; return 2 * Math.sin(fase) + Math.sin(2 * fase); });
      const y = final(await suena({ x, segundos: 2.5 }), 1); let re = 0, im = 0;
      for (let i = 0; i < y.length; i++) { re += y[i] * Math.cos(TAU * 6 * i / fs); im += y[i] * Math.sin(TAU * 6 * i / fs); }
      const es = 2 * Math.hypot(re, im) / y.length / CENT;
      t.diagnostic(`±${es.toFixed(1)} cents; los cinco polos dejan pasar ±${(60 * PASA(6)).toFixed(1)}`);
      cerca(es, 60 * PASA(6), 1.5, 'el vibrato (cents)'); cerca(media(y), OCTAVAS(440), 2 * CENT, 'su centro');
    });

    it('la nota que se apaga se guarda exacta; cortada en seco, baja unas décimas', async (t) => {
      const nota = ONDAS.sierra(fs, 640), largo = 2.4 * fs | 0, a = 0.4 * fs | 0;
      const dura = (caida) => llena(largo, fs, (i, s) => (i < a ? 1 : Math.exp(-(s - 0.4) / caida)) * nota[i % nota.length]);
      for (const caida of [0.1, 0.3]) {
        const y = await suena({ x: dura(caida), segundos: 5, gestos: [{ b: B(2.3), suelta: [0, 0] }] });
        t.diagnostic(`se apaga en ${caida} s: guarda ${y.at(-1).toFixed(4)} V`);
        cerca(y.at(-1), 1, 2.4 * CENT, `se apaga en ${caida} s`);
        assert.ok(Math.abs(y.at(-1) - y[B(2.5) * 128]) < 1e-6, 'y ahí se queda');
      }
      // «Unas décimas (0,3 V desde una nota de 1 V)»: los 0,3, con 2 V y cortando al acabar un ciclo; en otro punto, otras décimas
      const baja = [];
      for (const k of [0, 1, 2, 3, 4, 5, 6, 7]) { const corte = Math.round((0.4 + k / 8 / 640) * fs); baja.push(1 - (await suena({ x: llena(largo, fs, i => (i < corte ? nota[i % nota.length] : 0)), segundos: 2.3 })).at(-1)); }
      t.diagnostic(`en seco, desde 1 V, baja ${baja.map(v => v.toFixed(2)).join(' · ')} V, según en qué octavo del ciclo`);
      cerca(baja[0], 0.3, 0.05, 'cortada en seco, baja'); for (const v of baja) assert.ok(v > 0.05 && v < 0.5, `cortada en seco, baja ${v} V`);
    });
    it('lo más flojo que oye, unos 20 mV; y sin nada, 0 V', async () => {
      for (const [v, oye] of [[0.012, false], [0.017, false], [0.024, true], [0.05, true]]) {
        const y = await suena({ x: ONDAS.seno(fs, 640, v) });
        if (oye) cerca(centavos(y, 640), 0, 5, `${v * 1e3} mV (cents)`); else assert.ok(pico(y) < 1e-9, `con ${v * 1e3} mV: ${pico(y)}`);
      }
      assert.ok(pico(await suena({})) < 1e-9, 'sin nada');
    });
    it('Pitch Spread: nada a 0, una octava por octava a 10, sin invertir ni pasarse', async () => {
      for (const hz of [160, 1280]) for (const d of [0, 1, 2.5, 5, 7.5, 9, 10]) cerca(media(final(await suena({ x: ONDAS.sierra(fs, hz), spread: d / 10 }))), OCTAVAS(hz) * d / 10, CENT, `${hz} Hz, a ${d}`);
      assert.equal(pico(await suena({ x: ONDAS.sierra(fs, 1280), spread: 0 })), 0);
      for (const [pide, da] of [[-2, 0], [3, 2]]) cerca(media(final(await suena({ x: ONDAS.sierra(fs, 1280), spread: pide }))), da, CENT, `si le piden ${pide}`);
    });

    it('mover el mando no chasquea', async () => {
      // Como lo mueve la aplicación, con 15 ms de suavizado: de 10 a 0, a 10, a 5 y a 10, y otra vez
      const va = [0, 1, 0.5, 1], giro = new Float32Array(B(3) * 128); let g = 1;
      for (let i = 0; i < giro.length; i++) { if (i >= fs) g += (va[Math.floor(i / fs * 8) % 4] - g) / (0.015 * fs); giro[i] = g * V; }
      const x = await suena({ x: ONDAS.sierra(fs, 2560), spread: 0, segundos: 3, señales: [giro], gestos: [{ b: 0, enchufa: [1, 'spread'] }] });
      const movida = salto(x.subarray(fs - 128)), tope = 3 / (0.015 * fs) + 1e-5;
      assert.ok(movida > tope / 2 && movida <= tope, `salta ${movida}, y puede ${tope}`);
      cerca(media(x.subarray(0.9 * fs, fs)), 3, CENT, 'antes'); cerca(x[Math.round(2.49 * fs)], 3, 2 * CENT, 'y vuelve');
    });
    it('cambiar lo que entra no chasquea, y lo nuevo sale entero', async () => {
      const y = await suena({ x: ONDAS.sierra(fs, 1280, 4), segundos: 4.5, señales: [ONDAS.seno(fs, 200, 0.1), ONDAS.cuadrada(fs, 5120, 8)], gestos: [
        { b: B(0.5), suelta: [0, 0] }, { b: B(1), enchufa: [1, 0] }, { b: B(2), suelta: [1, 0] }, { b: B(2), enchufa: [0, 0] }, { b: B(3), suelta: [0, 0] }, { b: B(3), enchufa: [2, 0] }, { b: B(4), suelta: [2, 0] }] });
      assert.ok(salto(y) <= SALTO(fs), `salta ${salto(y)}, y puede ${SALTO(fs)}`);
      for (const [s, hz] of [[0.5, 1280], [2, 200], [3, 1280], [4, 5120]]) cerca(media(y.subarray((s - 0.1) * fs, s * fs)), OCTAVAS(hz), 2 * CENT, `${hz} Hz, a los ${s} s`);
    });
    it('dormido retiene la tensión, sin un corte, y al despertar está donde lo que entra', async () => {
      for (const centro of [0, 3]) {   // dormido, lo que entra pasa a ir sobre 3 V fijos: al despertar no han de contar como señal
        const otra = ONDAS.sierra(fs, 2560).map(v => v + centro);
        const y = await suena({ x: ONDAS.sierra(fs, 1280), segundos: 3.5, señales: [otra], gestos: [dormir(B(1), true), { b: B(1.1), suelta: [0, 0] }, { b: B(1.1), enchufa: [1, 0] }, dormir(B(2.6), false)] });
        const trozo = (a, b) => y.subarray(B(a) * 128, B(b) * 128);
        assert.ok(salto(trozo(0.9, 3.5)) <= SALTO(fs), `salta ${salto(trozo(0.9, 3.5))}, y puede ${SALTO(fs)}`);
        for (const s of trozo(1, 2.6)) cerca(s, 2, 3 * CENT, 'dormido');
        for (const [a, b] of [[2.75, 2.85], [3.3, 3.5]]) cerca(media(trozo(a, b)), 3, 2 * CENT, `despierto, sobre ${centro} V, a los ${Math.round((a - 2.6) * 1e3)} ms`);
      }
      // Y si al despertar ya no hay nada, se queda en su nota: no es una nota cortada en seco
      const y = await suena({ x: ONDAS.sierra(fs, 1280), segundos: 2, gestos: [dormir(B(1), true), { b: B(1.1), suelta: [0, 0] }, dormir(B(1.5), false)] });
      for (const s of y.subarray(B(1) * 128)) cerca(s, 2, 3 * CENT, 'dormido, suelto y despierto');
    });

    /** Después de lo que sea, una nota limpia: ha de dar la suya */
    const sigueVivo = async (caso, que) => {
      const fin = caso.bloques, puestas = new Map(), gestos = caso.gestos.filter(g => g.b < fin);
      for (const g of [...gestos].sort((x, y) => x.b - y.b)) { if (g.enchufa) puestas.set(String(g.enchufa), g.enchufa); if (g.suelta) puestas.delete(String(g.suelta)); }
      gestos.push(...[...puestas.values()].map(suelta => ({ b: fin, suelta })), dormir(fin, false), mando(fin, 1), { b: fin, enchufa: [caso.señales.length, 0] });
      const x = (await pasar({ ...caso, bloques: fin + B(3), señales: [...caso.señales, [ONDAS.sierra(fs, 1280).map(v => v / V)]], gestos })).map(v => v * V);
      for (let i = 0; i < x.length; i++) assert.ok(x[i] >= ABAJO * 1.01 && x[i] <= ARRIBA(fs) * 1.01, `${que}: ${x[i]} V en la muestra ${i}`);   // un NaN tampoco pasa
      cerca(media(final(x, 0.1)), 2, 2 * CENT, `${que}: después`);
    };
    it('a tope, a cero, con la entrada rota y con todo al azar: ni NaN ni infinitos, no se pasa ni se queda sordo', async () => {
      const dado = azar(3), roto = [NaN, Infinity, -Infinity, 3e38, -3e38, 1e-40];
      const caso = (x, gestos = [], spread = 1) => ({ fs, bloques: B(0.6), opciones, señales: [[x]], gestos: [mando(0, spread), { b: 0, enchufa: [0, 0] }, ...gestos] });
      await sigueVivo(caso(llena(fs, fs, (_, t) => (t * 1000 % 1 < 0.5 ? 1e6 : -1e6))), 'a tope');
      await sigueVivo(caso(llena(4, fs, i => (i < 2 ? 1e6 : -1e6))), 'lo más agudo, a tope');
      await sigueVivo(caso(ruido(fs, 100)), 'ruido muy pasado');
      await sigueVivo(caso(new Float32Array(1), [], 0), 'a cero');
      await sigueVivo(caso(Float32Array.of(5)), '20 V fijos');
      for (const malo of roto) {
        await sigueVivo(caso(llena(1000, fs, i => (i === 500 ? malo : Math.sin(i / 9)))), `una muestra de ${malo}`);
        await sigueVivo(caso(Float32Array.of(malo)), `siempre ${malo}`);
      }
      await sigueVivo(caso(llena(5000, fs, () => (dado() < 0.1 ? roto[dado() * 6 | 0] : 2 * dado() - 1))), 'rota');
      const giro = { ...caso(ONDAS.seno(fs, 1000, 0.3), [{ b: 9, enchufa: [1, 'spread'] }]) }; giro.señales.push([Float32Array.from({ length: 999 }, (_, i) => roto[i % 6])]);
      await sigueVivo(giro, 'el mando, roto');
      for (let n = 1; n <= SEMILLAS; n++) await sigueVivo(alAzar(DUERME, n, fs, SEMILLAS > 9 ? 10 : 2), `al azar ${n}`);
    });
    it('contra la web, de aviso', { skip: !!WEB }, async (t) => {
      // Con notas, de −40 a −47 dB hasta 1.280 Hz y de −20 a −27 a 5.120: la media entre pasos y la curva entre muestras; sin eso, menos de −100.
      // Aquí hay también ruido, y con ruido un disparo de más o de menos cambia la nota: la web se aparta de sí misma de −8 a −47 dB si a la
      // entrada se le suma una pizca a −120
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
    const caso = { fs: 48000, bloques: 1500, opciones, señales: [[ONDAS.sierra(48000, 640).map(v => v / V)]] };
    for (const [que, gestos] of Object.entries({ 'con señal': [{ b: 0, enchufa: [0, 0] }], 'sin nada': [], dormido: [{ b: 0, enchufa: [0, 0] }, dormir(0, true)] })) {
      const g = await gasto(programa, MODULO, { ...caso, gestos });
      console.log(que, JSON.stringify(g));
      if (que === 'con señal') assert.ok(g.motor.mediana <= g.worklet.mediana);
    }
  });
});
