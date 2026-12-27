// Los pines van derechos a su entrada del worklet: una ganancia a 1 por toma era trabajo para nada en cada bloque
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { Toma, enchufar } from '../../src/assets/js/utils/tomas.js';

describe('tomas de la matriz', () => {
  const pin = () => { const cables = []; return { cables, connect: (...a) => cables.push(a) }; };
  it('una toma lleva el pin a su entrada del worklet, sin nada en medio', () => {
    const worklet = {}, p = pin();
    enchufar(p, new Toma(worklet, 3));
    assert.deepEqual(p.cables, [[worklet, 0, 3]]);
  });
  it('lo que no es una toma se une como siempre', () => {
    const nodo = {}, p = pin();
    enchufar(p, nodo);
    assert.deepEqual(p.cables, [[nodo]]);
  });
});

describe('para el worklet, una toma sin pin es lo mismo que una a ceros', () => {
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
