// El osciloscopio del motor en C++ (motor/scopeCapture.h): el Gould OS300 del panel 2, contra sus notas (module_research/oscilloscope/NOTAS.md; M, manual;
// C, calculado de su esquema; E, estimado). Lo que no dicen ellas, decisión nuestra, y aquí se dice. Los trazos, en centímetros de pantalla.
//   WEB=1 node --test tests/motor/scopeCapture.test.js                 la misma vara, para el worklet de hoy: las que no pasa están en motor/LEEME.md
//   SEMILLAS=50 [ASAN=1 | GASTO=1] node --test tests/motor/scopeCapture.test.js
import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { azar, compilar, enC, enJs, FRECUENCIAS, gasto, ruido, salta, seno } from './modulo.comparar.mjs';
import { initialControls, oscilloscopeControls, scopeSettings } from '../../src/assets/js/modules/oscilloscopeModel.js';
import { oscilloscopeConfig as CONFIG } from '../../src/assets/js/configs/index.js';

const { WEB, ASAN, GASTO } = process.env, SEMILLAS = +(process.env.SEMILLAS ?? 2);
const N = 128, V = 4, H = CONFIG.trigger.hysteresisCm / 2;   // el disparo salta medio paso por encima de LEVEL
const MODULO = { nombre: 'scope-capture', fichero: 'src/assets/js/worklets/scopeCapture.worklet.js', entradas: 2, salidas: [1] };
const { audio, timebase, trigger, secondsPerCm: TIEMPOS, voltsPerCm: VOLTIOS } = CONFIG;
/** Con lo que lo crea src/assets/js/modules/oscilloscope.js */
const opciones = (c) => ({ acCouplingHz: audio.acCouplingHz, framesPerSecond: audio.framesPerSecond, sweepCm: timebase.sweepCm, hysteresisCm: trigger.hysteresisCm, triggerAcHz: trigger.acCouplingHz,
  brightLineSeconds: trigger.brightLineSeconds, tvSliceCm: trigger.tvSliceCm, tvPeakSeconds: trigger.tvPeakSeconds, tvFieldSeconds: trigger.tvFieldSeconds, ...(c && { settings: scopeSettings(c) }) });
const MODO = Object.fromEntries(CONFIG.modes.map((m, i) => [m, i])), en = (lista, x) => { const i = lista.indexOf(x); assert.notEqual(i, -1); return i; }, volts = (x) => en(VOLTIOS, x), tiempo = (x) => en(TIEMPOS, x);
const ajustes = (c) => ({ type: 'settings', settings: scopeSettings(c) }), dormir = (dormant) => ({ type: 'setDormant', dormant });
/** Un canal solo, centrado, a 1 V/cm y 1 ms/cm, y sin línea brillante: sin disparo, nada */
const banco = (mas = {}) => ({ ...initialControls(), mode: MODO.ch1, voltsCh1: volts(1), voltsCh2: volts(1), positionCh1: 0, positionCh2: 0, triggerCh2: 0, timebase: tiempo(0.001), brightLine: 1, ...mas });

const onda = (hz, v = 1, fase = 0, centro = 0) => (t) => centro + v * Math.sin(2 * Math.PI * hz * t + fase), fija = (v) => () => v;
const mayor = (l) => l.reduce((a, b) => Math.max(a, b), -Infinity), menor = (l) => l.reduce((a, b) => Math.min(a, b), Infinity), abre = (l) => mayor(l) - menor(l);
const cerca = (a, b, t, que = '') => assert.ok(Math.abs(a - b) <= t, `${que}: ${a}, y no ${b} ± ${t}`);
/** Los trazos de unas imágenes: [{ b, canal, p: [[x, y, brillo]…] }] */
const trazos = (imagenes) => imagenes.flatMap(({ b, vertices: v, strokes: s }) => Array.from({ length: s.length / 3 }, (_, i) => ({ b, canal: s[3 * i],
  p: Array.from({ length: s[3 * i + 2] }, (_, k) => { const j = 3 * (s[3 * i + 1] + k); return [v[j], v[j + 1], v[j + 2]]; }) })));
/** Cada barrido, de una pieza: los trozos que le han tocado a cada imagen, juntos. Sin los que se ven a medias, a los lados de la pasada */
const barridos = (l) => {
  const todos = [], va = {};
  for (const t of l) { const a = va[t.canal]; if (a && Math.abs(a.p.at(-1)[0] - t.p[0][0]) < 1e-6) a.p.push(...t.p.slice(1)); else todos.push(va[t.canal] = { canal: t.canal, b: t.b, p: [...t.p] }); }
  return todos;
};
const xs = (l) => l.flatMap(t => t.p.map(p => p[0])), ys = (l, canal) => l.filter(t => !canal || t.canal === canal).flatMap(t => t.p.map(p => p[1]));
/** Lo más que se apartan los trazos de la curva y(x) */
const aparta = (l, curva) => mayor(l.flatMap(t => t.p.map(([x, y]) => Math.abs(y - curva(x)))));
/** La altura de un barrido en x, en línea recta entre sus puntos */
const altura = ({ p }, x) => { const i = p.findIndex(q => q[0] >= x); return i < 1 ? NaN : p[i - 1][1] + (p[i][1] - p[i - 1][1]) * (x - p[i - 1][0]) / (p[i][0] - p[i - 1][0]); };
/** Dónde empieza cada barrido: su altura en el borde izquierdo */
const empiezan = (l) => barridos(l).filter(t => Math.abs(t.p[0][0] + 5) < 0.02).map(t => t.p[0][1]);

describe('el osciloscopio en C++', { skip: salta }, () => {
  let programa;
  before(() => { programa = compilar({ asan: !!ASAN }); });
  /** Las imágenes que manda. `c1` y `c2`, de los segundos a voltios; `gestos`, [segundos, mensaje]… */
  const correr = async (fs, mandos, segundos, c1, c2, { gestos = [] } = {}) => {
    const bloques = Math.ceil(segundos * fs / N), entran = [c1, c2].map((f, k) => [f, k]).filter(([f]) => f);
    const caso = { fs, bloques, opciones: opciones(mandos), señales: entran.map(([f]) => [Float32Array.from({ length: bloques * N }, (_, i) => f(i / fs) / V)]),
      gestos: [...entran.map(([, k], i) => ({ b: 0, enchufa: [i, k] })), ...gestos.map(([s, mensaje]) => ({ b: Math.round(s * fs / N), mensaje }))] };
    return (WEB ? await enJs(MODULO, caso) : enC(programa, MODULO, caso)).avisos;
  };
  /** Los trazos desde el segundo `desde`, cuando lo del principio ya ha pasado */
  const mirar = async (fs, mandos, c1, c2, { desde = 0.1, dura = 0.2, ...mas } = {}) => trazos((await correr(fs, mandos, desde + dura, c1, c2, mas)).filter(a => a.b * N / fs >= desde));

  for (const fs of FRECUENCIAS) describe(`a ${fs}`, () => {
    // --- Vertical
    it('VOLTS/CM, las doce posiciones, y VAR SENS de 1 a 2,5 (M), en los dos canales', async () => {
      for (const canal of [1, 2]) for (const [i, v] of VOLTIOS.entries()) for (const [sens, entre] of [[10, 1], [5, 1.75], [0, 2.5]]) {
        const l = await mirar(fs, banco({ mode: canal === 1 ? MODO.ch1 : MODO.ch2, [`voltsCh${canal}`]: i, [`varSensCh${canal}`]: sens, brightLine: 0 }), ...(canal === 1 ? [fija(3 * v), null] : [null, fija(3 * v)]), { desde: 0.05, dura: 0.05 });
        assert.ok(l.length); for (const t of l) assert.equal(t.canal, canal);
        cerca(menor(ys(l)), 3 / entre, 1e-3, `${v} V/cm, VAR ${sens}`); cerca(mayor(ys(l)), 3 / entre, 1e-3, `${v} V/cm, VAR ${sens}`);
      }
    });
    it('la posición sube el trazo, ±10 cm, y no cambia el disparo (C)', async () => {
      for (const p of [-10, -4, 0, 2.5, 10]) for (const canal of [1, 2]) {
        const l = await mirar(fs, banco({ mode: canal === 1 ? MODO.ch1 : MODO.ch2, triggerCh2: canal - 1, [`positionCh${canal}`]: p, triggerLevel: 0.5 }), onda(300, 2), onda(300, 2));
        for (const y of empiezan(l)) cerca(y, Math.min(12, p + 0.5 + H), 0.01, `posición ${p}`);
        cerca(mayor(ys(l)), Math.min(12, p + 2), 0.02); cerca(menor(ys(l)), Math.max(-12, p - 2), 0.02);   // pasados 12 cm, el tope: decisión nuestra, fuera de la pantalla
      }
    });
    it('acoplo: DC, directo; AC quita la continua, con 1,6 Hz (C); GND, a cero (M)', async () => {
      const mandos = (couplingCh1, mas) => banco({ couplingCh1, brightLine: 0, ...mas });
      const dc = await mirar(fs, mandos(2), onda(500, 1, 0, 3)), ac = await mirar(fs, mandos(0), onda(500, 1, 0, 3), null, { desde: 1.5 }), gnd = await mirar(fs, mandos(1), onda(500, 1, 0, 3));
      cerca(mayor(ys(dc)), 4, 0.01); cerca(menor(ys(dc)), 2, 0.01); cerca(mayor(ys(ac)), 1, 0.01); cerca(menor(ys(ac)), -1, 0.01); assert.deepEqual([menor(ys(gnd)), mayor(ys(gnd))], [0, 0]);
      for (const [hz, queda] of [[1.6, Math.SQRT1_2], [0.8, 0.4472], [6.4, 0.9701]]) cerca(mayor(ys(await mirar(fs, mandos(0, { timebase: tiempo(0.05) }), onda(hz, 3), null, { desde: 1, dura: 2.5 }))) / 3, queda, 0.01, `${hz} Hz`);
    });
    it('INV vuelve del revés CH2, y no su disparo (M); ADD suma señales y posiciones, y con INV resta (C)', async () => {
      const dos = await mirar(fs, banco({ mode: MODO.dual, invert: 1, brightLine: 0 }), fija(1), fija(2)); cerca(mayor(ys(dos, 1)), 1, 1e-3); cerca(mayor(ys(dos, 2)), -2, 1e-3);
      for (const y of empiezan(await mirar(fs, banco({ mode: MODO.ch2, triggerCh2: 1, invert: 1, triggerLevel: 1 }), null, onda(300, 2)))) cerca(y, -1 - H, 0.01);
      for (const [invert, debe] of [[0, 3.25], [1, 1.75]]) { const l = await mirar(fs, banco({ mode: MODO.add, positionCh1: 1, positionCh2: 0.5, invert, brightLine: 0 }), fija(1), fija(0.75)); for (const t of l) assert.equal(t.canal, 1); cerca(menor(ys(l)), debe, 1e-3); cerca(mayor(ys(l)), debe, 1e-3); }
    });
    it('el nivel de un agudo, entero, también si cae en las mismas muestras de cada ciclo: a menos de un 5 %', async () => {
      for (const tb of [0.01, 0.002, 0.001]) for (const hz of [fs / 4, fs / 3, 7000, 10000, 15000]) {
        const l = (await mirar(fs, banco({ timebase: tiempo(tb), brightLine: 0 }), onda(hz, 2, Math.PI / 4))).filter(t => t.p.length > 50);
        cerca(mayor(ys(l)), 2, 0.1, `${hz} Hz a ${tb}, arriba`); cerca(menor(ys(l)), -2, 0.1, `${hz} Hz a ${tb}, abajo`);
      }
    });

    // --- Base de tiempos, y que la imagen esté quieta
    it('TIME/CM, las dieciocho posiciones, y VAR SWEEP hasta 3 veces más lento (M): cada barrido, sobre la misma curva', async () => {
      const mal = [];
      for (const [i, tb] of TIEMPOS.entries()) for (const [varSweep, por] of i % 4 === 1 ? [[10, 1], [5, 2], [0, 3]] : [[10, 1]]) {
        const s = tb * por, hz = Math.min(5000, 1 / (4 * s)), ms = 12 * s, l = barridos(await mirar(fs, banco({ timebase: i, varSweep }), onda(hz, 3), null, { desde: 0.1 + ms, dura: Math.max(0.1, 3.5 * ms) })), fase = Math.asin(H / 3);
        const buenos = l.filter(t => t.p[0][0] < -4.97 && t.p.length > 20 || tb < 1e-5); assert.ok(buenos.length >= 2, `${tb}: ${buenos.length} barridos`);
        const d = aparta(buenos, (x) => 3 * Math.sin(2 * Math.PI * hz * s * (x + 5) + fase)); if (!(d < 0.02)) mal.push(`${s} s/cm: ${d} cm`);
      }
      assert.deepEqual(mal, []);
    });
    it('el trazo nace en el borde izquierdo y cruza los 10 cm; ◄► lo corre; MAG ×10 amplía desde el centro (M)', async () => {
      const ancho = async (mas) => { const x = xs(barridos(await mirar(fs, banco(mas), onda(500, 2)))); return [menor(x), mayor(x)]; };
      for (const [mas, de, a] of [[{}, -5, 5.2], [{ positionX: 3 }, -2, 5.2], [{ positionX: -3 }, -5.2, 3.7], [{ positionX: -7 }, -5.2, -0.3]]) { const [x, y] = await ancho(mas); cerca(x, de, 0.03); cerca(y, a, 0.03); }
      for (const positionX of [-5, 0, 4.5]) assert.ok(aparta(await mirar(fs, banco({ magnifier: 1, positionX }), onda(500, 2)), (x) => 2 * Math.sin(Math.PI * (x / 10 - positionX + 5) + Math.asin(H / 2))) < 0.02, `×10 en ${positionX}`);
    });
    it('corriendo libre, un barrido cada 11,7 cm y su espera (C)', async () => {
      const l = barridos(await mirar(fs, banco({ brightLine: 0 }), null, null, { dura: 2 })), cada = timebase.sweepCm * 1e-3 + timebase.holdoffSlow;
      cerca(l.length, 2 / cada, 2.5);
    });
    it('a 0,2 s/cm el haz se ve cruzar, sin esperar al final', async () => {
      const l = await correr(fs, banco({ timebase: tiempo(0.2), brightLine: 0 }), 1); assert.ok(l.length > 50); cerca(mayor(xs(trazos(l))), 0, 0.1);
    });
    it('da menos luz donde corre más', async () => {
      const brillo = async (f) => menor((await mirar(fs, banco({ brightLine: 0 }), f)).flatMap(t => t.p.map(p => p[2])));
      cerca(await brillo(null), 1, 0.01); assert.ok(await brillo(onda(5000, 3)) < 0.3); assert.ok(await brillo(ruidoso()) >= 0.11);
    });
    it('dos canales: troceado de 0,5 ms/cm para abajo, los dos del mismo barrido; alternado, uno por barrido (M)', async () => {
      for (const [tb, juntos] of [[0.5e-3, true], [0.01, true], [0.2e-3, false], [2e-6, false]]) {
        const l = await mirar(fs, banco({ mode: MODO.dual, timebase: tiempo(tb), positionCh1: -2, positionCh2: 2 }), onda(1000, 1), onda(1000, 1)), [uno, dos] = [1, 2].map(k => barridos(l.filter(t => t.canal === k)));
        assert.ok(uno.length > 1 && Math.abs(uno.length - dos.length) <= 2, `${tb}: ${uno.length} y ${dos.length}`);
        if (juntos) for (const [i, t] of uno.slice(1, -1).entries()) assert.deepEqual(t.p.map(p => p[0]), dos[i + 1].p.map(p => p[0]));
        for (const [l2, y] of [[uno, -2], [dos, 2]]) assert.ok(aparta(l2.filter(t => t.p[0][0] < -4.97), (x) => y + Math.sin(2000 * Math.PI * tb * (x + 5) + Math.asin(H))) < 0.02, `${tb}`);
      }
    });

    // --- Disparo
    it('LEVEL elige la altura, hasta ±3,6 cm (C), y ± la pendiente', async () => {
      for (const triggerLevel of [-3.6, -2, -0.5, 0, 1, 2.7, 3.6]) for (const [slope, s] of [[0, 1], [1, -1]]) {
        const l = barridos(await mirar(fs, banco({ triggerLevel, slope }), onda(300, 5))).filter(t => t.p[0][0] < -4.97); assert.ok(l.length > 3);
        for (const t of l) { cerca(t.p[0][1], triggerLevel + s * H, 0.01, `LEVEL ${triggerLevel}`); assert.ok(s * (altura(t, -4.9) - t.p[0][1]) > 0, 'la pendiente'); }
      }
      assert.equal((await mirar(fs, banco({ triggerLevel: 3 }), onda(300, 2.9))).length, 0, 'por encima de la señal no engancha');
    });
    it('por debajo de 1,7 mm no engancha (C); VOLTS/CM sí cuenta', async () => {
      const cuantos = async (v, mas) => (await mirar(fs, banco(mas), onda(300, v))).length;
      assert.equal(await cuantos(0.083), 0); assert.ok(await cuantos(0.087)); assert.ok(await cuantos(0.05, { voltsCh1: volts(0.5) })); assert.equal(await cuantos(0.15, { voltsCh1: volts(2) }), 0);
    });
    it('la fuente: nada o CH1, el canal 1; CH2, el 2; los dos, EXT, donde no hay nada (M)', async () => {
      for (const [triggerCh1, triggerCh2, uno, dos] of [[0, 0, 1, 0], [1, 0, 1, 0], [0, 1, 0, 1], [1, 1, 0, 0]]) {
        const mandos = banco({ mode: MODO.dual, triggerCh1, triggerCh2 }); assert.equal(+!!(await mirar(fs, mandos, onda(300, 2), null)).length, uno); assert.equal(+!!(await mirar(fs, mandos, null, onda(300, 2))).length, dos);
      }
    });
    it('acoplo AC del disparo: sin la continua, con 7,2 Hz (C)', async () => {
      const hay = async (f, mas) => !!(await mirar(fs, banco(mas), f, null, { desde: 1, dura: 0.6 })).length;
      assert.equal(await hay(onda(300, 1, 0, 3)), false); assert.ok(await hay(onda(300, 1, 0, 3), { triggerAc: 1, triggerDc: 0 }));
      const roza = (1 + H) * Math.SQRT2;   // a 7,2 Hz queda un 71 %
      assert.equal(await hay(onda(7.2, roza * 0.97), { triggerAc: 1, triggerDc: 0, triggerLevel: 1 }), false); assert.ok(await hay(onda(7.2, roza * 1.03), { triggerAc: 1, triggerDc: 0, triggerLevel: 1 }));
    });
    it('BRIGHT LINE: sin flancos en 50 ms, corre libre (M); apagada, no', async () => {
      assert.equal((await mirar(fs, banco())).length, 0); assert.ok((await mirar(fs, banco({ brightLine: 0 }))).length);
      // Tras el último flanco la señal baja poco a poco: la altura a la que empieza el primer barrido libre dice cuándo
      const calla = 0.1, hz = 300, ultimo = (Math.floor(calla * hz) - 1 + Math.asin(H / 2) / (2 * Math.PI)) / hz, f = (t) => (t < calla - 1 / hz * 0.5 ? onda(hz, 2)(t) : -0.5 - 10 * (t - calla));
      const libre = empiezan(trazos(await correr(fs, banco({ brightLine: 0 }), 0.3, f))).find(y => y < -0.6);
      cerca(calla - (libre + 0.5) / 10 - ultimo, trigger.brightLineSeconds, 2e-3);
      for (const y of empiezan(await mirar(fs, banco({ brightLine: 0 }), onda(40, 2), null, { desde: 0.2, dura: 0.5 }))) cerca(y, H, 0.02, 'por encima de 20 Hz engancha');
    });
    it('TV: engancha las puntas, y la imagen no baila ni con impulsos que no caen en muestra justa (E)', async () => {
      // Impulsos redondeados de 3 cm sobre una señal menor: de línea, y de cuadro, más largos
      for (const [tb, cada, dura] of [[50e-6, 4.0037e-3, 0.25e-3], [20e-6, 4.0037e-3, 0.25e-3], [1e-4, 10.013e-3, 1e-3]]) {
        const f = (t) => { const x = (t % cada) / dura; return x < 1 ? 1.5 - 1.5 * Math.cos(2 * Math.PI * x) : 0.8 * Math.sin(2 * Math.PI * 1100 * t); };
        const l = barridos(await mirar(fs, banco({ triggerAc: 1, triggerDc: 1, timebase: tiempo(tb) }), f, null, { desde: 0.3, dura: 0.3 })).filter(t => t.p[0][0] < -4.97); assert.ok(l.length > 10);
        for (const t of l) assert.ok(t.p[0][1] > 1, `empieza en ${t.p[0][1]}`);
        for (const x of [-4.5, -4, -3]) assert.ok(abre(l.map(t => altura(t, x))) < 0.12, `a ${tb}, en ${x}, baila ${abre(l.map(t => altura(t, x)))} cm`);
      }
    });

    // --- X-Y
    it('X-Y: CH1 a lo ancho y CH2 a lo alto, siempre encendido; ◄► y la posición de CH2, sí; la de CH1 y ×10, no (M)', async () => {
      const l = await mirar(fs, banco({ mode: MODO.xy, positionX: 1, positionCh1: 5, positionCh2: -1, magnifier: 1 }), onda(400, 3), onda(400, 3, Math.PI / 2)); assert.ok(xs(l).length > 1000);
      for (const t of l) for (const [x, y] of t.p) cerca(Math.hypot(x - 1, y + 1), 3, 0.02);
      const punto = await correr(fs, banco({ mode: MODO.xy, positionX: 2, positionCh2: -1 }), 0.3); assert.ok(punto.length > 15);
      for (const t of trazos(punto)) for (const [x, y] of t.p) { cerca(x, 2, 1e-6); cerca(y, -1, 1e-6); }
      const fuera = trazos(await correr(fs, banco({ mode: MODO.xy, voltsCh1: volts(0.002) }), 0.05, fija(4), null)); assert.ok(mayor(xs(fuera).map(Math.abs)) <= 12, 'X también tiene tope');
    });

    // --- Vida
    it('unas 60 imágenes por segundo, y ninguna vacía', async () => {
      const l = await correr(fs, banco(), 1, onda(500, 2)); assert.ok(l.length >= 50 && l.length <= 61, `${l.length}`);
      for (const { type, vertices, strokes } of l) { assert.equal(type, 'traces'); assert.ok(vertices instanceof Float32Array && strokes instanceof Int32Array); assert.ok(strokes.length && strokes.length % 3 === 0);
        let va = 0; for (let i = 0; i < strokes.length; i += 3) { assert.ok([1, 2].includes(strokes[i])); assert.equal(strokes[i + 1], va); assert.ok(strokes[i + 2] >= 2); va += strokes[i + 2]; } assert.equal(vertices.length, 3 * va); }
    });
    it('apagado o dormido no dibuja; al volver, sin nada de la señal de antes, y sin haberse dejado la continua a medias', async () => {
      for (const [fuera, vuelve] of [[dormir(true), dormir(false)], [ajustes(banco({ intensity: 0, brightLine: 0 })), ajustes(banco({ brightLine: 0 }))]]) {
        const f = (t) => (t < 0.25 ? onda(500, 3)(t) : t < 0.5 ? 0 : 1), l = await correr(fs, banco({ brightLine: 0 }), 0.7, f, null, { gestos: [[0.2, fuera], [0.5 + 2 * N / fs, vuelve]] });
        assert.ok(l.some(a => a.b * N / fs < 0.2)); assert.equal(l.filter(a => a.b * N / fs > 0.2 && a.b * N / fs < 0.5).length, 0);
        const y = ys(trazos(l.filter(a => a.b * N / fs > 0.5))); assert.ok(y.length); cerca(menor(y), 1, 1e-3, 'lo de antes'); cerca(mayor(y), 1, 1e-3, 'lo de antes');
      }
      const ac = trazos((await correr(fs, banco({ brightLine: 0, couplingCh1: 0 }), 2.3, fija(5), null, { gestos: [[0.02, dormir(true)], [2, dormir(false)]] })).filter(a => a.b * N / fs > 1)); cerca(mayor(ys(ac)), 0, 0.01, 'el condensador de AC sigue cargándose');
    });
    it('sin ajustes todavía, nada; al llegar, empieza; y con «stop», se acaba', async () => {
      const l = await correr(fs, null, 0.3, onda(500, 2), null, { gestos: [[0.1, ajustes(banco())], [0.2, { type: 'stop' }]] });
      assert.ok(l.length); for (const a of l) assert.ok(a.b * N / fs > 0.09 && a.b * N / fs < 0.21);
    });
    it('cambiar un mando de tiempo corta el trazo; uno de tensión, no', async () => {
      const cambia = async (mas) => barridos(trazos(await correr(fs, banco({ timebase: tiempo(0.02), brightLine: 0 }), 0.4, null, null, { gestos: [[0.15, ajustes(banco({ timebase: tiempo(0.02), brightLine: 0, ...mas }))]] })));
      assert.equal((await cambia({ voltsCh1: volts(2), triggerLevel: 1, positionCh1: 1 })).filter(t => t.p[0][0] < -4.9).length, 2); const l = (await cambia({ varSweep: 5 })); assert.equal(l.filter(t => t.p[0][0] < -4.9).length, 2); assert.ok(mayor(l[0].p.map(p => p[0])) < 3);
    });
  });
});
/** Ruido blanco de ±3 V, siempre el mismo */
function ruidoso() { const a = azar(3); return () => 6 * a() - 3; }
