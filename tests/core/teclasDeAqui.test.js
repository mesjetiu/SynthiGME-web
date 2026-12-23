/**
 * Quién tiene cada tecla (core/teclasDeAqui.js): baja con la primera mano, sube
 * con la última, y una mano que desaparece suelta las suyas.
 */
import { before, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';

const oyentes = {};
globalThis.document = { addEventListener: (tipo, fn) => { oyentes[tipo] = fn; } };
const { alCambiarTecla, soltarMano, teclasBajadas } = await import('../../src/assets/js/core/teclasDeAqui.js');

let dicho = [];
before(() => alCambiarTecla((clave, velocidad) => dicho.push([clave, velocidad])));
beforeEach(() => { for (const m of ['midi', 'dedo', 'retenida']) soltarMano(m); dicho = []; });

const tecla = (type, note, mano, velocity = 90, lado = 'upper') =>
  oyentes['synth:keyboardMIDI']({ detail: { keyboardId: `keyboard-${lado}`, type, note, velocity, mano } });

describe('teclasDeAqui', () => {
  it('dos dedos en la misma tecla: suena hasta que se levanta el último', () => {
    tecla('noteon', 60, 'dedo/1');
    tecla('noteon', 60, 'dedo/2', 20);
    tecla('noteoff', 60, 'dedo/1');
    assert.deepEqual(dicho, [['tecla/upper/60', 90]]);
    tecla('noteoff', 60, 'dedo/2');
    assert.deepEqual(dicho.at(-1), ['tecla/upper/60', 0]);
  });

  it('quien no la tiene no la suelta, y la misma nota del otro teclado es otra tecla', () => {
    tecla('noteon', 60, 'dedo/1');
    tecla('noteoff', 60, 'midi/x/0');
    tecla('noteon', 60, 'dedo/2', 90, 'lower');
    assert.deepEqual(teclasBajadas(), ['tecla/upper/60', 'tecla/lower/60']);
  });

  it('un MIDI que se desenchufa suelta las suyas, y no las del que se llama parecido', () => {
    tecla('noteon', 60, 'midi/apa/0');
    tecla('noteon', 62, 'midi/apa/3');
    tecla('noteon', 64, 'midi/aparato/0');
    tecla('noteon', 60, 'dedo/1');
    oyentes['midi:desconectado']({ detail: { deviceId: 'apa' } });
    assert.deepEqual(teclasBajadas(), ['tecla/upper/60', 'tecla/upper/64']);
  });

  it('«soltartodo», de un canal o de todos; velocidad 0 es soltar; lo demás del canal no cuenta', () => {
    tecla('noteon', 60, 'midi/a/0');
    tecla('noteon', 62, 'midi/a/1');
    tecla('noteon', 64, 'midi/a/1');
    tecla('noteon', 64, 'midi/a/1', 0);
    tecla('cc', 65, 'midi/a/1');
    oyentes['synth:keyboardMIDI']({ detail: { type: 'soltartodo', mano: 'midi/a/0' } });
    assert.deepEqual(teclasBajadas(), ['tecla/upper/62']);
    oyentes['synth:keyboardMIDI']({ detail: { type: 'soltartodo', mano: 'midi' } });
    assert.deepEqual(teclasBajadas(), []);
  });
});
