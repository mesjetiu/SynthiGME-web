/**
 * La nota que retiene el teclado al soltar (modules/keyboard.js), contra el
 * worklet de verdad: el módulo lleva la misma cuenta que él, y varios aparatos
 * que ven las teclas en distinto orden acaban con la misma altura.
 */
import { describe, it, before } from 'node:test';
import assert from 'node:assert/strict';
import '../mocks/localStorage.mock.js';
import { createMockAudioContext, createMockAudioWorkletNode } from '../mocks/audioContext.mock.js';
import { azarDe } from '../mocks/salaEnMemoria.mock.js';

globalThis.window ??= { addEventListener() {}, removeEventListener() {} };
let Procesador;
before(async () => {
  globalThis.sampleRate = 48000;
  globalThis.AudioWorkletProcessor ??= class { constructor() { this.port = { onmessage: null, postMessage() {} }; } };
  globalThis.registerProcessor = (_, clase) => { Procesador = clase; };
  await import('../../src/assets/js/worklets/keyboard.worklet.js');
});
globalThis.AudioWorkletNode = class {
  constructor(_, nombre, opciones) {
    const nodo = createMockAudioWorkletNode(nombre, opciones);
    nodo.procesador = new Procesador(opciones);
    nodo.port.postMessage = (data) => nodo.procesador.port.onmessage({ data });
    return nodo;
  }
};
const { KeyboardModule } = await import('../../src/assets/js/modules/keyboard.js');

function teclado({ audio = true } = {}) {
  const kb = new KeyboardModule({ audioCtx: audio ? createMockAudioContext() : null }, 'x', 'upper');
  kb.setVelocityLevel(5);
  kb.setGateLevel(5);
  if (audio) kb.start();
  return kb;
}
/** Altura, velocidad y gate que salen del worklet. */
function suena(kb) {
  const canales = [0, 1, 2].map(() => new Float32Array(128));
  for (let i = 0; i < 3; i++) kb.workletNode.procesador.process([], [canales]);
  return canales.map(c => c[0]);
}
const interno = ({ workletNode: { procesador: p } }) => ({ nota: p._currentPitch, velocidad: p._currentVelocity, teclas: [...p._keysPressed].sort() });

describe('KeyboardModule: la nota retenida', () => {
  it('el módulo lleva la misma cuenta que el worklet, toque lo que se toque', () => {
    for (let s = 1; s <= 30; s++) {
      const azar = azarDe(s);
      const kb = teclado();
      kb.setRetrigger(s % 2);
      for (let i = 0; i < 80; i++) {
        const nota = 58 + Math.floor(azar() * 6);
        if (azar() < 0.5) kb.noteOn(nota, 1 + Math.floor(azar() * 127)); else kb.noteOff(nota);
        assert.deepEqual(interno(kb), { nota: kb._nota, velocidad: kb._velocidad, teclas: [...kb._teclas].sort() }, `semilla ${s}, paso ${i}`);
        if (kb._nota !== null) assert.equal(kb.retenida, `${kb._nota}/${kb._velocidad}`);
      }
    }
  });

  it('y sigue siendo la misma si el Retrigger se cambia con el teclado dormido', () => {
    const kb = teclado();
    kb.setDormant(true);
    kb.setRetrigger(1);
    kb.noteOn(48, 10);
    kb.noteOn(60, 127);
    kb.setDormant(false);
    assert.equal(kb._velocidad, 127);
    assert.equal(interno(kb).velocidad, 127);
  });

  it('una nota que no cae en ninguna de las 61 teclas no hace nada', () => {
    const kb = teclado();
    kb.noteOn(48, 127);
    for (const fuera of [35, 97]) { kb.noteOn(fuera, 1); kb.noteOff(fuera); }
    assert.deepEqual(suena(kb), [0.25, 1.25, 1.25]);
    assert.equal(kb.retenida, '48/127');
  });

  it('al soltar queda la nota, y sin haber tocado nada no hay ninguna', () => {
    const kb = teclado();
    assert.equal(kb.retenida, '-');
    kb.noteOn(48, 127);
    kb.noteOff(48);
    assert.equal(kb.retenida, '48/127');
    assert.deepEqual(suena(kb), [0.25, 1.25, 0]);
  });

  it('la que fija otro aparato cambia la altura sin atacar; volver a «ninguna», también', () => {
    const kb = teclado();
    kb.noteOn(40, 10);
    kb.noteOff(40);
    kb.ponerRetenida('48/127');
    assert.deepEqual(suena(kb), [0.25, 1.25, 0]);
    kb.ponerRetenida('-');
    assert.deepEqual(suena(kb), [0, 0, 0]);
  });

  it('con una tecla pulsada no se nota: espera a que se suelte todo', () => {
    const kb = teclado();
    kb.noteOn(48, 127, { ajena: true });
    kb.ponerRetenida('36/0');
    assert.deepEqual(suena(kb), [0.25, 1.25, 1.25]);
    kb.noteOff(48, { ajena: true });
    assert.deepEqual(suena(kb), [0, -1.25, 0]);
  });

  it('lo que toca otro no cuenta como dicho aquí', () => {
    const kb = teclado();
    kb.noteOn(70, 50, { ajena: true });
    assert.equal(kb.retenida, '-');
    kb.noteOn(60, 50);
    assert.equal(kb.retenida, '70/50', 'al tocar yo, la que manda, que es la más aguda');
  });

  it('si el audio arranca después, sale con la nota y las teclas que ya había', () => {
    const kb = teclado({ audio: false });
    kb.noteOn(48, 127);
    assert.equal(kb.retenida, '48/127');
    kb.engine.audioCtx = createMockAudioContext();
    kb.start();
    assert.deepEqual(suena(kb), [0.25, 1.25, 1.25]);
    kb.noteOff(48);
    assert.deepEqual(suena(kb), [0.25, 1.25, 0]);
  });
});
