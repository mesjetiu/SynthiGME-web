/**
 * Los conmutadores cambian al momento: el suavizado es para la mano (design/coste/LEEME.md, «El suavizado es para la mano»).
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { synthiQueSuena, FS, BLOQUE } from '../mocks/motorDeAudio.js';
import { getOrCreateOscState } from '../../src/assets/js/core/oscillatorState.js';
import { frecuenciaPedida, limitesDeFrecuencia } from '../../src/assets/js/utils/osciladorD100.js';

/** app.js no se puede cargar sin página: el método de verdad, sacado de su fuente. */
const fuente = readFileSync(new URL('../../src/assets/js/app.js', import.meta.url), 'utf8');
const metodo = fuente.match(/^ {2}(_updatePanelOscFreq\([\s\S]*?^ {2}\})/m)[1];
const { _updatePanelOscFreq } = new Function('getOrCreateOscState', 'frecuenciaPedida', 'limitesDeFrecuencia', `return { ${metodo} };`)(getOrCreateOscState, frecuenciaPedida, limitesDeFrecuencia);

/** La altura de una sierra en cada milisegundo: lo que sube de una muestra a otra. */
const altura = (x) => {
  const n = FS / 1000;
  return Array.from({ length: x.length / n | 0 }, (_, k) => {
    const p = Array.from({ length: n - 1 }, (_, i) => Math.abs(x[k * n + i + 1] - x[k * n + i])).sort((a, b) => a - b);
    return p[p.length >> 1];
  });
};

describe('HI/LO de un oscilador', () => {
  for (const [de, a] of [['hi', 'lo'], ['lo', 'hi']]) {
    it(`de ${de} a ${a}, la nota salta aunque el sonido coja un bloque entre dos órdenes cualesquiera`, async () => {
      const s = await synthiQueSuena();
      await s.montar({ mandos: { 'osc/2/frequency': 6, 'osc/2/sineLevel': 0, 'osc/2/sawtoothLevel': 1, 'osc/2/range': de }, pines: [['audio', 'osc/2/sineSaw', 'salida/1']] });
      const osc = s.app._panelAudios[3].nodes[1].multiOsc;
      const app = Object.assign(s.app, { _updatePanelOscFreq, _ensurePanelNodes: () => s.app._panelAudios[3].nodes[1] });
      s.engine.audioCtx = s.ctx;
      // Tras la orden número `corte`, al sonido le da tiempo a un bloque
      let ordenes = 0, corte = 0;
      for (const p of osc.parameters.values()) {
        const pone = p.setValueAtTime;
        p.setValueAtTime = function (...x) { const r = pone.apply(this, x); if (++ordenes === corte) s.ctx.pasar(BLOQUE / FS, { osc }); return r; };
      }
      let cuantas = 1;
      for (corte = 0; corte <= cuantas; corte++) {
        app._updatePanelOscFreq(3, 1, 6, de === 'lo');
        const antes = altura(s.ctx.pasar(0.5, { osc }).osc).at(-1);
        ordenes = 0;
        app._updatePanelOscFreq(3, 1, 6, a === 'lo');
        cuantas = ordenes;
        const y = altura(s.ctx.pasar(0.5, { osc }).osc), meta = y.at(-1);
        assert.ok(Math.abs(meta - antes) > 0.5 * Math.max(meta, antes), 'el conmutador no cambia la nota');
        let k = y.length; while (k > 0 && Math.abs(y[k - 1] - meta) < 0.03 * Math.abs(meta - antes)) k--;
        assert.ok(k <= 3, `con un bloque tras la orden ${corte}, la nota se desliza ${k} ms`);
      }
      assert.equal(cuantas, 3, 'la frecuencia, el techo y el suelo');
    });
  }
});

describe('el interruptor de un canal de salida', () => {
  it('corta y vuelve en un bloque, sin la rampa de los mandos, y sin cortar en seco', async () => {
    const s = await synthiQueSuena();
    await s.montar({ mandos: { 'osc/2/frequency': 6, 'osc/2/sineLevel': 1, 'salida/1/level': 9 }, pines: [['audio', 'osc/2/sineSaw', 'salida/1']] });
    // La segunda salida del worklet, tras el interruptor; la primera, la que vuelve a la matriz, no se corta
    const canal = [s.engine.outputBuses[0].channelNode, 1];
    // Lo que cambia de una muestra a otra: el paso de continua de detrás se vacía despacio, y no es la nota
    const nota = (x, bloque) => { let m = 0; for (let i = bloque * BLOQUE + 1; i < (bloque + 1) * BLOQUE; i++) m = Math.max(m, Math.abs(x[i] - x[i - 1])); return m; };
    s.ctx.pasar(1);
    const sonaba = nota(s.ctx.pasar(0.1, { canal }).canal, 0);
    assert.ok(sonaba > 1e-4, 'el canal no suena');

    s.poner('salida/1/power', false);
    const cae = s.ctx.pasar(0.1, { canal }).canal;
    assert.ok(nota(cae, 0) > 0.1 * sonaba, 'ha cortado en seco');
    assert.ok(nota(cae, 1) < 0.001 * sonaba, 'la nota sigue tras un bloque');

    s.poner('salida/1/power', true);
    s.ctx.pasar(BLOQUE / FS);
    assert.equal(canal[0].parameters.get('abierto').value, 1, 'vuelve con rampa');
    assert.equal(s.engine.getOutputMute(0), false);
  });
});
