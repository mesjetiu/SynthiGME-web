/**
 * «Una nave que no existe»: la llamada de Bach, las dos veces, entera; que el pedal solo baje por lo escrito; que al acabar no quede nada
 * abierto, y que avise de lo que pide.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { escribirSesion, leerSesion } from '../../src/assets/js/sesion/fichero.js';
import partitura, { SITIOS, SUENA, FIN } from '../../design/demos/tocata-en-re.mjs';
import { demoDe, textoDe } from '../../src/assets/js/demos/catalogo.js';

// Lo que se toca es lo que lee el programa
const obra = leerSesion(escribirSesion(partitura));
const eventos = obra.eventos.map(([ms, c, v]) => [ms, obra.claves[c], v]);
const teclas = (lado, desde, hasta = Infinity) => eventos.filter(([ms, k, v]) => ms >= desde * 1000 && ms < hasta * 1000 && v !== null && k.startsWith(`tecla/${lado}/`)).map(([, k]) => +k.split('/')[2]);
const nota = (hz) => Math.round(69 + 12 * Math.log2(hz / 440));

test('sin nadie, la llamada es la de Bach: la sol la, sol fa mi re do♯ re; y el que toma aire, un la', () => {
  const l = teclas('lower', SITIOS.P8 + 0.5);
  assert.equal(l.map(n => n - l[0]).join(' '), '0 -2 0 -2 -4 -5 -7 -8 -7 -24');
});

test('el pedal solo baja por lo escrito, de la en la, y acaba en re', () => {
  assert.equal(SUENA.filter(([q]) => q === '7 cuerda').map(([, , , hz]) => nota(hz)).join(' '), '57 52 53 50 52 49 50 47 49 45 46 44 45 55 53 50 45 50');
});

test('lo que se mide cae dentro de la pieza', () => {
  for (const n of [1, 2, 3, 7, 8]) assert.ok(SUENA.some(([q]) => q.startsWith(`${n}`)), `parte ${n}`);
  for (const [q, a, z] of SUENA) assert.ok(z > a && z <= FIN, q);
});

test('al final, ni una tecla pisada, ni una puerta hundida, ni un pin, ni un canal, ni nada que cante solo', () => {
  const fin = new Map(eventos.map(([, k, v]) => [k, v]));
  const abierto = [...fin].filter(([k, v]) => v && /^(tecla\/|gate\/|audio\/|control\/|salida\/\d\/level$|osc\/\d+\/.*Level$|ruido\/\d\/level$|lp\/\d\/(response|level)$|anillo\/\d\/level$|eco\/(level|feedback|mix)$|reverb\/(level|mix)$)/.test(k));
  assert.deepEqual(abierto, []);
  assert.ok([...fin.keys()].some(k => /^(audio|control)\//.test(k)) && fin.has('salida/1/level'), 'las claves se llaman así');
  assert.ok(eventos.every(([ms]) => ms <= obra.duracion));
});

test('antes de abrirla, dice que en un móvil puede cortarse', async () => {
  const { default: textos } = await import('../../src/assets/js/i18n/locales/es.js');
  assert.match(textos[textoDe('tocata-en-re', 'hear')], /móvil/);
  assert.equal(demoDe('tocata-en-re').partes, 8);
});
