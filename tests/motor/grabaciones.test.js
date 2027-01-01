/**
 * Las grabaciones de órdenes del motor (motor/apunta/LEEME.md): se leen enteras con el formato y llevan lo que dicen llevar. Repetirlas pide navegador: motor/apunta/grabar.mjs.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { statSync } from 'node:fs';
import { leer } from '../../motor/apunta/formato.js';
import { comparar, estropear, grabacion } from '../../motor/apunta/grabacion.js';
import { azarDe, semilla } from '../../motor/apunta/azar.js';
import { recorrer } from '../../motor/apunta/uniones.mjs';

for (const cual of ['organo', 'dos-voces', 'viento', 'batalla', 'secuencia']) test(`la grabación de ${cual} se lee, y en ella se toca, se gira y se cambian pines`, () => {
  const texto = grabacion(cual), g = leer(texto), ordenes = g.tandas.flatMap(t => t.ordenes.map(o => ({ ...o, bloque: t.bloque }))), sonando = ordenes.filter(o => o.bloque > 0);
  assert.ok(statSync(new URL(`../../motor/apunta/grabaciones/${cual}.txt.gz`, import.meta.url)).size < 300e3);
  const s = g.bloques * 128 / g.sampleRate; assert.ok(s >= 10 && s <= 20, `${s} segundos`);
  assert.ok(g.tandas.at(-1).bloque < g.bloques);
  const notas = (tipo) => sonando.filter(o => o.que === 'm' && o.mensaje.type === tipo).length;
  assert.ok(notas(cual === 'secuencia' ? 'button' : 'noteOn') >= 6); assert.equal(notas('noteOn'), notas('noteOff'));
  for (const que of ['e', '+', '-']) assert.ok(sonando.some(o => o.que === que), `sin ninguna orden «${que}» sonando`);
  // Todo lo que se suelta estaba unido, y al acabar sigue habiendo un sonido puesto
  const { fotos } = recorrer(texto); assert.ok(fotos.at(-1).modulos > 3);
});

test('estropear una grabación la cambia en una sola línea', () => {
  const l = grabacion('dos-voces').split('\n');
  assert.equal(estropear(l.join('\n'), 'quitar').split('\n').length, l.length - 1);
  const m = estropear(l.join('\n'), 'mover').split('\n'), cambian = l.flatMap((x, i) => (x === m[i] ? [] : [[x, m[i]]]));
  assert.equal(cambian.length, 1); assert.equal(+cambian[0][1].slice(2), +cambian[0][0].slice(2) + 1);
});

test('comparar: idénticos, separados lo que se dice, y ni callados ni rotos', () => {
  const a = [new Float32Array([0, 0.5, -1])], b = [new Float32Array([0, 0.5, -0.9])];
  assert.equal(comparar(a, a).dB, -Infinity);
  assert.ok(Math.abs(comparar(a, b).dB + 20) < 1e-5);
  assert.throws(() => comparar([new Float32Array(3)], a), /callada/);
  assert.throws(() => comparar(a, [new Float32Array([0, NaN, 0])]), /no es un número/);
});

test('el azar con semilla da siempre los mismos números: los que ha de sacar el motor en C++', () => {
  assert.equal(semilla('synthi-filter:0'), 3775552099);
  const g = azarDe(3775552099); assert.deepEqual([g(), g(), g()], [0.8089818640146405,0.6768337488174438,0.4793191479984671]);
});
