// El banco de filtros de octava en el motor en C++: que cada octava haga lo que dice el plano D100-22 C1, a 48.000 y a 44.100.
// Las órdenes las da la clase de la web sobre el contexto de mentira; lo que suena lo calcula el lector (motor/lector.h).
import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { CONTEXTO } from '../../motor/contexto.js';
import { OctaveFilterBankModule } from '../../src/assets/js/modules/octaveFilterBank.js';

const salta = spawnSync('g++', ['--version']).status !== 0 ? 'no hay g++ en este ordenador' : false;
// Las cifras del plano, escritas aquí y no leídas del código (module_research/octave_filter_bank/comprobacion_2026-12.md)
const CENTROS = [59, 116, 241, 433, 955, 1969, 4332, 7924], Q = 2.04, GANANCIA = 4.17, FUENTES = 16;
const TOPE = CENTROS.map(() => 10);
const dB = (x) => 20 * Math.log10(x);

describe('el banco de octavas en C++', { skip: salta }, () => {
  let carpeta;
  before(() => {
    carpeta = mkdtempSync(join(tmpdir(), 'synthi-octavas-'));
    const { status, stderr } = spawnSync('bash', [new URL('../../motor/compilar.sh', import.meta.url).pathname, 'lector', carpeta], { encoding: 'utf8' });
    assert.equal(status, 0, stderr);
  });
  after(() => rmSync(carpeta, { recursive: true, force: true }));

  /** Monta el banco, le da `entra(muestra)` (en digital: 1 son 4 V; la reparten FUENTES, que un parámetro no guarda 128 citas), hace cada acto [segundo, función] a su hora y devuelve lo que suena */
  const sonar = async ({ tasa = 48000, segundos = 1.5, mandos = [], entra, actos = [] }) => {
    const lineas = []; let b = 0;
    const c = CONTEXTO({ hora: () => b * 128 / tasa, frecuencia: tasa, mandar: (l) => lineas.push(...l) });
    const ctx = new c.clases.AudioContext(); await ctx.resume();
    const banco = new OctaveFilterBankModule({ audioCtx: ctx }, 'octavas'); banco.start();
    const sale = ctx.createGain(), pin = ctx.createGain(); banco.getOutputNode().connect(sale); sale.connect(ctx.destination);
    const van = Array.from({ length: FUENTES }, () => { const k = ctx.createConstantSource(); k.offset.value = 0; k.connect(pin); k.start(); return { k, v: 0 }; });
    pin.connect(banco.getInputNode());
    for (const [i, d] of mandos.entries()) banco.setBandLevel(i, d);
    const bloques = Math.ceil(segundos * tasa / 128), quedan = [...actos]; let antes = 0;
    for (; b < bloques; b++) {
      while (quedan.length && quedan[0][0] * tasa <= b * 128) quedan.shift()[1]({ banco, pin });
      // Un bloque por delante: una cita que llega con su hora pasada puede empezar una muestra tarde, y eso chasca en la entrada
      for (let n = b && b * 128 + 128; n < b * 128 + 256; n++) {
        const v = entra(n), f = van[n % FUENTES]; if (v === antes) continue;
        antes = v; f.v = v - van.reduce((a, o) => (o === f ? a : a + o.v), 0); f.k.offset.setValueAtTime(f.v, Math.max(0, n - 0.5) / tasa);
      }
      c.vaciar();
    }
    const f = join(carpeta, 'ordenes.txt'), s = join(carpeta, 'sale.f32');
    writeFileSync(f, [`motor 1 ${tasa} ${bloques}`, ...lineas].join('\n'));
    const r = spawnSync(join(carpeta, 'lector'), [f, s], { encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr); assert.equal(r.stderr, ''); assert.equal(JSON.parse(r.stdout).citasPerdidas, 0);
    const b8 = readFileSync(s), todo = new Float32Array(b8.buffer.slice(b8.byteOffset, b8.byteOffset + b8.length));
    assert.equal(todo.length, 2 * 128 * bloques);
    return todo.subarray(0, 128 * bloques);
  };
  const ESCALON = 0.05;
  /** La respuesta a un impulso: un escalón bajo (lejos del tope y con los mandos ya quietos) y la diferencia entre muestras. La cola de `grave` cabe en 20 periodos */
  const impulso = async ({ grave = 59, ...o }) => {
    const desde = Math.ceil(0.3 * (o.tasa ?? 48000)), x = await sonar({ segundos: 0.3 + 20 / grave, ...o, entra: (n) => (n >= desde ? ESCALON : 0) });
    return Float64Array.from({ length: x.length - desde }, (_, i) => (x[desde + i] - x[desde + i - 1]) / ESCALON);
  };
  /** La parte de `x` que va a la frecuencia f: [en fase, en cuadratura] */
  const parte = (x, f, tasa) => {
    let re = 0, im = 0; const w = 2 * Math.PI * f / tasa;
    for (let n = 0; n < x.length; n++) { re += x[n] * Math.cos(w * n); im -= x[n] * Math.sin(w * n); }
    return [re, im];
  };
  const pasa = (h, f, tasa = 48000) => Math.hypot(...parte(h, f, tasa));
  /** Dónde está lo más alto, cuánto es y qué ancho tiene a −3 dB */
  const medir = (h, f0, tasa) => {
    const p = (f) => pasa(h, f, tasa), oct = (a, b, mejor) => { for (let i = 0; i < 30; i++) { const c = a + (b - a) * 0.382, d = a + (b - a) * 0.618; if (mejor(c, d)) b = d; else a = c; } return (a + b) / 2; };
    const centro = oct(f0 / 1.4, f0 * 1.4, (c, d) => p(c) > p(d)), alto = p(centro);
    const corte = (lejos) => { let a = centro, b = lejos; for (let i = 0; i < 24; i++) { const m = (a + b) / 2; if (p(m) > alto * Math.SQRT1_2) a = m; else b = m; } return (a + b) / 2; };
    return { centro, alto, q: centro / (corte(centro * 2) - corte(centro / 2)) };
  };
  const solo = (i, d = 10) => CENTROS.map((_, j) => (j === i ? d : 0));

  const cerca = (x, y, margen, que) => assert.ok(Math.abs(x - y) <= margen, `${que}: ${x}, y no ${y} ± ${margen}`);

  for (const tasa of [48000, 44100]) describe(`a ${tasa}`, () => {
    it('cada octava: su centro, su ganancia, su ancho, invertida y con 6 dB por octava a cada lado', async () => {
      for (const [i, c] of CENTROS.entries()) {
        const h = await impulso({ tasa, grave: c, mandos: solo(i) }), { centro, alto, q } = medir(h, c, tasa);
        cerca(centro / c, 1, 0.005, `centro de ${c}`); cerca(dB(alto / GANANCIA), 0, 0.05, `ganancia de ${c} (dB)`);
        // La de 7924 sale un 2,2 % más estrecha a 48.000 y un 2,6 % a 44.100: la frecuencia se encoge al acercarse a la mitad de la tasa
        cerca(q / Q, 1, c > 7000 ? 0.03 : 0.01, `Q de ${c}`);
        const [re, im] = parte(h, c, tasa); assert.ok(re < 0 && Math.abs(im) < 0.05 * -re, `${c}, sin invertir: ${re}, ${im}`);
        cerca(dB(pasa(h, c / 8, tasa) / pasa(h, c / 16, tasa)), 6.02, 0.2, `pendiente de ${c} (dB)`);
      }
    });
    it('todo a tope no es plano: de 8,3 dB entre bandas a 14,5 a 240 Hz', async () => {
      const h = await impulso({ tasa, mandos: TOPE }), todo = [];
      for (let f = 59; f <= 7924; f *= 1.01) todo.push([dB(pasa(h, f, tasa)), f]);
      const [bajo] = todo.reduce((a, b) => (b[0] < a[0] ? b : a)), [alto, f] = todo.reduce((a, b) => (b[0] > a[0] ? b : a));
      cerca(bajo, 8.3, 0.1, 'lo más bajo'); cerca(alto, 14.5, 0.1, 'lo más alto'); cerca(f, 240, 5, 'dónde');
    });
    // En la aplicación el banco solo duerme sin ningún pin, y despierta de golpe (utils/deGolpe.js) al llegar el primero: aquí, igual
    it('cada octava se mueve, se queda sin pin, duerme y despierta al volver, sin un salto', async () => {
      for (const [i, c] of CENTROS.entries()) {
        const A = 0.2, w = 2 * Math.PI * c / tasa, mando = (d) => ({ banco }) => banco.setBandLevel(i, d);
        const quita = ({ banco, pin }) => pin.disconnect(banco.getInputNode()), pone = ({ banco, pin }) => pin.connect(banco.getInputNode());
        const x = await sonar({ tasa, segundos: 2.1, mandos: solo(i), entra: (n) => A * Math.sin(w * n), actos: [
          [0.4, mando(5)], [0.6, mando(0)], [0.8, mando(10)], [1, quita], [1.2, pone],
          [1.4, (o) => { quita(o); o.banco.setDormant(true); }], [1.5, mando(5)], [1.7, (o) => { pone(o); o.banco.setDormant(false); }], [1.9, mando(10)]] });
        const trozo = (a, b) => x.subarray(Math.round(a * tasa), Math.round(b * tasa)), salto = (y) => y.reduce((m, v, n) => (n ? Math.max(m, Math.abs(v - y[n - 1])) : 0), 0), pico = (y) => y.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
        const nivel = (a) => { const y = trozo(a, a + Math.floor(0.05 * c) / c); return dB(2 * pasa(y, c, tasa) / y.length / (A * GANANCIA)); }, A5 = 9 / 99;
        for (const [que, a, es] of [['quieta', 0.33, 1], ['el mando a 5', 0.54, A5], ['otra vez a 10', 0.94, 1], ['con el pin de vuelta', 1.34, 1], ['despierta, con el mando movido mientras dormía', 1.84, A5], ['y a 10', 2.04, 1]]) cerca(nivel(a), dB(es), 0.1, `${c}, ${que} (dB)`);
        for (const [que, a] of [['el mando a 0', 0.79], ['sin pin', 1.19], ['dormida', 1.69]]) assert.ok(pico(trozo(a, a + 0.01)) < 1e-5, `${c}, ${que}, no calla: ${pico(trozo(a, a + 0.01))}`);
        assert.ok(pico(trozo(1.7, 1.88)) < 1.1 * A5 * A * GANANCIA, `${c}, al despertar se oye el mando de antes: ${pico(trozo(1.7, 1.88))}`);
        // Además de lo suyo, una muestra puede saltar lo que avanza una rampa de τ s y lo que el filtro deja pasar de un corte en seco a su entrada
        const quieta = salto(trozo(0.3, 0.4)), sale = A * GANANCIA, corte = Math.sin(w) / (2 * Q);
        for (const [que, a, b, mas] of [['mover', 0.4, 0.99, 1 / (0.015 * tasa)], ['quitar y poner', 0.99, 1.39, corte], ['dormir y despertar', 1.39, 1.89, corte + 1 / (0.01 * tasa)], ['mover despierta', 1.89, 2.1, 1 / (0.015 * tasa)]])
          assert.ok(salto(trozo(a, b)) <= 1.001 * quieta + sale * mas, `${c}, al ${que}: salta ${salto(trozo(a, b))}, y quieta ${quieta}`);
      }
    });
    it('a tope y con los mandos al azar no se rompe: nunca más de 10 V, ni NaN, y al callar calla', async () => {
      let z = 7; const azar = () => (z = (z * 16807) % 2147483647) / 2147483647, T = Math.round(tasa / 240);
      for (const [que, entra] of [['cuadrada', (n) => (n % T < T / 2 ? 2.5 : -2.5)], ['ruido pasado de tope', () => 20 * azar() - 10]]) {
        const actos = Array.from({ length: 60 }, (_, k) => [0.5 + k / 120, ({ banco }) => banco.setBandLevel(Math.floor(8 * azar()), 10 * azar())]);
        const x = await sonar({ tasa, segundos: 1.5, mandos: TOPE, entra: (n) => (n < tasa ? entra(n) : 0), actos });
        let pico = 0; for (const v of x) { assert.ok(Number.isFinite(v), que); pico = Math.max(pico, Math.abs(v)); }
        assert.equal(pico, 2.5, `${que}: llega al tope y no lo pasa`); assert.ok(x.subarray(-128).every(v => Math.abs(v) < 1e-5), `${que}: al callar, calla`);
      }
    });
  });
  it('el mando: logarítmico de base 100, y a 0 callada', async () => {
    const r = async (d) => pasa(await impulso({ grave: 955, mandos: solo(4, d) }), 955), tope = await r(10);
    assert.equal(await r(0), 0);
    for (const d of [1, 2.5, 5, 7.5, 9]) cerca(dB(await r(d) / tope), dB((100 ** (d / 10) - 1) / 99), 0.05, `a ${d} (dB)`);
  });
});
