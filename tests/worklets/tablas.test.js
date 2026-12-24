/**
 * Las cuentas caras del oscilador y del filtro salen de una tabla. Aquí, que la tabla dé lo mismo que la cuenta.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { nuevoFiltro, FS } from '../../design/filtros/banco.mjs';

const tanhDe = (fichero) => {
  const codigo = readFileSync(new URL(`../../src/assets/js/worklets/${fichero}`, import.meta.url), 'utf8');
  return new Function(`${/const TANH_PUNTOS[\s\S]*?\nfunction tanh[\s\S]*?\n}/.exec(codigo)[0]}; return tanh;`)();
};

describe('tablas del oscilador y del filtro', () => {
  for (const f of ['synthOscillator.worklet.js', 'synthiFilter.worklet.js']) {
    it(`la tangente hiperbólica de ${f}, a menos de una cienmillonésima`, () => {
      const tanh = tanhDe(f);
      for (let x = -12; x <= 12; x += 0.00137) assert.ok(Math.abs(tanh(x) - Math.tanh(x)) < 1e-8, `en ${x}`);
      assert.equal(tanh(0), 0);
      assert.ok(Number.isNaN(tanh(NaN)));
    });
  }

  for (const tipo of ['bajo', 'alto']) {
    it(`la frecuencia del pasa${tipo}, a menos de una cienmilésima de octava, de tope a tope`, () => {
      const { procesador: p } = nuevoFiltro(tipo);
      const { frecuencia: f, tope } = p.c;
      for (let v = -14; v <= 14; v += 0.0173) {
        p._ajustar(v, 0);
        const ic2 = Math.max(-tope.bajo, Math.min(tope.alto, p.reposo - v));
        const celda = f.gananciaEnCero * 2 ** (-ic2 / f.voltiosPorOctava);
        const hz = f.poloUnidad * celda / (1 + (celda / f.gananciaMaxima) ** f.codo) ** (1 / f.codo);
        const suena = Math.min(hz * p.oscila, 20000);
        if (Math.abs(hz * p.oscila / 20000 - 1) < 0.02) continue;   // ahí la curva tiene un pico, y ya no se oye
        const g = Math.tan(Math.PI * suena / (2 * FS)) * hz / suena;
        assert.ok(Math.abs(Math.log2(p.g / g)) < 1e-5, `a ${v} V, ${hz} Hz: ${Math.log2(p.g / g)} octavas`);
      }
    });
  }
});
