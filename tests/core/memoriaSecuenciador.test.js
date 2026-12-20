/** La memoria del secuenciador en texto (core/memoriaSecuenciador.js): ida y vuelta, y lo que ocupa. */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { MemoriaSecuenciador, leerMemoria, leerBloque, bloqueValido, BLOQUES } from '../../src/assets/js/core/memoriaSecuenciador.js';
import { azarDe } from '../mocks/salaEnMemoria.mock.js';

/** Lo que un paso puede tener: de las llaves valen cuatro bits, y el octavo byte no se usa. */
const util = (b, i) => (i === 7 ? 0 : i === 6 ? b & 15 : b);
const igual = (a, b) => Buffer.compare(a, b) === 0;
function memoria(paso) {
  const m = new MemoriaSecuenciador();
  const datos = new Uint8Array(8192);
  for (let i = 0; i < 1024; i++) datos.set(paso(i).map(util), i * 8);
  m.poner(0, datos);
  return m;
}

describe('Memoria del secuenciador', () => {
  it('vacía no ocupa nada', () => {
    const m = new MemoriaSecuenciador();
    assert.equal(m.texto(), '');
    assert.ok([...Array(BLOQUES).keys()].every(i => m.bloque(i) === ''));
    assert.deepEqual(leerMemoria(''), m.datos);
    assert.deepEqual(leerBloque(''), new Uint8Array(128));
  });

  it('ida y vuelta, entera y por bloques, con lo que sea', () => {
    for (let s = 1; s <= 40; s++) {
      const azar = azarDe(s);
      const repite = azar();
      let previo = [0, 0, 0, 0, 0, 0, 0, 0];
      const m = memoria(() => (previo = azar() < repite ? previo : previo.map(() => Math.floor(azar() * (azar() < 0.5 ? 3 : 256)))));
      assert.ok(igual(leerMemoria(m.texto()), m.datos), `semilla ${s}`);
      const otra = new MemoriaSecuenciador();
      for (let i = 0; i < BLOQUES; i++) otra.poner(i * 16, leerBloque(m.bloque(i)));
      assert.ok(igual(otra.datos, m.datos), `por bloques, semilla ${s}`);
      assert.ok(otra.texto() === m.texto(), 'la misma memoria da siempre el mismo texto');
    }
  });

  it('compacta: 30 notas en una pista, menos de 250 letras; llena de azar, menos de 10 000', () => {
    const notas = memoria(i => (i < 30 ? [i * 8, 0, 0, 0, 0, 0, i % 2, 0] : [0, 0, 0, 0, 0, 0, 0, 0]));
    assert.ok(notas.texto().length < 250, String(notas.texto().length));
    const azar = azarDe(7);
    assert.ok(memoria(() => Array.from({ length: 8 }, () => Math.floor(azar() * 256))).texto().length < 10000);
  });

  it('cambiar un paso solo cambia su bloque', () => {
    const m = new MemoriaSecuenciador();
    m.poner(37, [1, 2, 3, 4, 5, 6, 7, 0]);
    assert.deepEqual([...Array(BLOQUES).keys()].filter(i => m.bloque(i) !== ''), [2]);
    assert.ok(bloqueValido(m.bloque(2)) && m.bloque(2).length === 152);
  });

  it('lo que no se entiende no vale, y no da error', () => {
    const bueno = memoria(i => [i, i, i, 0, 0, 0, 1, 0]).texto();
    for (const t of [null, undefined, 7, {}, '¡no!', 'AAAA', bueno.slice(0, -8), bueno + 'AAAA', btoa('\x80\x80'), btoa('\xff')]) assert.equal(leerMemoria(t), null, String(t).slice(0, 20));
    for (const t of [null, 3, 'AAAA', 'x'.repeat(151), '*'.repeat(152), undefined]) { assert.equal(bloqueValido(t), false); assert.equal(leerBloque(t), null); }
  });
});
