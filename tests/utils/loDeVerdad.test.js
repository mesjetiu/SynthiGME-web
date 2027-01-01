/** Lo que marca el mando contra lo que de verdad pasa: cuándo se enseña, y si como una curva o como una franja. */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { LoDeVerdad } from '../../src/assets/js/utils/loDeVerdad.js';

const PASO = 16;
/** Corre `ms` con el mando y el cable así (voltios según la hora), como lo cuenta el worklet: lo más bajo y lo más alto de cada rato, y calla si no cambia. */
function correr({ mando = () => 2, cable = () => 0, retraso = 0, ms = 4000 }) {
  const sabe = new LoDeVerdad(0);
  const visto = [];
  let dicho = '';
  for (let t = 0; t <= ms; t += PASO) {
    const trozo = Array.from({ length: 33 }, (_, i) => t - PASO + i * PASO / 32).map(x => mando(Math.max(0, x - retraso)) + cable(x));
    const lo = { min: Math.min(...trozo), max: Math.max(...trozo) };
    if (JSON.stringify(lo) !== dicho) sabe.anotar(lo, t);
    dicho = JSON.stringify(lo);
    visto.push({ t, ...(sabe.ver(mando(t), t) ?? { nada: true }) });
  }
  return { visto, sabe };
}
const onda = (hz, v) => (t) => v * Math.sin(2 * Math.PI * hz * t / 1000);
const tras = (visto, t) => visto.filter(x => x.t > t);

describe('lo que de verdad hace un mando con sus cables', () => {
  it('sin cable, o con uno que no da nada, no hay nada que enseñar; tampoco girando el mando deprisa, que llega tarde', () => {
    for (const mando of [() => 2, (t) => 2 + 6 * Math.sin(t / 150), (t) => (t < 1000 ? -5 : 7)]) {
      assert.ok(correr({ mando, retraso: 60 }).visto.every(x => x.nada));
    }
  });

  it('recién encendido el rótulo, con el mando aún llegando, no dice que hay cable', () => {
    assert.ok(correr({ mando: () => 2, cable: (t) => (t < 90 ? -3 : 0) }).visto.every(x => x.nada));
  });

  it('un cable quieto: lo de verdad, clavado, y sin volver a mirar', () => {
    const { visto, sabe } = correr({ cable: () => 1.5 });
    assert.ok(tras(visto, 150).every(x => x.desde === 3.5 && x.hasta === 3.5 && !x.franja));
    assert.equal(sabe.vuelve(4001), null);
  });

  it('despacio es una curva que se mueve, y no parpadea al cruzarse con lo del mando', () => {
    for (const [hz, v] of [[0.1, 1], [0.3, 2], [0.5, 2]]) {
      const cable = onda(hz, v);
      const suyos = tras(correr({ cable, ms: 9000 }).visto, 300);
      assert.ok(suyos.every(x => !x.nada && !x.franja), `${hz} Hz`);
      for (const x of suyos) assert.ok(Math.abs(x.desde - 2 - cable(x.t - PASO / 2)) < 0.05);
    }
  });

  it('deprisa es una franja entre los dos extremos, también con poca cosa y a ritmo de audio', () => {
    for (const [hz, v] of [[3, 2], [6, 0.1], [30, 1], [440, 1.5]]) {
      const suyos = tras(correr({ cable: onda(hz, v) }).visto, 900);
      assert.ok(suyos.every(x => x.franja), `${hz} Hz`);
      for (const x of suyos) assert.ok(Math.abs(x.desde - 2 + v) < 0.03 * v && Math.abs(x.hasta - 2 - v) < 0.03 * v, `${hz} Hz: de ${x.desde} a ${x.hasta}`);
    }
  });

  it('en el límite no va cambiando de una cosa a otra', () => {
    for (const hz of [0.8, 0.95, 1, 1.05, 1.2, 1.5, 2]) {
      const suyos = tras(correr({ cable: onda(hz, 1), ms: 8000 }).visto, 2500);
      const cambios = suyos.filter((x, i) => i && x.franja !== suyos[i - 1].franja).length;
      assert.ok(cambios <= 1, `${hz} Hz: ${cambios} cambios`);
    }
  });

  it('al quitar el cable se va en un segundo, y sin que el worklet diga nada más', () => {
    const { visto, sabe } = correr({ cable: (t) => (t < 2000 ? onda(3, 2)(t) : 0), ms: 5000 });
    assert.ok(tras(visto, 3200).every(x => x.nada));
    assert.ok(visto.some(x => x.t > 2000 && !x.nada));
    assert.equal(sabe.vuelve(5001), null);
  });

  it('si no se sabe, no se enseña nada', () => {
    const { sabe } = correr({ cable: () => 1 });
    for (const lo of [null, { min: null, max: null }]) {
      sabe.anotar(lo, 4100);
      assert.equal(sabe.ver(2, 4100), null);
      assert.equal(sabe.vuelve(4100), null);
      sabe.anotar({ min: 3, max: 3 }, 4200);
      assert.equal(sabe.ver(2, 4200).desde, 3);
    }
  });
});
