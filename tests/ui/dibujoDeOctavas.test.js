/**
 * El dibujo del banco de octavas no está hecho a ojo: lo que dicen sus cuentas, y lo que se pinta (los puntos del SVG, vueltos a
 * decibelios), es lo que dejan pasar los filtros del módulo de verdad con los mandos así.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';

import '../mocks/localStorage.mock.js';
import { Contexto, FS } from '../mocks/motorDeAudio.js';
import { OctaveFilterBankModule } from '../../src/assets/js/modules/octaveFilterBank.js';
import { bancoDeOctavas } from '../../src/assets/js/utils/bancoD100.js';
import { setLocale } from '../../src/assets/js/i18n/index.js';
import { dibujoDeOctavas, OCTAVAS_JUNTAS } from '../../src/assets/js/ui/dibujosDeMandos.js';
import { octaveFilterBankConfig } from '../../src/assets/js/configs/index.js';

globalThis.document = new JSDOM('').window.document;
await setLocale('es', false);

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

const { x0, x1, y0, y1, ancho, alto, hz: [grave, agudo], db: [arriba, abajo] } = OCTAVAS_JUNTAS;
const de = ({ piezas }, clase) => piezas.filter(([, c]) => c.split(' ').at(-1) === clase).map(([, , { d }, letra]) => letra ?? d);
const puntosDe = (d) => [...d.matchAll(/(-?[\d.]+) (-?[\d.]+)/g)].map(([, x, y]) => [+x, +y]);
const deX = (x) => grave * (agudo / grave) ** ((x - x0) / (x1 - x0));
const deY = (y) => arriba - (y - y0) / (y1 - y0) * (arriba - abajo);
/** Los decibelios pintados en `hz`, entre los dos puntos que lo cogen en medio; null si ahí no hay línea. */
function pintado(puntos, hz) {
  const i = puntos.findIndex(([x]) => deX(x) >= hz * (1 - 1e-9));
  if (i < 0 || (i === 0 && deX(puntos[0][0]) > hz * 1.001)) return null;
  const [[xa, ya], [xb, yb]] = [puntos[Math.max(0, i - 1)], puntos[i]];
  const parte = xb === xa ? 0 : (x0 + (x1 - x0) * Math.log(hz / grave) / Math.log(agudo / grave) - xa) / (xb - xa);
  return deY(ya + (yb - ya) * parte);
}

describe('lo pintado es lo que suena', () => {
  for (const [nombre, diales] of Object.entries(POSTURAS)) {
    it(nombre, () => {
      const dibujo = dibujoDeOctavas({ diales, banda: 3, fs: FS });
      const suma = puntosDe(de(dibujo, 'trazo')[0]);
      const bandas = de(dibujo, 'banda').map(puntosDe);
      let miradas = 0;
      HERCIOS.forEach((hz, k) => {
        const suena = suenan[nombre].todo[k];
        const dice = pintado(suma, hz);
        assert.ok(Math.abs(dice - Math.max(abajo, suena)) < 0.5, `la suma, a ${hz.toFixed(0)} Hz: pintado ${dice.toFixed(2)} dB, suena ${suena.toFixed(2)} dB`);
        if (suena > abajo) miradas++;
        bandas.forEach((puntos, i) => {
          const suya = suenan[nombre].bandas[i][k];
          if (suya < abajo + 0.5) return suya < abajo - 0.5 && assert.ok((pintado(puntos, hz) ?? abajo) <= abajo + 0.5);
          const una = pintado(puntos, hz);
          assert.ok(una !== null && Math.abs(una - suya) < 0.5, `banda ${i}, a ${hz.toFixed(0)} Hz: pintado ${una}, suena ${suya.toFixed(2)} dB`);
        });
      });
      assert.ok(miradas > 50, `solo ${miradas}`);
    });
  }

  it('resaltada va la del mando que se toca, con su centro debajo, que es el del rótulo', () => {
    octaveFilterBankConfig.circuito.centros.forEach((centro, banda) => {
      const dibujo = dibujoDeOctavas({ diales: POSTURAS['en cuesta'], banda, fs: FS });
      assert.equal(de(dibujo, 'tocado')[0], de(dibujo, 'banda')[banda]);
      const puntos = puntosDe(de(dibujo, 'tocado')[0]);
      const cima = puntos.reduce((a, b) => (b[1] < a[1] ? b : a));
      assert.ok(Math.abs(Math.log2(deX(cima[0]) / centro)) < 0.15, `la cima, en ${deX(cima[0])}`);
      const cifra = de(dibujo, 'cifra--marca')[0];
      assert.ok(Math.abs(parseFloat(cifra) * (cifra.includes('k') ? 1000 : 1) / centro - 1) < 0.01, cifra);
      assert.ok(dibujo.texto.includes(cifra));
    });
  });

  it('con todos a cero, una línea abajo; y en cualquier postura las mismas piezas, sin números rotos y dentro del recuadro', () => {
    const nada = dibujoDeOctavas({ diales: Array(8).fill(0), banda: 0 });
    assert.ok(puntosDe(de(nada, 'trazo')[0]).every(([, y]) => y === y1));
    assert.deepEqual([...new Set([...de(nada, 'banda'), ...de(nada, 'tocado')])], ['']);
    const molde = nada.piezas.map(([e, c]) => e + c).join();
    for (const diales of [...Object.values(POSTURAS), Array(8).fill(0), Array(8).fill(0.01), [0, 0, 0, 0, 0, 0, 0, 1e-9]]) for (let banda = 0; banda < 8; banda++) {
      for (const fs of [44100, 48000, 96000]) {
        const { piezas, texto } = dibujoDeOctavas({ diales, banda, fs });
        assert.equal(piezas.map(([e, c]) => e + c).join(), molde);
        assert.doesNotMatch(JSON.stringify(piezas), /NaN|Infinity|null|undefined/);
        assert.doesNotMatch(texto, /NaN|Infinity|undefined|\{/);
        for (const [x, y] of piezas.flatMap(([, , { d }]) => puntosDe(d ?? ''))) assert.ok(x >= 0 && x <= ancho && y >= 0 && y <= alto, `${x} ${y}`);
      }
    }
  });
});

it('al girar un mando, el dibujo es el mismo que haciéndolo entero de nuevo', () => {
  const piezas = (diales, banda, fs) => JSON.stringify(dibujoDeOctavas({ diales, banda, fs }).piezas);
  const antes = [5, 6, 7, 8, 4, 3, 2, 9];
  const despues = [5, 6, 0.4, 8, 4, 3, 2, 9];
  piezas(antes, 2, 48000);
  const girado = piezas(despues, 2, 48000);
  piezas(Array(8).fill(1), 0, 44100);
  assert.equal(piezas(despues, 2, 48000), girado);
  assert.notEqual(piezas(antes, 2, 48000), girado);
  assert.notEqual(piezas(despues, 2, 44100), girado);
});
