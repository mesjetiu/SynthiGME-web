/** Las entradas del multicanal: lo que llega a trozos sale seguido, y sin retraso de más. */
import { describe, it, before } from 'node:test';
import assert from 'node:assert/strict';

let Entradas;
before(async () => {
  globalThis.AudioWorkletProcessor = class {
    constructor() { this.port = { dichos: [], postMessage(m) { this.dichos.push(m); } }; }
  };
  globalThis.registerProcessor = (_, clase) => { Entradas = clase; };
  await import('../../src/assets/js/worklets/entradasMulticanal.worklet.js');
});

/** Llegan trozos de 512 y el contexto pide de 512 en 512, como en la aplicación. */
function enMarcha(bloque = 128) {
  const nodo = new Entradas({ processorOptions: { canales: 2, tiron: 512 } });
  const puerto = {};
  nodo.port.onmessage({ data: { puerto } });
  let n = 0;
  const sale = [[], []];
  globalThis.currentFrame = 0;
  return {
    sale,
    llega(veces = 1) {
      for (; veces; veces--) {
        const trozo = new Float32Array(1024);
        for (let i = 0; i < 512; i++) { trozo[2 * i] = ++n; trozo[2 * i + 1] = -n; }
        puerto.onmessage({ data: trozo });
      }
    },
    /** Nadie usa las entradas: el contexto sigue, pero no pasa por aquí. */
    sinPin(veces) { globalThis.currentFrame += 512 * veces; },
    pide(veces = 1) {
      for (let b = 0; b < 512 / bloque * veces; b++) {
        const salida = [new Float32Array(bloque), new Float32Array(bloque)];
        nodo.process([], [salida]);
        globalThis.currentFrame += bloque;
        salida.forEach((s, c) => sale[c].push(...s));
      }
    },
    estado() { nodo.port.onmessage({ data: 'estado' }); return nodo.port.dichos.at(-1); }
  };
}
const saltos = (canal) => canal.slice(canal.findIndex(Boolean)).filter((x, i, s) => i && x !== s[i - 1] + 1).length;

describe('Entradas del multicanal', () => {
  it('seguidas y cada canal en su sitio, llegue antes el trozo o quien lo pide', () => {
    const e = enMarcha();
    for (let i = 0; i < 200; i++) { if (i % 3) { e.llega(); e.pide(); } else { e.pide(); e.llega(); } }
    assert.equal(saltos(e.sale[0]), 0);
    assert.ok(e.sale[1].every((x, i) => x + e.sale[0][i] === 0));
    assert.equal(e.estado().faltas, 0);
  });

  for (const bloque of [256, 512]) {
    it(`con bloques de ${bloque}: seguidas, sin faltas, y tras un parón se quita el retraso`, () => {
      const e = enMarcha(bloque);
      for (let i = 0; i < 200; i++) { if (i % 3) { e.llega(); e.pide(); } else { e.pide(); e.llega(); } }
      assert.equal(saltos(e.sale[0]), 0);
      assert.equal(e.estado().faltas, 0);
      const antes = e.estado().hay;
      e.llega(6);
      for (let i = 0; i < 300; i++) { e.llega(); e.pide(); }
      assert.ok(e.estado().hay <= antes + 512, `quedan ${e.estado().hay}, y había ${antes}`);
      assert.equal(e.estado().faltas, 0);
    });
  }

  it('tras un parón del contexto, el retraso que quedó se quita', () => {
    const e = enMarcha();
    for (let i = 0; i < 20; i++) { e.llega(); e.pide(); }
    const antes = e.estado().hay;
    e.llega(15);
    for (let i = 0; i < 300; i++) { e.llega(); e.pide(); }
    assert.ok(e.estado().hay <= antes + 512, `${antes} → ${e.estado().hay}`);
  });

  it('al poner un pin tras un rato sin ninguno, empieza sin retraso', () => {
    const e = enMarcha();
    for (let i = 0; i < 20; i++) { e.llega(); e.pide(); }
    const antes = e.estado().hay;
    e.llega(15);
    e.sinPin(15);
    e.pide();
    assert.ok(e.estado().hay <= antes + 512, `${antes} → ${e.estado().hay}`);
  });

  it('si no llega nada calla, y al volver sigue', () => {
    const e = enMarcha();
    for (let i = 0; i < 20; i++) { e.llega(); e.pide(); }
    e.pide(20);
    assert.equal(e.sale[0].at(-1), 0);
    for (let i = 0; i < 20; i++) { e.llega(); e.pide(); }
    assert.ok(e.sale[0].at(-1) > 0);
  });
});
