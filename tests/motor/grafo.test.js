// El grafo en C++ (motor/) da lo mismo que las piezas de Chromium: cada caso de grafo.casos.mjs, contra lo grabado allí.
import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { alAzar, casos, vivo, vivosGrabados } from './grafo.casos.mjs';
import { compilar, diferencia, FRECUENCIAS, LISTON, referencias, tocar } from './grafo.comparar.mjs';

const salta = spawnSync('g++', ['--version']).status !== 0 ? 'no hay g++ en este ordenador' : false;
const sinZig = salta || (process.env.ZIG ? false : 'no se ha dicho dónde está zig (ZIG)');

describe('el grafo en C++, contra Chromium', { skip: salta }, () => {
  let carpeta;
  before(() => { carpeta = mkdtempSync(join(tmpdir(), 'synthi-grafo-')); compilar(carpeta); });
  after(() => rmSync(carpeta, { recursive: true, force: true }));

  const listas = FRECUENCIAS.map(fs => [...casos(fs), ...vivosGrabados(fs)]);
  let grabado;
  for (const [k, fs] of FRECUENCIAS.entries()) it(`cada pieza, y dos grafos que cambian sonando, a ${fs}`, () => {
    grabado ??= referencias(listas.flat());
    const suyo = k ? grabado.slice(listas[0].length) : grabado;
    const mal = tocar(carpeta, listas[k], fs).map((m, i) => ({ caso: listas[k][i].nombre, ...diferencia(m, suyo[i]) })).filter(d => d.dB > LISTON);
    assert.deepEqual(mal, []);
  });

  it('cambiar sonando no pide memoria en el hilo del sonido ni deja ninguna sin soltar', () => {
    tocar(carpeta, Array.from({ length: 60 }, (_, i) => vivo(i + 1, 48000)), 48000);   // el programa se para solo si pasa
  });

  it('con dos hilos de verdad: cada tanda entra entera, en su bloque y en su orden', () => {
    compilar(carpeta, 'hilos');
    const { status, stdout, stderr } = spawnSync(join(carpeta, 'hilos'), ['hilos', '2'], { encoding: 'utf8' });
    assert.equal(status, 0, stdout + stderr);
    assert.doesNotMatch(stdout, /MAL/);
  });

  it('compilado a WebAssembly, lo mismo que nativo', { skip: sinZig }, async () => {
    compilar(carpeta, 'wasm');
    const nada = new Proxy({}, { get: () => () => 0 });   // lo que la biblioteca de C pide y aquí no se usa
    const { exports: m } = (await WebAssembly.instantiate(readFileSync(join(carpeta, 'grafo.wasm')), { wasi_snapshot_preview1: nada })).instance;
    m._initialize();
    const fs = 48000, lista = [...casos(fs), ...Array.from({ length: 20 }, (_, i) => alAzar(i + 1, fs)), ...Array.from({ length: 20 }, (_, i) => vivo(i + 1, fs))];
    const mal = tocar(carpeta, lista, fs).map((nativo, i) => {
      const c = lista[i], letras = new TextEncoder().encode(`${c.texto}\0`);
      new Uint8Array(m.memory.buffer, m.texto(), letras.length).set(letras);
      assert.ok(m.tocar(fs, c.canales, c.bloques, 0), c.nombre);
      return { caso: c.nombre, ...diferencia(new Float32Array(m.memory.buffer, m.muestras(), nativo.length), nativo) };
    }).filter(d => d.dB > -Infinity);
    assert.deepEqual(mal, []);
  });
});
