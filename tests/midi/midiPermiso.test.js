/** A quien acaba de entrar no se le pide permiso de MIDI; a quien ya lo usaba, sigue funcionándole. */
import { describe, it, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { midiAccess } from '../../src/assets/js/midi/midiAccess.js';
import { STORAGE_KEYS } from '../../src/assets/js/utils/constants.js';

describe('midiAccess.initSinPreguntar', () => {
  const nav = Object.getOwnPropertyDescriptor(globalThis, 'navigator'); const ls = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  let pedidos, guardado;
  const montar = permiso => Object.defineProperty(globalThis, 'navigator', { configurable: true, value: {
    requestMIDIAccess: async () => { pedidos++; throw new Error('denegado'); },
    permissions: { query: async () => { if (!permiso) throw new TypeError('midi?'); return { state: permiso }; } } } });
  beforeEach(() => { pedidos = 0; guardado = {}; Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: k => guardado[k] ?? null } }); });
  afterEach(() => { Object.defineProperty(globalThis, 'navigator', nav); ls ? Object.defineProperty(globalThis, 'localStorage', ls) : delete globalThis.localStorage; });
  const conAsignaciones = () => { guardado[STORAGE_KEYS.MIDI_MAPPINGS] = JSON.stringify({ mappings: [{ midiKey: 'x' }] }); };

  it('primera visita: no pide nada, pero MIDI sigue ofreciéndose', async () => { montar('prompt'); assert.equal(await midiAccess.initSinPreguntar(), false); assert.equal(pedidos, 0); assert.equal(midiAccess.supported, true); });
  it('con el permiso dado, entra', async () => { montar('granted'); await midiAccess.initSinPreguntar(); assert.equal(pedidos, 1); });
  it('con asignaciones guardadas, entra aunque el navegador no diga cómo está el permiso', async () => { montar(null); conAsignaciones(); await midiAccess.initSinPreguntar(); assert.equal(pedidos, 1); });
  it('denegado: no insiste', async () => { montar('denied'); conAsignaciones(); await midiAccess.initSinPreguntar(); assert.equal(pedidos, 0); });
});
