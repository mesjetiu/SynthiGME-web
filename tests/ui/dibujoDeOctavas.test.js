/**
 * El dibujo del banco de octavas no está hecho a ojo: lo que dicen sus cuentas, y lo que se pinta (los puntos del SVG, vueltos a
 * decibelios), es lo que dejan pasar los filtros del módulo de verdad con los mandos así.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import '../mocks/localStorage.mock.js';
import { Contexto, FS } from '../mocks/motorDeAudio.js';
import { OctaveFilterBankModule } from '../../src/assets/js/modules/octaveFilterBank.js';
import { bancoDeOctavas } from '../../src/assets/js/utils/bancoD100.js';

/** Posturas de los ocho mandos: todos, uno, salteados (donde las fases se quitan), de lado y a voleo. */
const POSTURAS = {
  'todos a tope': Array(8).fill(10),
  'todos a 5': Array(8).fill(5),
  'solo el de 500': [0, 0, 0, 10, 0, 0, 0, 0],
  'uno sí y otro no': [10, 0, 10, 0, 10, 0, 10, 0],
  'los dos extremos': [10, 0, 0, 0, 0, 0, 0, 10],
  'en cuesta': [10, 9, 8, 7, 6, 5, 4, 3],
  'a voleo': [3.2, 8.8, 0.7, 6.1, 9.4, 0, 7.7, 5.3]
};
/** De 30 a 16.000 Hz, a un doceavo de octava. */
const HERCIOS = Array.from({ length: 109 }, (_, i) => 30 * 2 ** (i / 12 * (Math.log2(16000 / 30) / 9)));

/** Lo que responde el módulo a un golpe flojo, un segundo: la salida entera y la de cada banda tras su mando. */
function golpear(diales) {
  const ctx = new Contexto();
  const modulo = new OctaveFilterBankModule({ audioCtx: ctx }, 'banco');
  diales.forEach((v, i) => modulo.setBandLevel(i, v));
  modulo.start();
  const golpe = ctx.createWaveShaper();
  golpe._hacer = function () { this.salidas[0][0].fill(0); if (ctx.cuadro === 0) this.salidas[0][0][0] = 1e-2; };
  golpe.connect(modulo.getInputNode());
  return ctx.pasar(1, { todo: modulo.getOutputNode(), ...Object.fromEntries(modulo.bandGains.map((n, i) => [i, n])) });
}
/** Decibelios que deja pasar en `hz` lo que respondió así. */
function medido(responde, hz) {
  let [c, s] = [0, 0];
  const w = 2 * Math.PI * hz / FS;
  responde.forEach((y, n) => { c += y * Math.cos(w * n); s += y * Math.sin(w * n); });
  return 20 * Math.log10(Math.hypot(c, s) / 1e-2);
}

const suenan = Object.fromEntries(Object.entries(POSTURAS).map(([nombre, diales]) => {
  const sale = golpear(diales);
  return [nombre, { todo: HERCIOS.map(hz => medido(sale.todo, hz)), bandas: diales.map((_, i) => HERCIOS.map(hz => medido(sale[i], hz))) }];
}));

describe('las cuentas del banco son las de los filtros que suenan', () => {
  for (const [nombre, diales] of Object.entries(POSTURAS)) {
    it(nombre, () => {
      const banco = bancoDeOctavas(diales, FS);
      HERCIOS.forEach((hz, k) => {
        const [dice, suena] = [banco.suma(hz), suenan[nombre].todo[k]];
        assert.ok(Math.abs(dice - suena) < 0.1, `la suma, a ${hz.toFixed(0)} Hz: dice ${dice.toFixed(2)} dB, suena ${suena.toFixed(2)} dB`);
        diales.forEach((dial, i) => {
          const [una, mide] = [banco.banda(i, hz), suenan[nombre].bandas[i][k]];
          if (dial === 0) return assert.ok(una === -Infinity && mide === -Infinity, `banda ${i}, cerrada: dice ${una}, mide ${mide}`);
          assert.ok(Math.abs(una - mide) < 0.1, `banda ${i}, a ${hz.toFixed(0)} Hz: dice ${una.toFixed(2)} dB, mide ${mide.toFixed(2)} dB`);
        });
      });
    });
  }
});
