/**
 * El teclado desviado al programa que suena (modules/keyboard.js, desviar), contra el worklet de verdad: suena
 * uno o el otro, nunca los dos, y no queda ninguna nota pegada. Y sin desvío, el worklet recibe lo de siempre.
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
    nodo.recibido = [];
    nodo.port.postMessage = (data) => { nodo.recibido.push(data); nodo.procesador.port.onmessage({ data }); };
    return nodo;
  }
};
const { KeyboardModule } = await import('../../src/assets/js/modules/keyboard.js');

function teclado({ audio = true } = {}) {
  const kb = new KeyboardModule({ audioCtx: audio ? createMockAudioContext() : null }, 'x', 'upper');
  if (audio) kb.start();
  const ordenes = [];
  return { kb, ordenes, mandar: (o) => ordenes.push(o) };
}
/** Lo que tiene el worklet: teclas pulsadas y altura. */
const web = ({ workletNode: { procesador: p } }) => [[...p._keysPressed].sort(), p._currentPitch];
const desde = (kb, f) => { const n = kb.workletNode.recibido.length; f(); return kb.workletNode.recibido.slice(n); };

describe('Sin desvío, el worklet recibe exactamente lo de siempre', () => {
  it('al nacer, al tocar, con la sala, al dormir y al despertar', () => {
    const { kb } = teclado();
    kb.noteOn(60, 100);
    kb.noteOn(64, 90);
    kb.noteOn(20, 90);
    kb.noteOff(60);
    kb.noteOff(64);
    kb.noteOff(64);
    kb.noteOn(62, 80, { ajena: true });
    kb.noteOff(62, { ajena: true });
    kb.setDormant(true);
    kb.setDormant(false);
    kb.desviar(null);
    const mandos = [
      { type: 'setPitchSpread', value: 9 }, { type: 'setVelocityLevel', value: 0 },
      { type: 'setGateLevel', value: 0 }, { type: 'setRetrigger', value: 0 }
    ];
    assert.deepEqual(kb.workletNode.recibido, [
      ...mandos, { type: 'setMemoria', teclas: [], nota: null, velocidad: 0 },
      { type: 'noteOn', note: 60, velocity: 100 },
      { type: 'noteOn', note: 64, velocity: 90 },
      { type: 'noteOff', note: 60 },
      { type: 'noteOff', note: 64 },
      { type: 'noteOff', note: 64 },
      { type: 'noteOn', note: 62, velocity: 80 },
      { type: 'noteOff', note: 62 },
      { type: 'setMemoria', teclas: [], nota: 64, velocidad: 100 },
      { type: 'setDormant', dormant: true },
      { type: 'setDormant', dormant: false },
      ...mandos, { type: 'setMemoria', teclas: [], nota: 64, velocidad: 100 }
    ]);
  });
});

describe('Desviado', () => {
  it('las notas van al programa, y al worklet ninguna', () => {
    const { kb, ordenes, mandar } = teclado();
    kb.desviar(mandar);
    assert.deepEqual(desde(kb, () => {
      kb.noteOn(60, 100);
      kb.noteOn(20, 100);
      kb.noteOn(64, 90, { ajena: true });
      kb.noteOff(60);
      kb.noteOff(64);
    }), []);
    assert.deepEqual(ordenes, ['nota 60 100', 'nota 64 90', 'fuera 60', 'fuera 64']);
    assert.equal(kb.retenida, '64/100', 'la cuenta de la sala sigue igual');
  });

  it('y también sin audio en la página', () => {
    const { kb, ordenes, mandar } = teclado({ audio: false });
    kb.desviar(mandar);
    kb.noteOn(60, 100);
    kb.noteOff(60);
    assert.deepEqual(ordenes, ['nota 60 100', 'fuera 60']);
  });

  it('la memoria va vacía: ni al nacer los nodos ni al despertar suena la web a la vez', () => {
    const { kb, mandar } = teclado({ audio: false });
    kb.desviar(mandar);
    kb.noteOn(60, 100);
    kb.getAudioCtx = () => ctx;
    const ctx = createMockAudioContext();
    kb.start();
    assert.deepEqual(web(kb), [[], 60]);
    kb.setDormant(true);
    kb.setDormant(false);
    assert.deepEqual(web(kb), [[], 60]);
  });

  it('encender con teclas pulsadas las suelta en la web, sin mover la altura, y no pasan al programa', () => {
    const { kb, ordenes, mandar } = teclado();
    for (const n of [64, 60, 67]) kb.noteOn(n, 100);
    kb.desviar(mandar);
    assert.deepEqual(web(kb), [[], 67]);
    kb.noteOff(64);
    assert.deepEqual(ordenes, []);
    kb.noteOn(64, 100);
    kb.noteOff(64);
    assert.deepEqual(ordenes, ['nota 64 100', 'fuera 64']);
  });

  it('apagar o caerse a media nota la suelta en el programa; la web, con la altura y sin disparo', () => {
    const { kb, ordenes, mandar } = teclado();
    kb.desviar(mandar);
    kb.noteOn(60, 100);
    kb.noteOn(64, 100);
    kb.desviar(null);
    assert.deepEqual(ordenes.slice(2), ['fuera 60', 'fuera 64']);
    assert.deepEqual(web(kb), [[], 64]);
    // Las teclas se sueltan ahora, y no hacen nada
    kb.noteOff(64);
    kb.noteOff(60);
    assert.deepEqual([web(kb), ordenes.length, kb.retenida], [[[], 64], 4, '64/100']);
    kb.noteOn(62, 100);
    assert.deepEqual(web(kb), [[62], 62], 'y se vuelve a tocar en la web');
  });

  it('toque lo que se toque y se cambie cuando se cambie, suena uno solo y al final nada', () => {
    for (let s = 1; s <= 30; s++) {
      const azar = azarDe(s);
      const { kb } = teclado();
      const programa = new Set();
      const mandar = (o) => { const [que, nota] = o.split(' '); if (que === 'nota') programa.add(+nota); else assert.ok(programa.delete(+nota), o); };
      let desviado = false;
      for (let i = 0; i < 80; i++) {
        const nota = 58 + Math.floor(azar() * 6), que = azar();
        if (que < 0.1) kb.desviar((desviado = !desviado) ? mandar : null);
        else if (que < 0.55) kb.noteOn(nota, 100);
        else kb.noteOff(nota);
        assert.deepEqual(desviado ? web(kb)[0] : [...programa], [], `semilla ${s}, paso ${i}`);
        if (!desviado) assert.deepEqual(web(kb), [[...kb._teclas].sort(), kb._nota], `semilla ${s}, paso ${i}`);
      }
      for (let n = 58; n < 64; n++) kb.noteOff(n);
      assert.deepEqual([web(kb)[0], [...programa]], [[], []]);
    }
  });
});
