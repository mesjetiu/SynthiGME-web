// Las tomas de la matriz solo cuelgan del worklet mientras tienen un pin: lo demás son ganancias que el navegador recorre para nada
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { crearToma, ocuparToma, soltarToma } from '../../src/assets/js/utils/tomas.js';

const hacer = () => {
  const cables = [];
  const ctx = { createGain: () => ({ gain: { value: 0 }, connect: (...a) => cables.push(a), disconnect: (...a) => cables.splice(cables.findIndex(c => c.every((x, i) => x === a[i])), 1) }) };
  const worklet = {};
  return { cables, worklet, toma: crearToma(ctx, worklet, 3) };
};

describe('tomas de la matriz', () => {
  it('nace suelta y vale 1', () => {
    const { cables, toma } = hacer();
    assert.equal(toma.gain.value, 1);
    assert.equal(cables.length, 0);
  });
  it('se une a su entrada con el primer pin, una sola vez, y se suelta con el último', () => {
    const { cables, worklet, toma } = hacer();
    ocuparToma(toma); ocuparToma(toma);
    assert.deepEqual(cables, [[worklet, 0, 3]]);
    soltarToma(toma);
    assert.equal(cables.length, 1);
    soltarToma(toma);
    assert.equal(cables.length, 0);
    soltarToma(toma); ocuparToma(toma);
    assert.equal(cables.length, 1, 'soltar de más no descuenta');
  });
  it('lo que no es una toma, ni caso', () => {
    ocuparToma({}); soltarToma(undefined); ocuparToma(null);
  });
});

describe('para el worklet, una toma suelta es lo mismo que una a ceros', () => {
  for (const [fichero, entradas, salidas] of [['sequencer', 8, [14]], ['envelopeShaper', 8, [1, 1]]]) {
    it(fichero, async () => {
      const { clasesDe, azarFijo } = await import('../mocks/motorDeAudio.js');
      globalThis.AudioWorkletProcessor = class { port = { postMessage() {}, addEventListener() {}, start() {} }; };
      const config = await import('../../src/assets/js/configs/index.js');
      const e = config.envelopeShaperConfig;
      const [Clase] = Object.values(await clasesDe(new URL(`../../src/assets/js/worklets/${fichero}.worklet.js`, import.meta.url).pathname));
      const correr = (entra) => {
        azarFijo(7);
        const p = new Clase({ processorOptions: fichero === 'sequencer' ? {} : { circuito: e.circuito, logBase: e.signalLevelCurve.logBase, ramps: e.ramps } });
        const todo = [];
        for (let b = 0; b < 400; b++) {
          const sale = salidas.map(n => Array.from({ length: n }, () => new Float32Array(128)));
          p.process(Array.from({ length: entradas }, () => entra()), sale, {});
          for (const s of sale) for (const c of s) todo.push(...c);
        }
        return todo;
      };
      assert.deepEqual(correr(() => []), correr(() => [new Float32Array(128)]));
    });
  }
});
