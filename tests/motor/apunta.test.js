/**
 * El formato de las órdenes del motor (motor/apunta/LEEME.md): se lee, y lo que está fuera de la lista da error.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { leer } from '../../motor/apunta/formato.js';

const BUENA = ['motor 1 48000 10', '@ 0', 'd 1 f32 AACAPwAAAEA=', 'n 1 GainNode', 'v 1 channelCount 1', 'p 1.gain 0.5',
  'n 2 worklet keyboard 0 1 3 circuito.r.0=1e-7 circuito.r.1=-0 nombre="a\\u0020b"', '+ 2 0 1 0', '+ 1 0 0 0', '+ 1 0 1.gain',
  '@ 8', 'e 1.gain setTargetAtTime 0 0.02 0.01', 'm 2 type="noteOn" note=60 curva=#1', '- 2 0 1 0'];

test('una grabación se lee entera: tandas, opciones con sus ramas, números exactos y datos aparte', () => {
  const { tandas, sampleRate } = leer(BUENA.join('\n')), ordenes = tandas.flatMap(t => t.ordenes);
  assert.equal(sampleRate, 48000);
  assert.deepEqual(tandas.map(t => t.bloque), [0, 8]);
  assert.deepEqual(ordenes.find(o => o.pieza === 'worklet').opciones, { circuito: { r: [1e-7, -0] }, nombre: 'a b' });
  assert.deepEqual(ordenes.find(o => o.que === 'm').mensaje, { type: 'noteOn', note: 60, curva: new Float32Array([1, 2]) });
});

for (const [que, linea] of Object.entries({
  'una pieza': 'n 3 ConvolverNode', 'una cita': 'e 1.gain linearRampToValueAtTime 0 1', 'una propiedad': 'v 1 loop true',
  'una orden': 'z 1', 'un valor que no se sabe decir': 'm 2 type=?Blob', 'un nodo que no ha nacido': '+ 9 0 1 0', 'la hora hacia atrás': '@ 3' }))
  test(`${que} fuera de la lista da error`, () => assert.throws(() => leer([...BUENA, linea].join('\n')), /línea 15/));
