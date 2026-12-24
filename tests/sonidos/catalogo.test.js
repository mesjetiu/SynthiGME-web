/** Los sonidos de ejemplo: cada uno suena sin recortar, y lo que nombra existe. */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { SONIDOS, PARA } from '../../src/assets/js/sonidos/catalogo.js';
import { memoriaDe } from '../../src/assets/js/sonidos/memoria.js';
import { leerMemoria } from '../../src/assets/js/core/memoriaSecuenciador.js';
import { sonar } from '../../design/sonidos/sonar.mjs';

const pico = (x) => x.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
const eficaz = (x) => Math.sqrt(x.reduce((s, v) => s + v * v, 0) / x.length);

describe('Sonidos de ejemplo', () => {
  it('cada uno tiene su nombre propio, su clase y su página', () => {
    assert.equal(new Set(SONIDOS.map(s => s.id)).size, SONIDOS.length);
    for (const s of SONIDOS) {
      assert.match(s.id, /^[a-z-]+$/);
      assert.ok(PARA.includes(s.para) && s.fuente.paginas.length, s.id);
      assert.equal(!!s.grabado, s.para === 'secuenciador', s.id);
    }
    for (const clase of PARA) assert.ok(SONIDOS.some(s => s.para === clase), clase);
  });

  for (const sonido of SONIDOS) {
    it(`${sonido.id}: se oye, y no recorta`, async () => {
      const { izq, der } = await sonar(sonido, { segundos: 4 });
      const [p, e] = [Math.max(pico(izq), pico(der)), Math.max(eficaz(izq), eficaz(der))];
      assert.ok(p < 0.9, `pico ${p.toFixed(2)}`);
      assert.ok(e > 0.03, `eficaz ${e.toFixed(3)}`);
    });
  }

  it('lo grabado que vuelve al principio: la llave 4 en el último paso, y el 0 con sus tensiones', () => {
    const bytes = leerMemoria(memoriaDe({ A: [1, 2, 3], llaves: { 1: 'x.x' }, vuelve: true }));
    const paso = (i) => [...bytes.subarray(i * 8, i * 8 + 8)];
    assert.deepEqual([paso(1)[6], paso(2)[6], paso(3)[6], paso(0)[6]], [1, 0, 0b1001, 0]);
    assert.equal(paso(0)[0], paso(3)[0]);
  });
});
