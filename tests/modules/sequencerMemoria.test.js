/**
 * La grabación del secuenciador, leída y escrita desde fuera del worklet: es lo
 * que guardan los patches. Con el módulo y el worklet de verdad.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import '../mocks/localStorage.mock.js';
globalThis.window ??= { addEventListener() {}, removeEventListener() {} };
const { secuenciador, ENTRADA } = await import('../mocks/secuenciador.mock.js');

const A = 2; // canal de salida de la tensión A
/** Graba una tensión por paso en A y B, desde el paso 1. */
function grabar(s, voltios) {
  s.sec.setKnob('voltageA', 10);
  s.sec.setSwitch('abKey1', true);
  s.sec.pressButton('runForward');
  for (const v of voltios) { s.poner(ENTRADA.ace, v); s.bloques(); s.pulso(); }
  s.sec.pressButton('stop');
  s.sec.setSwitch('abKey1', false);
  return s.entregar();
}
const delWorklet = (s) => s.sec.workletNode.procesador._eventMemory;
const pasoA = (s, n) => Math.round(delWorklet(s)[n * 8] / 255 * 70) / 10;

describe('SequencerModule: la memoria desde fuera', () => {
  it('lo que se graba se puede leer, y avisa de que hay algo que guardar', () => {
    const s = secuenciador();
    let avisos = 0;
    s.sec.onGrabado = () => avisos++;
    assert.equal(s.sec.getMemoria(), '');
    grabar(s, [1, 2, 3]);
    assert.equal(avisos, 3);
    assert.deepEqual(s.sec._memoria.datos, delWorklet(s));
    assert.notEqual(s.sec.getMemoria(), '');
  });

  it('en otro Synthi suena lo mismo, aunque al cargarla no hubiera audio', () => {
    const memoria = grabar(secuenciador(), [1, 2, 3]).sec.getMemoria();
    const otro = secuenciador({ audio: false });
    assert.equal(otro.sec.setMemoria(memoria), true);
    assert.equal(otro.sec.getMemoria(), memoria, 'y sin audio también se guarda');
    otro.sec.setKnob('voltageA', 10);
    otro.arrancar();
    otro.sec.pressButton('runForward');
    const oido = [1, 2, 3].map(() => Math.round(otro.pulso().sale(A) * 10) / 10);
    assert.deepEqual(oido, [1, 2, 3]);
  });

  it('cargar otra en marcha no mueve el contador, y el paso en que está cambia ya', () => {
    const memoria = grabar(secuenciador(), [5, 5]).sec.getMemoria();
    const s = secuenciador();
    grabar(s, [1, 1]);
    assert.ok(Math.abs(s.bloques().sale(A) - 1) < 0.05);
    s.sec.setMemoria(memoria);
    assert.ok(Math.abs(s.bloques().sale(A) - 5) < 0.05);
    assert.equal(s.sec.workletNode.procesador._counter, 2);
  });

  it('a cero tras Master Reset, o en Test, cargar una memoria no cambia las salidas', () => {
    const memoria = grabar(secuenciador(), [5, 5]).sec.getMemoria();
    const s = secuenciador();
    s.sec.setKnob('voltageA', 10);
    s.sec.pressButton('masterReset');
    s.sec.setMemoria(memoria);
    assert.equal(s.bloques().sale(A), 0);
    s.sec.pressButton('testOP');
    s.sec.setMemoria('');
    assert.equal(s.bloques().sale(A), 7);
  });

  it('lo grabado justo antes de cargar otra no se cuela en ella; en otro trozo, sí cuenta', () => {
    const s = secuenciador();
    s.sec.setKnob('voltageA', 10);
    s.sec.setSwitch('abKey1', true);
    s.sec.pressButton('runForward');
    s.poner(ENTRADA.ace, 3);
    s.pulso();              // graba el paso 1, y el aviso va de camino
    s.sec.setMemoria('');   // entretanto, otro patch
    s.entregar();
    assert.equal(s.sec.getMemoria(), '');
    assert.deepEqual(s.sec._memoria.datos, delWorklet(s));
    s.pulso();              // paso 2, de camino
    s.sec.setBloque(5, ''); // otro trozo cambia desde la sala
    s.entregar();
    assert.equal(pasoA(s, 2), 3);
    assert.deepEqual(s.sec._memoria.datos, delWorklet(s));
  });

  it('al quitar el pin se graba 0, no lo último que hubo', () => {
    const p = secuenciador().sec.workletNode.procesador;
    const salidas = [Array.from({ length: 13 }, () => new Float32Array(128))];
    p.process(Array.from({ length: 8 }, () => [new Float32Array(128).fill(3 / 4)]), salidas);
    assert.equal(p._lastInputACE, 3);
    p.process(Array.from({ length: 8 }, () => []), salidas);
    assert.deepEqual([p._lastInputACE, p._lastInputBDF, p._lastInputKey], [0, 0, 0]);
  });

  it('una estropeada no toca nada', () => {
    const s = grabar(secuenciador(), [4]);
    const antes = s.sec.getMemoria();
    assert.equal(s.sec.setMemoria('???'), false);
    assert.equal(s.sec.setBloque(0, 'AAAA'), false);
    assert.equal(s.sec.getMemoria(), antes);
  });
});
