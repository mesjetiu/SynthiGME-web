/**
 * Los dos ruidos, según el plano de 1982 (D100-01 C1).
 * Cada número, con sus piezas: design/ruido/circuito.mjs, que se ejecuta aquí entero.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import { eficaz, nuevoRuido } from '../../design/ruido/banco.mjs';
import { noiseConfig } from '../../src/assets/js/configs/index.js';

const pico = (x) => x.reduce((a, v) => Math.max(a, Math.abs(v)), 0);

describe('ruido: lo que sale del worklet es lo que dan las piezas', () => {
  it('circuito.mjs cuadra: Colour, y el mismo nivel en todo su recorrido', () => {
    const salida = execFileSync(process.execPath, [fileURLToPath(new URL('../../design/ruido/circuito.mjs', import.meta.url))], { encoding: 'utf8' });
    assert.match(salida, /Todo cuadra/);
  });

  it('al girar Colour de golpe, el control de ganancia recoloca el nivel', () => {
    const ruido = nuevoRuido();
    const antes = eficaz(ruido.pasar(4, { colour: 0 }).slice(-48000));
    const justo = eficaz(ruido.pasar(0.02, { colour: -1 }));
    ruido.pasar(5, { colour: -1 });
    const luego = eficaz(ruido.pasar(3, { colour: -1 }));
    assert.ok(justo < antes * 0.6, `recién girado: ${justo} de ${antes}`);
    assert.ok(Math.abs(luego / antes - 1) < 0.2, `al rato: ${luego} de ${antes}`);
  });

  it('los dos generadores no suenan igual', () => {
    const [a, b] = [nuevoRuido().pasar(1), nuevoRuido().pasar(1)];
    const cruce = a.reduce((s, v, i) => s + v * b[i], 0) / a.length / (eficaz(a) * eficaz(b));
    assert.ok(Math.abs(cruce) < 0.05, `se parecen: ${cruce}`);
  });

  it('no pasa del tope de su operacional, y con Level a 0 o dormido, nada', () => {
    const ruido = nuevoRuido();
    assert.ok(pico(ruido.pasar(4)) <= noiseConfig.circuito.salida.tope + 0.3);
    ruido.pasar(1, { level: 0 });
    assert.ok(pico(ruido.pasar(1, { level: 0 })) < 1e-6);
    ruido.procesador.port.onmessage({ data: { type: 'setDormant', dormant: true } });
    assert.equal(pico(ruido.pasar(0.1)), 0);
  });
});
