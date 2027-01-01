/**
 * «Te llamo»: las notas de Bach, cotejadas, que la pregunta se quede sin terminar y la respuesta la resuelva, y que al acabar no
 * quede nada colgado.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { escribirSesion, leerSesion } from '../../src/assets/js/sesion/fichero.js';
import partitura, { CANTO, HILO, PASO, SUENA, FIN } from '../../design/demos/ich-ruf-zu-dir.mjs';
import { demoDe } from '../../src/assets/js/demos/catalogo.js';

// Lo que se toca es lo que lee el programa
const obra = leerSesion(escribirSesion(partitura));
const eventos = obra.eventos.map(([ms, c, v]) => [ms, obra.claves[c], v]);
const teclas = (lado, desde = 0) => eventos.filter(([ms, k, v]) => ms >= desde && v !== null && k.startsWith(`tecla/${lado}/`)).map(([, k]) => +k.split('/')[2]);
const partes = eventos.filter(([, k]) => k === 'parte').map(([ms]) => ms);

test('el canto, el hilo y el paso son los cotejados', () => {
  assert.equal(CANTO.map(x => x.n).join(' '), '72 68 70 68 67 65 67 68 70 68 70 70 68 70 72 72 73 75 73 72 70 68 70 72 73 75 77 73 72 72');
  assert.equal(HILO.slice(0, 16).map(x => x.n).join(' '), '56 60 65 64 65 60 56 53 55 58 61 60 53 56 60 58');
  assert.equal(HILO.length, 132);
  assert.equal(PASO.slice(0, 16).map(x => x.n).join(' '), '41 41 53 53 53 52 53 53 53 51 49 49 49 49 48 48');
});

test('el último verso se queda en el sol, sin llegar al fa; y la respuesta es do y la natural', () => {
  assert.equal(partes.length, 8);
  assert.equal(teclas('upper', partes[6]).join(' '), '73 72 70 68 65 67 68 67 72 69');
  assert.equal(teclas('upper').slice(0, 2).join(' '), '72 68', 'la llamada del principio, con la bemol');
});

test('la afinación se mide en todas las partes que llevan notas', () => {
  for (const n of [2, 3, 4, 5, 6, 7, 8]) assert.ok(SUENA.some(([q]) => q.startsWith(`${n} `)), `parte ${n}`);
  for (const [q, a, z] of SUENA) assert.ok(z > a && z <= FIN, q);
});

test('al final, ni una tecla pisada, ni una puerta hundida, ni un canal abierto', () => {
  const fin = new Map(eventos.map(([, k, v]) => [k, v]));
  const colgado = [...fin].filter(([k, v]) => (/^(tecla|gate)\//.test(k) && v !== null) || (/^salida\/\d\/power$/.test(k) && v));
  assert.deepEqual(colgado, []);
  assert.ok(eventos.every(([ms]) => ms <= obra.duracion));
});

test('antes del latido de la respuesta, su canal ya está abajo: en Firefox salía con el nivel del ruego', () => {
  const golpe = eventos.find(([ms, k, v]) => ms > partes[7] && k === 'gate/3' && v)[0];
  const nivel = (ms) => eventos.filter(([t, k]) => t <= ms && k === 'salida/5/level').at(-1)[2];
  assert.ok(nivel(golpe - 1000) <= nivel(golpe) * 1.01);
});

test('lo que dice el catálogo es lo que dura, y el fichero es el de su guion', () => {
  const d = demoDe('ich-ruf-zu-dir');
  assert.equal(d.partes, 8);
  assert.ok(Math.abs(d.segundos - obra.duracion / 1000) < 1);
  assert.equal(readFileSync(new URL('../../src/assets/demos/ich-ruf-zu-dir.sesion.json', import.meta.url), 'utf8'), escribirSesion(partitura));
});
