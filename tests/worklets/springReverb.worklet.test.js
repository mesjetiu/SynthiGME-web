/**
 * La reverberación de muelle, según el plano de 1982 (D100-16 C1).
 * Cada número, con sus piezas: design/reverb/circuito.mjs, que se ejecuta aquí entero.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import { FS, amplitudDe, eficaz, nuevaReverb, seno } from '../../design/reverb/banco.mjs';
import { reverberationConfig } from '../../src/assets/js/configs/index.js';

const pico = (x) => x.reduce((a, v) => Math.max(a, Math.abs(v)), 0);
const ms = (x, desde, hasta) => x.slice(desde * FS / 1000, hasta * FS / 1000);

describe('reverberación: lo que sale del worklet es lo que dan las piezas', () => {
  it('circuito.mjs cuadra: ganancias, mezcla, muelles y caída', () => {
    const salida = execFileSync(process.execPath, [fileURLToPath(new URL('../../design/reverb/circuito.mjs', import.meta.url))], { encoding: 'utf8' });
    assert.match(salida, /Todo cuadra/);
  });

  it('un golpe llega a los 35 y a los 40 ms: dos muelles a la vez, y no uno detrás del otro', () => {
    const x = nuevaReverb().pasar(0.2, { senal: (t) => (t < 0.0005 ? 4 : 0), mix: 10 });
    assert.ok(eficaz(ms(x, 0, 33)) < 0.02);
    assert.ok(eficaz(ms(x, 35, 40)) > 1 && eficaz(ms(x, 40, 45)) > 1);
    assert.ok(eficaz(ms(x, 60, 95)) < 0.05, 'entre un viaje y el siguiente, casi nada');
    assert.ok(eficaz(ms(x, 105, 110)) > 1, 'y vuelve a los tres viajes');
  });

  it('lo agudo tarda más que lo grave en cruzar el muelle', () => {
    const llegada = (hz) => {
      const x = nuevaReverb().pasar(0.09, { senal: (t) => 4 * Math.exp(-(((t - 0.02) / 0.003) ** 2)) * Math.sin(2 * Math.PI * hz * t), mix: 10 });
      let suma = 0, peso = 0;
      for (let i = 0.05 * FS; i < x.length; i++) { suma += i * x[i] ** 2; peso += x[i] ** 2; }
      return suma / peso / FS * 1000;
    };
    assert.ok(llegada(4400) - llegada(500) > 5);
  });

  it('Mix: hasta el 2 solo directa, del 8 en adelante solo muelles', () => {
    const golpe = (mix) => nuevaReverb().pasar(0.06, { senal: (t) => (t < 0.0005 ? 1 : 0), mix });
    const directa = (mix) => pico(ms(golpe(mix), 0, 5)), muelle = (mix) => pico(ms(golpe(mix), 34, 60));
    assert.ok(directa(2) > 1 && muelle(2) < 0.05);
    assert.ok(directa(5) > 0.5 && muelle(5) > 0.3);
    assert.ok(directa(8) < 1e-6 && muelle(8) > 1);
  });

  it('una tensión positiva de la matriz mete más reverberación, y suma con el mando', () => {
    const nivel = (mandos) => amplitudDe(nuevaReverb().pasar(0.03, { senal: seno(0.1, 1000), ...mandos }).slice(-960), 1000);
    assert.ok(nivel({ mix: 5, cv: 5 }) < nivel({ mix: 5 }) / 2, 'menos directa');
    assert.ok(Math.abs(nivel({ mix: 5, cv: 2.4 }) - nivel({ mix: 6 })) < 1e-3);
  });

  it('topa donde topa su operacional de salida', () => {
    const techo = pico(nuevaReverb().pasar(0.5, { senal: seno(8, 440), mix: 3 }));
    assert.ok(Math.abs(techo - reverberationConfig.circuito.salida.tope) < 0.2, `${techo} V`);
  });

  it('en el silencio no se pone a calcular números diminutos, que atascan el procesador', () => {
    const m = nuevaReverb();
    m.pasar(0.5, { senal: seno(4, 440), mix: 5 });
    m.pasar(1, { senal: 0, mix: 5 });
    for (const v of m.procesador.muelles) v.pierde = 0;       // la cola, cortada: como tras varios minutos
    m.pasar(30, { senal: 0, mix: 5 });
    const chicos = m.procesador.muelles.flatMap((v) => [...v.ida.z, ...v.vuelta.z, v.agudos])
      .filter((z) => z !== 0 && Math.abs(z) < 1e-300);
    assert.equal(chicos.length, 0);
  });

  it('dormida calla y pierde la cola; un valor roto no la deja muda', () => {
    const m = nuevaReverb();
    m.pasar(0.1, { senal: NaN, mix: 5 });
    assert.ok(pico(m.pasar(0.2, { senal: seno(1, 440), mix: 5 })) > 1);
    m.procesador.port.onmessage({ data: { type: 'setDormant', dormant: true } });
    assert.equal(pico(m.pasar(0.1, { senal: seno(1, 440), mix: 5 })), 0);
    m.procesador.port.onmessage({ data: { type: 'setDormant', dormant: false } });
    assert.ok(pico(m.pasar(0.2, { senal: 0, mix: 10 })) < 1e-9);
    m.procesador.port.onmessage({ data: { type: 'stop' } });
    assert.equal(m.procesador.process([[]], [[new Float32Array(128)]], { mixControl: [0], level: [1] }), false);
  });
});
