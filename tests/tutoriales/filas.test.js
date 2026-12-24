/** Los nombres de las filas y columnas de las dos matrices, y los de los aparatos del Synthi. */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { synthiDeFabrica } from './comun.js';
import { MATRICES, celdaDe, numerosDe } from '../../src/assets/js/tutoriales/filas.js';
import { PANELES, moduloDe } from '../../src/assets/js/tutoriales/modulos.js';
import { panelDe } from '../../src/assets/js/utils/paneles.js';

const { default: audio } = await import('../../src/assets/js/panelBlueprints/panel5.audio.blueprint.js');
const { default: control } = await import('../../src/assets/js/panelBlueprints/panel6.control.blueprint.js');

describe('Tutoriales: las filas y las columnas', () => {
  for (const [nombre, plano] of Object.entries({ audio, control })) {
    it(`todas las de la matriz de ${nombre} tienen nombre, y ninguno se repite`, () => {
      const { filas, columnas } = MATRICES[nombre];
      assert.equal(filas.size, plano.sources.length);
      assert.equal(columnas.size, plano.destinations.length);
      assert.deepEqual([...filas.values()].map(f => f.numero).sort((a, b) => a - b), plano.sources.map(s => s.rowSynth).sort((a, b) => a - b));
      assert.deepEqual([...columnas.values()].map(c => c.numero).sort((a, b) => a - b), plano.destinations.map(d => d.colSynth).sort((a, b) => a - b));
    });
  }

  it('los números son los de la serigrafía', () => {
    const casos = [
      [['audio', 'osc/1/sineSaw', 'salida/1'], 'panel-5', 91, 36],
      [['control', 'osc/10/sineSaw', 'osc/1/frequency'], 'panel-6', 83, 30]
    ];
    for (const [pin, panel, fila, columna] of casos) {
      const p = celdaDe(pin);
      assert.deepEqual([p.panel, p.fila, p.columna], [panel, fila, columna]);
      assert.deepEqual(numerosDe(pin[0], p.r, p.c), { fila, columna });
    }
  });

  it('lo que no existe no tiene celda', () => {
    assert.equal(celdaDe(['audio', 'osc/40/sineSaw', 'salida/1']), null);
    assert.equal(celdaDe(['audio', 'osc/1/sineSaw', 'nada']), null);
    assert.equal(celdaDe(['otra', 'osc/1/sineSaw', 'salida/1']), null);
    assert.equal(numerosDe('audio', 9999, 0), null);
  });
});

describe('Tutoriales: los aparatos', () => {
  it('cada panel entero, y las cajas dentro del suyo', () => {
    for (const p of PANELES) assert.deepEqual(moduloDe(p), { panel: p, zona: { x: 0, y: 0, w: 760, h: panelDe(p).alto } });
    for (const que of ['osc/1', 'osc/12', 'lp/1', 'hp/4', 'env/3', 'osciloscopio', 'secuenciador', 'salida/8', 'voltimetro/1', 'eco']) {
      const { zona } = moduloDe(que);
      assert.ok(zona.w > 0 && zona.h > 0 && zona.x >= 0 && zona.y >= 0 && zona.x + zona.w <= 761 && zona.y + zona.h <= 761, `${que}: ${JSON.stringify(zona)}`);
    }
  });

  it('los aparatos con mandos se llaman como sus mandos', () => {
    const nombres = new Set([...synthiDeFabrica().mandos.keys()].map(k => k.split('/').slice(0, -1).join('/')));
    for (const que of ['osc/10', 'lp/1', 'hp/1', 'env/1', 'salida/1', 'ruido/1', 'reverb', 'eco']) assert.ok(nombres.has(que) && moduloDe(que), que);
  });

  it('varios juntos son la caja que los abarca; de paneles distintos, nada', () => {
    const [a, b, c] = ['osc/1', 'osc/2', 'osc/3'].map(q => moduloDe(q).zona);
    const { zona } = moduloDe(['osc/1', 'osc/2', 'osc/3']);
    assert.deepEqual([zona.x, zona.y, zona.y + zona.h], [a.x, Math.min(a.y, b.y, c.y), Math.max(...[a, b, c].map(z => z.y + z.h))]);
    assert.equal(moduloDe(['osc/1', 'lp/1']), null);
    assert.equal(moduloDe('nada'), null);
  });
});
