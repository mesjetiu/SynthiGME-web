/** Ninguna fila ni columna del Synthi se queda sin conectar: un pin rechazado sería un módulo mudo. */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { synthiQueSuena } from '../mocks/motorDeAudio.js';
import { handlePanel5AudioToggle, handlePanel6ControlToggle } from '../../src/assets/js/panelRouting.js';

/** Los que el motor de pruebas no monta: entran y salen del ordenador. */
const DE_FUERA = new Set(['inputAmp', 'treatmentReturn', 'treatmentSendInput']);

describe('Todas las filas y columnas se conectan', () => {
  for (const [matriz, que, conectar] of [['audio', '_panel3Routing', handlePanel5AudioToggle], ['control', '_panel6Routing', handlePanel6ControlToggle]]) {
    it(matriz, async () => {
      const { app } = await synthiQueSuena();
      const { sourceMap, destMap } = app[que];
      const de = (mapa) => [...mapa].filter(([, x]) => !DE_FUERA.has(x.kind));
      const filas = de(sourceMap), columnas = de(destMap);
      assert.ok(filas.length > 40 && columnas.length > 40);
      const mudos = [];
      const callar = console.log; console.log = () => {};
      for (const [r, x] of filas) if (!await conectar(r, columnas[0][0], true, null, app)) mudos.push(x);
      for (const [c, x] of columnas) if (!await conectar(filas[0][0], c, true, null, app)) mudos.push(x);
      console.log = callar;
      assert.deepEqual(mudos, []);
    });
  }
});
