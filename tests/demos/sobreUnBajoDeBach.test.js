/**
 * «Sobre un bajo de Bach»: las notas de Bach, cotejadas con dos ediciones, y que al acabar no quede nada colgado.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { escribirSesion, leerSesion } from '../../src/assets/js/sesion/fichero.js';
import partitura, { TEMA, SUSPIROS, ARPEGIOS, PARTES, DURACION } from '../../design/demos/sobre-un-bajo-de-bach.mjs';

// Lo que se toca es lo que lee el programa
const obra = leerSesion(escribirSesion(partitura));
const dice = (notas) => notas.map(({ b, n }) => `${b}:${n}`).join(' ');

test('el tema, los suspiros y los arpegios son los cotejados', () => {
  assert.equal(dice(TEMA), '0:48 1:55 3:51 4:53 6:55 7:56 9:53 10:55 12:50 13:51 15:47 16:48 18:41 19:43 22:36');
  assert.equal(dice(SUSPIROS), '0.5:72 1.75:74 2:71 3.5:75 4.75:77 5:74 6.5:74 7.75:75 8:72 9.5:72 10.75:74 11:71 12.5:80 13.75:82 14:79 15.5:77 16.75:79 17:75 18.5:75 19.75:77 20:74 21.5:74 22.75:75 23:72');
  assert.equal(dice(ARPEGIOS), '0:72 0.25:75 0.5:79 0.75:84 1:43 1.25:55 1.5:59 1.75:62 2:67 2.25:71 2.5:74 2.75:79 3:63 3.25:72 3.5:79 3.75:84 4:41 4.25:53 4.5:56 4.75:60 5:65 5.25:68 5.5:72 5.75:77 6:67 6.25:75 6.5:79 6.75:83 7:44 7.25:56 7.5:60 7.75:63 8:68 8.25:72 8.5:75 8.75:80 9:65 9.25:74 9.5:80 9.75:84 10:43 10.25:55 10.5:59 10.75:62 11:67 11.25:71 11.5:74 11.75:79 12:62 12.25:74 12.5:77 12.75:83 13:39 13.25:51 13.5:55 13.75:60 14:63 14.25:67 14.5:72 14.75:75 15:59 15.25:67 15.5:74 15.75:77 16:36 16.25:48 16.5:51 16.75:55 17:60 17.25:63 17.5:67 17.75:72 18:53 18.25:62 18.5:68 18.75:77 19:43 19.25:55 19.5:60 19.75:63 20:67 20.25:72 20.5:75 20.75:79 21:55 21.25:74 21.5:77 21.75:83 22:48 22.25:60 22.5:63 22.75:67 23:72 23.25:75 23.5:79 23.75:84');
});

test('ocho partes, en orden, y al final ni una tecla pisada, ni un canal abierto, ni el secuenciador andando', () => {
  const fin = new Map();
  const partes = [];
  let boton = '';
  for (const [ms, c, v] of obra.eventos) {
    const clave = obra.claves[c];
    if (clave === 'parte') partes.push(ms);
    else if (clave.startsWith('boton/')) boton = clave.slice(6);
    else fin.set(clave, v);
    assert.ok(ms <= DURACION * 1000, `${clave} se mueve después del final`);
  }
  assert.equal(partes.length, 8);
  assert.deepEqual([...PARTES], [...PARTES].sort((a, b) => a - b));
  assert.equal(boton, 'stop');
  const colgado = [...fin].filter(([k, v]) => (k.startsWith('tecla/') && v !== null) || (/^salida\/\d\/power$/.test(k) && v));
  assert.deepEqual(colgado, []);
});

test('el secuenciador se para antes de volver al principio: andando, el tema sale con una negra de adelanto', () => {
  let antes = 'stop', veces = 0;
  for (const [, c] of obra.eventos) {
    const clave = obra.claves[c];
    if (!clave.startsWith('boton/')) continue;
    if (clave === 'boton/resetSequence') { veces++; assert.equal(antes, 'stop'); }
    antes = clave.slice(6);
  }
  assert.equal(veces, 3);
});
