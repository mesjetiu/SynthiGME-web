/** El guion que mira los cortes en Android no confunde las dos causas: la salida que Android cierra y el hilo que no llega. */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { clasificar } from '../../capacitor/pruebas/cortes.mjs';

const vacio = (h) => `12-25 ${h}  6874  7110 W chromium: [WARNING:push_pull_fifo.cc:263] PushPullFIFO::PullAndUpdateEarmarkedFrames underflow while pulling (underflowCount=1)`;
const cierre = (h) => `12-25 ${h}  6808  7109 D AAudioStream: setDisconnected setting disconnected, current disconnected: 0, current state: 4`;

describe('cortes del sonido en Android', () => {
  it('un vacío justo detrás de cerrarse la salida es de la ruta', () => {
    assert.deepEqual(clasificar([cierre('20:27:05.543'), vacio('20:27:05.660')]), { cierres: 1, vacios: 1, deRuta: 1, porTiempo: 0 });
  });
  it('un vacío sin cierre, o antes de él, es por falta de tiempo', () => {
    assert.deepEqual(clasificar([vacio('20:27:01.419'), cierre('20:27:05.543'), vacio('20:30:37.528')]), { cierres: 1, vacios: 2, deRuta: 0, porTiempo: 2 });
  });
  it('sin líneas, nada', () => {
    assert.deepEqual(clasificar(['', '--------- beginning of main']), { cierres: 0, vacios: 0, deRuta: 0, porTiempo: 0 });
  });
});
