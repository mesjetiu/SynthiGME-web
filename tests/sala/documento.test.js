/** El documento compartido de la sala (sala/documento.js): versiones y huella. */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { Documento, compararVersion, entradaValida } from '../../src/assets/js/sala/documento.js';
import { azarDe } from '../mocks/salaEnMemoria.mock.js';

describe('Documento de la sala', () => {
  it('gana la versión mayor y el identificador solo desempata', () => {
    assert.ok(compararVersion(2, 'a', 1, 'z') > 0);
    assert.ok(compararVersion(2, 'b', 2, 'a') > 0);
    assert.equal(compararVersion(2, 'a', 2, 'a'), 0);
  });

  it('lo que se escribe después de recibir algo, le gana', () => {
    const a = new Documento('a');
    a.integrar([['x', 1, 50, 'z']]);
    assert.deepEqual(a.escribir('x', 2), ['x', 2, 51, 'a']);
  });

  it('da igual el orden y las repeticiones: mismos valores y misma huella', () => {
    const azar = azarDe(7);
    const entradas = [];
    for (let i = 0; i < 400; i++) {
      const n = Math.floor(azar() * 30);
      const id = 'abc'[Math.floor(azar() * 3)];
      const clave = `k${Math.floor(azar() * 20)}`;
      entradas.push([clave, `${clave}${n}${id}`, n, id]);
    }
    const barajar = () => [...entradas, ...entradas.slice(0, 100)].map(e => [azar(), e]).sort((p, q) => p[0] - q[0]).map(p => p[1]);
    const uno = new Documento('u');
    const dos = new Documento('d');
    for (const e of barajar()) uno.integrar([e]);
    dos.integrar(barajar());
    assert.deepEqual(new Map(uno.entradas().map(e => [e[0], e])), new Map(dos.entradas().map(e => [e[0], e])));
    assert.equal(uno.resumen(), dos.resumen());
  });

  it('la huella cambia con una sola versión distinta', () => {
    const a = new Documento('a');
    const b = new Documento('b');
    a.escribir('x', 1);
    b.integrar(a.entradas());
    assert.equal(a.resumen(), b.resumen());
    a.escribir('x', 1);
    assert.notEqual(a.resumen(), b.resumen());
  });

  it('comparar dice qué dar y qué pedir', () => {
    const a = new Documento('a');
    const b = new Documento('b');
    a.integrar([['comun', 1, 1, 'z'], ['mia', 1, 2, 'z'], ['vieja', 1, 1, 'z']]);
    b.integrar([['comun', 1, 1, 'z'], ['suya', 1, 2, 'z'], ['vieja', 9, 5, 'z']]);
    const { dar, pedir } = a.comparar(b.versiones());
    assert.deepEqual(dar.map(e => e[0]), ['mia']);
    assert.deepEqual(pedir.sort(), ['suya', 'vieja']);
  });

  it('no se traga entradas mal formadas, ni un contador disparatado', () => {
    const malas = [null, 'x', [], ['x'], ['', 1, 1, 'a'], ['x', NaN, 1, 'a'], ['x', {}, 1, 'a'], ['x', 1, -1, 'a'],
      ['x', 1, 1.5, 'a'], ['x', 1, 2 ** 52, 'a'], ['x', 1, 1, ''], ['x', 1, 1, 7], ['x'.repeat(65), 1, 1, 'a'], ['x', 'y'.repeat(161), 1, 'a'], ['x', 1, 1, 'a'.repeat(65)]];
    for (const m of malas) assert.equal(entradaValida(m), false, JSON.stringify(m));
    const d = new Documento('d');
    assert.deepEqual(d.integrar(malas), []);
    assert.deepEqual(d.integrar(undefined), []);
    assert.equal(d.tamano, 0);
    d.integrar([['__proto__', 1, 1, 'a']]);
    assert.equal({}.polluted, undefined);
    assert.equal(d.valor('__proto__'), 1);
  });
});
