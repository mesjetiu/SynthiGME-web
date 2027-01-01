// La cuenta de design/coste/imagen.mjs: el reparto de la traza, el trozo de la demo y lo que cambia al quitar una capa.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fotogramas, frente, reparto, trozoDe } from '../../design/coste/imagen_pagina.mjs';

const ms = 1000, e = (name, ts, dur, tid = 1, pid = 1) => ({ name, ph: 'X', ts: ts * ms, dur: dur * ms, tid, pid });
const marcas = (hasta = 1000) => [{ name: 'imagen-', ph: 'R', ts: 0, pid: 1, tid: 1 }, { name: 'imagen+', ph: 'R', ts: hasta * ms, pid: 1, tid: 1 }];

test('cada rato de la página se cuenta una vez, en lo de más adentro', () => {
  const r = reparto([...marcas(), e('RunTask', 0, 100), e('FunctionCall', 10, 60), e('UpdateLayoutTree', 20, 15), e('Layout', 40, 5), e('Cosa', 50, 5), e('Commit', 80, 10)]);
  assert.deepEqual([r.código, r.estilo, r.colocar, r.componer, r.otro], [40, 15, 5, 10, 30]);
  assert.equal(r.página, 100);
});

test('dos tareas pegadas son un solo rato; separadas, dos', () => {
  const r = reparto([...marcas(), e('RunTask', 0, 40), e('RunTask', 40.5, 30), e('RunTask', 200, 20)]);
  assert.equal(r.ratoPeor, 70.5);
  assert.equal(r.largos, 1);
});

test('lo de fuera de las marcas no cuenta, y los otros hilos van aparte', () => {
  const r = reparto([...marcas(), e('RunTask', 990, 50), e('RasterTask', 0, 30, 2), e('RasterTask', 0, 20, 3), e('GPUTask', 5, 10, 9, 2), e('GPUTask', 10, 10, 9, 2)]);
  assert.deepEqual([r.página, r.trozos, r.tarjeta], [10, 50, 15]);
  assert.throws(() => reparto([e('RunTask', 0, 1)]), /marcas/);
});

test('el trozo lleva lo de antes de una vez, sin teclas, y lo suyo a su hora', () => {
  const s = { claves: ['mando/a', 'tecla/upper/3'], eventos: [[0, 0, 1], [10, 1, 1], [50, 0, 2], [1000, 0, 3], [5000, 0, 4]], duracion: 9000 };
  const { sesion } = trozoDe('x', s, 1000, 500, 200);
  assert.deepEqual(sesion.eventos, [[0, 0, 2], [200, 0, 3]]);
  assert.equal(sesion.duracion, 1100);
});

test('los fotogramas, y cada pasada contra la entera de su vuelta', () => {
  const f = fotogramas([0, 10, 20, 100], 100);
  assert.deepEqual([f.fps, f.peor, f.saltos], [30, 80, 10]);
  assert.deepEqual(frente([10, 20, 30], [5, 25, 20]), [-5, -10, 5]);
});
