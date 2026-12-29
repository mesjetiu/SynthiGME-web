/**
 * El teclado tocado por el programa que suena (sonidoNativo.js): calla con el altavoz, con la llave y con el
 * motor quitado, y al caerse el teclado vuelve a la web.
 */
import { describe, it, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import '../mocks/localStorage.mock.js';

globalThis.window ??= { addEventListener() {}, removeEventListener() {} };
const { SonidoNativo, NIVEL } = await import('../../src/assets/js/sonidoNativo.js');
const { KeyboardModule } = await import('../../src/assets/js/modules/keyboard.js');

let elDocumento;
beforeEach(() => { elDocumento = globalThis.document; globalThis.document = new EventTarget(); });
afterEach(() => { globalThis.document = elDocumento; });

function montar({ posible = true, arranca = async () => true } = {}) {
  const x = { ordenes: [], caidas: [], apagados: 0, engine: { audioCtx: null, muted: false, puedeSonar: true } };
  x.teclado = new KeyboardModule(x.engine, 'x', 'upper');
  x.sonido = new SonidoNativo({
    teclado: x.teclado, engine: x.engine, alCaer: (m) => x.caidas.push(m),
    api: { posible, encender: arranca, apagar: () => x.apagados++, ordenar: (o) => x.ordenes.push(o), alCaer: (f) => { x.caer = f; } }
  });
  /** Lo que se le dice al programa mientras pasa algo. */
  x.dice = (f) => { const n = x.ordenes.length; f(); return x.ordenes.slice(n); };
  return x;
}
const avisa = (que) => document.dispatchEvent(new Event(que));

describe('El programa calla cuando calla el Synthi', () => {
  const formas = {
    'el altavoz': ['synth:muteChanged', (e, callado) => { e.muted = callado; }],
    'la llave': ['synth:encendidoChange', (e, callado) => { e.puedeSonar = !callado; }],
    'el motor quitado': ['synth:dspChanged', (e, callado) => { e.puedeSonar = !callado; }]
  };
  for (const [que, [aviso, poner]] of Object.entries(formas)) {
    it(`con ${que}, y al volver, el nivel de fábrica`, async () => {
      const x = montar();
      assert.equal(await x.sonido.encender(), true);
      assert.deepEqual(x.ordenes, [`nivel ${NIVEL}`]);
      assert.deepEqual(x.dice(() => { poner(x.engine, true); avisa(aviso); avisa(aviso); }), ['nivel 0']);
      assert.deepEqual(x.dice(() => { poner(x.engine, false); avisa(aviso); }), [`nivel ${NIVEL}`]);
    });
  }

  it('si ya estaba callado, se enciende callado; y con dos motivos, hasta que se van los dos', async () => {
    const x = montar();
    Object.assign(x.engine, { muted: true, puedeSonar: false });
    await x.sonido.encender();
    assert.deepEqual(x.ordenes, ['nivel 0']);
    assert.deepEqual(x.dice(() => { x.engine.puedeSonar = true; avisa('synth:encendidoChange'); }), []);
    assert.deepEqual(x.dice(() => { x.engine.muted = false; avisa('synth:muteChanged'); }), [`nivel ${NIVEL}`]);
  });

  it('y si nadie avisa, se mira antes de cada nota', async () => {
    const x = montar();
    await x.sonido.encender();
    x.engine.muted = true;
    assert.deepEqual(x.dice(() => x.teclado.noteOn(60, 100)), ['nivel 0', 'nota 60 100']);
  });

  it('el nivel es el de fábrica del programa', () => {
    const motor = readFileSync(new URL('../../nativo/motor.h', import.meta.url), 'utf8');
    assert.equal(Number(/\bnivel_ = ([\d.]+)f/.exec(motor)?.[1]), NIVEL);
  });
});

describe('Encender, apagar y caerse', () => {
  it('sin programa, nada; apagado, nadie le habla', async () => {
    const x = montar({ posible: false });
    assert.equal(await x.sonido.encender(), false);
    x.sonido.apagar();
    const y = montar();
    avisa('synth:muteChanged');
    y.teclado.noteOn(60, 100);
    assert.deepEqual([x.ordenes, x.apagados, y.ordenes], [[], 0, []]);
  });

  it('apagar suelta lo pulsado antes de pararlo, y las notas vuelven a la web', async () => {
    const x = montar();
    await x.sonido.encender();
    x.teclado.noteOn(60, 100);
    assert.deepEqual(x.dice(() => x.sonido.apagar()), ['fuera 60']);
    assert.deepEqual([x.apagados, x.sonido.activo, x.caidas], [1, false, []]);
    assert.deepEqual(x.dice(() => { x.teclado.noteOn(62, 100); avisa('synth:muteChanged'); }), []);
  });

  it('al caerse lo dice, el teclado vuelve a la web, y se puede volver a encender', async () => {
    const x = montar();
    await x.sonido.encender();
    x.teclado.noteOn(60, 100);
    x.caer('se ha ido la tarjeta');
    assert.deepEqual([x.caidas, x.sonido.activo, x.teclado._teclas.size], [['se ha ido la tarjeta'], false, 0]);
    assert.deepEqual(x.dice(() => x.teclado.noteOn(62, 100)), []);
    await x.sonido.encender();
    assert.deepEqual(x.ordenes.slice(-1), [`nivel ${NIVEL}`]);
  });

  it('si no arranca, o se apaga mientras arranca, no se desvía nada', async () => {
    const x = montar({ arranca: async () => false });
    assert.equal(await x.sonido.encender(), false);
    let listo;
    const y = montar({ arranca: () => new Promise(r => { listo = r; }) });
    const encendido = y.sonido.encender();
    y.sonido.apagar();
    listo(true);
    assert.equal(await encendido, false);
    for (const { teclado, ordenes, sonido } of [x, y]) {
      teclado.noteOn(60, 100);
      assert.deepEqual([ordenes, sonido.activo], [[], false]);
    }
  });
});
