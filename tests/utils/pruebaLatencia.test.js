import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { probarLatencia } from '../../src/assets/js/utils/pruebaLatencia.js';

const tiempos = { asentar: 0.002, corta: 0.004, larga: 0.008 };
const MS = { interactive: 10, '0.02': 21, '0.03': 32, '0.04': 43, '0.06': 64, '0.08': 85, '0.1': 101, '0.15': 149, '0.2': 200 };

/** Un aparato inventado: `huecos(ms, lecturas)` dice cuántos lleva contados. Apunta lo que se abre y se cierra. */
function aparato({ huecos = () => 0, ms = (v) => MS[v], cuenta = true, falla } = {}) {
  const a = { abiertos: 0, veces: [], opciones: [] };
  a.abrir = async (valor, o) => {
    if (falla) throw falla;
    a.abiertos++; a.veces.push(valor); a.opciones.push(o);
    let n = 0;
    return { base: ms(valor), salida: () => 2 * ms(valor), cuenta: () => (cuenta ? { huecos: huecos(ms(valor), n++), perdido: 0 } : null), cerrar: async () => { a.abiertos--; } };
  };
  return a;
}
const probar = (a, o = {}) => probarLatencia({ abrir: a.abrir, tiempos, ...o });

describe('probarLatencia', () => {
  it('elige el más corto que aguanta, y no sigue', async () => {
    const a = aparato({ huecos: (ms, n) => (ms < 40 ? n : 0) });
    const r = await probar(a);
    assert.deepEqual([r.estado, r.valor, r.ms], ['bien', '0.04', 43]);
    assert.deepEqual(r.medidas.map(m => m.aguanta), [false, false, false, true]);
    assert.equal(a.veces.at(-1), '0.04');
    assert.equal(a.abiertos, 0);
  });
  it('los huecos de antes de medir, al abrir, no cuentan', async () => {
    assert.equal((await probar(aparato({ huecos: () => 7 }))).valor, 'interactive');
  });
  it('pasar la tanda corta no basta: el hueco de la larga también lo descarta', async () => {
    // Lecturas: la de ver si se puede medir va en otro banco; aquí, 0 es la de partida, 1 la corta y 2 la larga
    const r = await probar(aparato({ huecos: (ms, n) => (ms < 15 && n >= 2 ? 1 : 0) }));
    assert.equal(r.valor, '0.02');
    assert.equal(r.medidas[0].huecos, 1);
  });
  it('si ninguno aguanta, lo dice, sin proponer ninguno', async () => {
    const r = await probar(aparato({ huecos: (_, n) => n }));
    assert.deepEqual([r.estado, r.valor, r.medidas.length], ['ninguno', null, 9]);
  });
  it('dos valores que son el mismo colchón se miden una vez', async () => {
    const r = await probar(aparato({ huecos: (_, n) => n, ms: (v) => Math.max(21, MS[v]) }));
    assert.equal(r.medidas.length, 8);
  });
  it('sin contador, «no se sabe»: porque no se elige, o porque no lo dice', async () => {
    const fijo = aparato({ cuenta: false, ms: () => 0 }), callado = aparato({ cuenta: false });
    assert.deepEqual([(await probar(fijo)).estado, (await probar(fijo)).motivo], ['noSeSabe', 'noSeElige']);
    const r = await probar(callado);
    assert.deepEqual([r.motivo, r.valor, r.medidas.length], ['sinCuenta', null, 0]);
    assert.equal(fijo.abiertos + callado.abiertos, 0);
  });
  it('si el sonido no arranca, o algo falla, tampoco inventa', async () => {
    assert.equal((await probar(aparato({ falla: Object.assign(new Error('x'), { motivo: 'noArranca' }) }))).motivo, 'noArranca');
    assert.equal((await probar(aparato({ falla: new Error('x') }))).motivo, 'fallo');
  });
  it('se cancela a mitad, y cierra lo abierto', async () => {
    const a = aparato(), c = new AbortController();
    const r = await probar(a, { señal: c.signal, tiempos: { asentar: 60, corta: 60, larga: 60 }, alAvanzar: () => setTimeout(() => c.abort(), 5) });
    assert.deepEqual([r.estado, r.valor, a.abiertos], ['cancelada', null, 0]);
    const b = aparato();
    assert.equal((await probar(b, { señal: c.signal })).estado, 'cancelada');
    assert.equal(b.veces.length, 0);
  });
  it('avisa de por dónde va, hacia delante y hasta el final', async () => {
    const pasos = [];
    await probar(aparato({ huecos: (ms, n) => (ms < 40 ? n : 0) }), { alAvanzar: p => pasos.push(p.hecho) });
    assert.deepEqual(pasos, [...pasos].sort((x, y) => x - y));
    assert.equal(pasos.at(-1), 1);
  });
  it('mide en la salida y a la frecuencia del Synthi', async () => {
    const a = aparato();
    await probar(a, { sinkId: 'tarjeta', sampleRate: 48000 });
    assert.ok(a.opciones.every(o => o.sinkId === 'tarjeta' && o.sampleRate === 48000));
  });
});
