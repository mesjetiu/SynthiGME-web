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
const CENTROS = [59, 116, 241, 433, 955, 1969, 4332, 7924], Q = 2.04, GANANCIA = 4.17;
const dB = (x) => 20 * Math.log10(x);

describe('el banco de octavas en C++', { skip: salta }, () => {
  let carpeta;
  before(() => {
    carpeta = mkdtempSync(join(tmpdir(), 'synthi-octavas-'));
    const { status, stderr } = spawnSync('bash', [new URL('../../motor/compilar.sh', import.meta.url).pathname, 'lector', carpeta], { encoding: 'utf8' });
    assert.equal(status, 0, stderr);
  });
  after(() => rmSync(carpeta, { recursive: true, force: true }));

  /** Monta el banco, le pasa lo que haga `hacer` (que mueve el reloj con `en(segundos)`) y devuelve lo que suena */
  const sonar = async ({ tasa = 48000, segundos, mandos = [] }, hacer) => {
    const lineas = []; let b = 0;
    const c = CONTEXTO({ hora: () => b * 128 / tasa, frecuencia: tasa, mandar: (l) => lineas.push(...l) });
    const ctx = new c.clases.AudioContext(); await ctx.resume();
    const banco = new OctaveFilterBankModule({ audioCtx: ctx }, 'octavas'); banco.start();
    const sale = ctx.createGain(); banco.getOutputNode().connect(sale); sale.connect(ctx.destination);
    mandos.forEach((d, i) => banco.setBandLevel(i, d));
    const en = (s) => { c.vaciar(); b = Math.round(s * tasa / 128); };
    await hacer({ ctx, banco, sale, en }); c.vaciar();
    const f = join(carpeta, 'ordenes.txt'), s = join(carpeta, 'sale.f32'), bloques = Math.ceil(segundos * tasa / 128);
    writeFileSync(f, [`motor 1 ${tasa} ${bloques}`, ...lineas].join('\n'));
    const r = spawnSync(join(carpeta, 'lector'), [f, s], { encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr); assert.equal(r.stderr, '');
    const b8 = readFileSync(s), todo = new Float32Array(b8.buffer.slice(b8.byteOffset, b8.byteOffset + b8.length));
    assert.equal(todo.length, 2 * 128 * bloques);
    return todo.subarray(0, 128 * bloques);
  };
  const ESCALON = 0.05;
  /** La respuesta a un impulso: un escalón bajo (lejos del tope) y la diferencia entre muestras */
  const impulso = async (o) => {
    const x = await sonar({ segundos: 1.5, ...o }, ({ ctx, banco, en }) => { en(0.5); const k = ctx.createConstantSource(); k.offset.value = ESCALON; k.connect(banco.getInputNode()); k.start(); });
    const desde = Math.floor(0.4 * (o.tasa ?? 48000));
    return Float64Array.from({ length: x.length - desde }, (_, i) => (x[desde + i] - x[desde + i - 1]) / ESCALON);
  };
  /** Cuánto deja pasar a la frecuencia f: [parte real, parte imaginaria] no hace falta; el módulo */
  const pasa = (h, f, tasa = 48000) => {
    let re = 0, im = 0; const w = 2 * Math.PI * f / tasa;
    for (let n = 0; n < h.length; n++) { re += h[n] * Math.cos(w * n); im -= h[n] * Math.sin(w * n); }
    return Math.hypot(re, im);
  };
  /** Dónde está lo más alto, cuánto es y qué ancho tiene a −3 dB */
  const medir = (h, f0, tasa) => {
    const p = (f) => pasa(h, f, tasa), oct = (a, b, mejor) => { for (let i = 0; i < 30; i++) { const c = a + (b - a) * 0.382, d = a + (b - a) * 0.618; if (mejor(c, d)) b = d; else a = c; } return (a + b) / 2; };
    const centro = oct(f0 / 1.4, f0 * 1.4, (c, d) => p(c) > p(d)), alto = p(centro);
    const corte = (lejos) => { let a = centro, b = lejos; for (let i = 0; i < 24; i++) { const m = (a + b) / 2; if (p(m) > alto * Math.SQRT1_2) a = m; else b = m; } return (a + b) / 2; };
    return { centro, alto, q: centro / (corte(centro * 2) - corte(centro / 2)) };
  };
  const solo = (i, d = 10) => CENTROS.map((_, j) => (j === i ? d : 0));

  it('la octava de 1000, a 48.000: su centro, su ganancia y su ancho', async () => {
    const m = medir(await impulso({ mandos: solo(4) }), 955);
    assert.ok(Math.abs(m.centro / 955 - 1) < 0.01, `centro ${m.centro}`);
    assert.ok(Math.abs(dB(m.alto / GANANCIA)) < 0.1, `ganancia ${m.alto}`);
    assert.ok(Math.abs(m.q / Q - 1) < 0.03, `Q ${m.q}`);
  });
});
