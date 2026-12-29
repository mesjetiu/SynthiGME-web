import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { TIEMPOS, buscarLatencia, probarLatencia } from '../../src/assets/js/utils/pruebaLatencia.js';

const tiempos = { asentar: 0.002, corta: 0.004, larga: 0.008, atraso: 0.002 };
const ahora = () => performance.now() / 1000;
const MS = { interactive: 10, '0.02': 21, '0.03': 32, '0.04': 43, '0.06': 64, '0.08': 85, '0.1': 101, '0.15': 149, '0.2': 200 };

/** Un aparato inventado: `huecos(ms, lecturas)` dice cuántos lleva contados; `reloj` y `caido`, igual, qué hora da y si se ha caído. Apunta lo que se abre y se cierra. */
function aparato({ huecos = () => 0, ms = (v) => MS[v], cuenta = true, falla, reloj = ahora, caido = () => false } = {}) {
  const a = { abiertos: 0, veces: [], opciones: [] };
  a.abrir = async (valor, o) => {
    if (falla) throw falla;
    a.abiertos++; a.veces.push(valor); a.opciones.push(o);
    let n = 0;
    return { base: ms(valor), salida: () => 2 * ms(valor), reloj: () => reloj(ms(valor), n), caido: () => caido(ms(valor), n), cuenta: () => (cuenta ? { huecos: huecos(ms(valor), n++), perdido: 0 } : null), cerrar: async () => { a.abiertos--; } };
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
  // Un contexto que se cae deja el contador de huecos como estaba: cero huecos no es que aguante
  it('un sonido que se cae no aguanta, aunque no tenga huecos: pasa al colchón siguiente', async () => {
    for (const lectura of [1, 2, 3]) {
      const a = aparato({ caido: (ms, n) => ms < 15 && n >= lectura });
      const r = await probar(a);
      assert.deepEqual([r.estado, r.valor], ['bien', '0.02'], `al leer ${lectura}`);
      assert.deepEqual(r.medidas.map(m => [m.huecos, m.caido, m.aguanta]), [[0, true, false], [0, false, true]]);
      assert.equal(a.abiertos, 0);
    }
  });
  it('un reloj parado, tampoco, aunque el contexto diga que sigue en marcha', async () => {
    const r = await probar(aparato({ reloj: (ms) => (ms < 25 ? 3 : ahora()) }));
    assert.deepEqual([r.valor, r.medidas.map(m => m.caido)], ['0.03', [true, true, false]]);
  });
  it('ni un reloj que anda a medias', async () => {
    const r = await probar(aparato({ reloj: (ms) => ahora() * (ms < 15 ? 0.3 : 1) }));
    assert.equal(r.valor, '0.02');
  });
  it('un reloj sano que avanza a saltos, o que no va clavado, sí vale', async () => {
    const saltos = (s) => Math.floor(ahora() / s) * s;
    for (const reloj of [() => saltos(0.0015), () => ahora() * 0.99, () => ahora() * 1.01]) {
      assert.equal((await probar(aparato({ reloj }))).valor, 'interactive');
    }
  });
  it('el reloj que tarda en echar a andar al abrir no es un sonido caído', async () => {
    // Medido en Chromium: 1,3 s parado con el contexto ya en marcha
    const abierto = new Map(), a = aparato(), abrir = a.abrir;
    a.abrir = async (v, o) => ({ ...await abrir(v, o), reloj: () => { if (!abierto.has(v)) abierto.set(v, ahora()); return Math.max(0, ahora() - abierto.get(v) - 0.005); } });
    assert.equal((await probar(a)).valor, 'interactive');
  });
  it('si se cae en todos, no propone nada y dice por qué', async () => {
    const r = await probar(aparato({ caido: (_, n) => n > 1 }));
    assert.deepEqual([r.estado, r.motivo, r.valor, r.medidas.length], ['noSeSabe', 'seCae', null, 9]);
  });
  it('del más largo depende el motivo: con huecos, ninguno aguanta; caído, no se sabe', async () => {
    const largo = 150, corto = (ms) => ms < largo;
    const huecos = await probar(aparato({ caido: (ms, n) => corto(ms) && n > 1, huecos: (ms, n) => (corto(ms) ? 0 : n) }));
    const caido = await probar(aparato({ caido: (ms, n) => !corto(ms) && n > 1, huecos: (ms, n) => (corto(ms) ? n : 0) }));
    assert.deepEqual([huecos.estado, caido.motivo], ['ninguno', 'seCae']);
  });
  it('los márgenes de verdad: el reloj puede ir a saltos del colchón más largo, y un sonido caído se nota en la tanda corta', () => {
    assert.ok(TIEMPOS.atraso >= 2 * 0.2, 'dos bloques del más largo');
    assert.ok(TIEMPOS.atraso <= TIEMPOS.corta / 6);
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

describe('buscarLatencia', () => {
  const buscar = (a, o = {}) => buscarLatencia({ abrir: a.abrir, tiempos, ...o });
  /** Aguanta desde `desde[vuelta]` ms: cada vez que se mira si se puede medir empieza una vuelta. */
  const baila = (...desde) => {
    let vuelta = -1;
    const a = aparato({ huecos: (ms, n) => (ms < desde[vuelta] ? n : 0) });
    const abrir = a.abrir;
    a.abrir = (valor, o) => { if (o.conCarga === false) vuelta++; return abrir(valor, o); };
    a.vueltas = () => vuelta + 1;
    return a;
  };
  it('si vale el primero, también dos: si vuelve a valer, ése', async () => {
    const a = baila(0, 0), r = await buscar(a);
    assert.deepEqual([r.valor, a.vueltas(), a.abiertos], ['interactive', 2, 0]);
    assert.deepEqual(a.veces.filter((_, i) => a.opciones[i].conCarga !== false), ['interactive', 'interactive']);
  });
  it('y si a la segunda ya no vale, manda lo que salga en ella', async () => {
    const a = baila(0, 20), ninguno = baila(0, 1000, 40);
    assert.deepEqual([(await buscar(a)).valor, a.vueltas()], ['0.02', 2]);
    assert.deepEqual([(await buscar(ninguno)).valor, ninguno.vueltas()], ['0.06', 3]);
  });
  it('se queda con el mayor: suba o baje la segunda', async () => {
    const sube = baila(20, 40), baja = baila(40, 20);
    assert.deepEqual([(await buscar(sube)).valor, sube.vueltas()], ['0.04', 2]);
    assert.deepEqual([(await buscar(baja)).valor, baja.vueltas()], ['0.04', 2]);
  });
  it('si en la segunda ya no aguanta ninguno, y con cinco voces tampoco, es que ninguno aguanta', async () => {
    const a = baila(40, 1000, 1000);
    assert.deepEqual([(await buscar(a)).estado, a.vueltas()], ['ninguno', 3]);
  });
  it('si la primera propone y en la segunda no aguanta ninguno, pasa también la de cinco voces', async () => {
    const a = baila(20, 1000, 40), r = await buscar(a);
    assert.deepEqual([r.estado, r.motivo, r.valor, r.ms, a.abiertos], ['bien', null, '0.06', 64, 0]);
    assert.deepEqual(r.medidas.map(m => m.voces), [...Array(2 + 8).fill(7), 5]);
  });
  it('y no propone menos de lo que salió en la primera', async () => {
    assert.equal((await buscar(baila(100, 1000, 40))).valor, '0.1');
    assert.equal((await buscar(baila(200, 1000, 200))).valor, '0.2');
  });
  it('con tres vueltas, la barra tampoco vuelve atrás', async () => {
    const pasos = [];
    await buscar(baila(20, 1000, 80), { alAvanzar: p => pasos.push(p) });
    assert.deepEqual(pasos.map(p => p.hecho), pasos.map(p => p.hecho).toSorted((x, y) => x - y));
    assert.deepEqual([...new Set(pasos.map(p => p.vuelta))], [1, 2, 3]);
    assert.equal(pasos.at(-1).hecho, 1);
  });
  it('si en la segunda se cae en todos, no propone lo de la primera', async () => {
    let vuelta = 0;
    const a = aparato({ huecos: (ms, n) => (ms < 20 ? n : 0), caido: (_, n) => vuelta === 2 && n > 1 }), abrir = a.abrir;
    a.abrir = (valor, o) => { if (o.conCarga === false) vuelta++; return abrir(valor, o); };
    const r = await buscar(a);
    assert.deepEqual([r.estado, r.motivo, r.valor], ['noSeSabe', 'seCae', null]);
  });
  it('la barra cuenta las dos vueltas y no vuelve atrás', async () => {
    const pasos = [];
    await buscar(baila(40, 60), { alAvanzar: p => pasos.push(p) });
    assert.deepEqual(pasos.map(p => p.hecho), pasos.map(p => p.hecho).toSorted((x, y) => x - y));
    assert.deepEqual([...new Set(pasos.map(p => p.vuelta))], [1, 2]);
    assert.ok(pasos.every(p => p.vuelta === 1 ? p.hecho <= 0.5 : p.hecho >= 0.5));
    assert.equal(pasos.at(-1).hecho, 1);
  });
  it('cancelada en la segunda, cancelada', async () => {
    const corte = new AbortController();
    const r = await buscar(baila(40, 40), { señal: corte.signal, alAvanzar: p => { if (p.vuelta === 2) corte.abort(); } });
    assert.equal(r.estado, 'cancelada');
  });

  /** Con siete voces no vale ninguno; con menos, desde `conCinco` ms. `ms`, el colchón que da cada valor. */
  const justo = (conCinco, { ms = (v) => MS[v], ...mas } = {}) => {
    const a = aparato({ ms, huecos: (m, n) => (a.opciones.at(-1).voces === 5 && m >= conCinco ? 0 : n), ...mas });
    a.conCinco = () => a.veces.filter((_, i) => a.opciones[i].voces === 5 && a.opciones[i].conCarga !== false);
    return a;
  };
  it('donde propone algo, todo con siete voces', async () => {
    for (const a of [baila(0, 0), baila(40, 60)]) {
      assert.equal((await buscar(a)).estado, 'bien');
      assert.ok(a.opciones.every(o => o.voces === 7));
    }
  });
  it('si no vale ninguno, otra con cinco voces desde 41 ms, y propone un escalón más que el que aguanta', async () => {
    const a = justo(0), r = await buscar(a);
    assert.deepEqual([r.estado, r.motivo, r.valor, r.ms], ['bien', null, '0.06', 64]);
    assert.deepEqual(a.conCinco(), ['0.04']);
    assert.deepEqual(r.medidas.map(m => m.voces), [...Array(9).fill(7), 5]);
    assert.equal(a.abiertos, 0);
    assert.equal((await buscar(justo(80))).valor, '0.1');
  });
  it('del último no pasa', async () => {
    const r = await buscar(justo(200));
    assert.deepEqual([r.estado, r.valor, r.ms], ['bien', '0.2', 200]);
  });
  it('dos valores que aquí son el mismo colchón no cuentan como escalón', async () => {
    const iguales = await buscar(justo(0, { ms: (v) => (v === '0.06' ? MS['0.04'] : MS[v]) }));
    assert.deepEqual([iguales.valor, iguales.ms], ['0.08', 85]);
    const deAbajo = await buscar(justo(0, { ms: (v) => Math.max(43, MS[v]) }));
    assert.deepEqual([deAbajo.valor, deAbajo.ms], ['0.06', 64]);
    const todos = await buscar(justo(0, { ms: (v) => Math.min(43, MS[v]) }));
    assert.deepEqual([todos.estado, todos.ms], ['bien', 43]);
  });
  it('si con cinco tampoco, ninguno', async () => {
    const a = justo(1000), r = await buscar(a);
    assert.deepEqual([r.estado, r.valor, r.ms, a.conCinco().length, a.abiertos], ['ninguno', null, null, 6, 0]);
  });
  it('si con cinco se cae el sonido, no propone nada y dice por qué', async () => {
    const a = justo(0, { caido: (_, n) => a.opciones.at(-1).voces === 5 && n > 1 }), r = await buscar(a);
    assert.deepEqual([r.estado, r.motivo, r.valor, a.abiertos], ['noSeSabe', 'seCae', null, 0]);
  });
  it('cancelada en la de cinco, cancelada, y cierra lo abierto', async () => {
    const corte = new AbortController(), a = justo(0);
    const r = await buscar(a, { señal: corte.signal, alAvanzar: p => { if (p.vuelta === 2) corte.abort(); } });
    assert.deepEqual([r.estado, r.valor, a.conCinco().length, a.abiertos], ['cancelada', null, 1, 0]);
  });
  it('y la barra tampoco vuelve atrás con la de cinco', async () => {
    const pasos = [];
    await buscar(justo(80), { alAvanzar: p => pasos.push(p) });
    assert.deepEqual(pasos.map(p => p.hecho), pasos.map(p => p.hecho).toSorted((x, y) => x - y));
    assert.deepEqual([...new Set(pasos.map(p => p.vuelta))], [1, 2]);
    assert.equal(pasos.at(-1).hecho, 1);
  });
});
