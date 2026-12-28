/**
 * El suavizado de los mandos es para la mano, y solo para la mano: lo que llega por la matriz (un secuenciador, un teclado, una
 * envolvente) y los conmutadores no pasan por él. Lo que tarda, que sea del circuito.
 *
 * Mira TODOS los destinos de las dos matrices: si aparece uno nuevo, este test pide que se diga aquí lo que es.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { synthiQueSuena, FS } from '../mocks/motorDeAudio.js';
import { TENSIONES, tardaLaTension } from '../mocks/escalonDeTension.js';
import { compilePanelBlueprintMappings } from '../../src/assets/js/core/blueprintMapper.js';
import panel5 from '../../src/assets/js/panelBlueprints/panel5.audio.blueprint.js';
import panel6 from '../../src/assets/js/panelBlueprints/panel6.control.blueprint.js';

/** Por aquí entra una señal, no se mueve ningún mando: no hay suavizado que la pueda frenar. */
const SEÑALES = new Set(['reverbInput', 'echoInput', 'ringModInputA', 'ringModInputB', 'envelopeShaperSignalInput', 'envelopeShaperTriggerInput', 'filterLPInput', 'filterHPInput',
  'octaveFilterBankInput', 'oscSync', 'outputBus', 'treatmentSendInput', 'frequencyMeterInput', 'oscilloscope', 'pitchToVoltageConverterInput', 'envelopeFollowerInput',
  'sequencerControl', 'sequencerInput']);

/** La altura de una sierra en cada milisegundo: lo que sube de una muestra a otra. */
const altura = (x) => {
  const n = FS / 1000;
  return Array.from({ length: x.length / n | 0 }, (_, k) => {
    const p = Array.from({ length: n - 1 }, (_, i) => Math.abs(x[k * n + i + 1] - x[k * n + i])).sort((a, b) => a - b);
    return p[p.length >> 1];
  });
};
/** ms hasta quedarse donde acaba. */
const llega = (y) => { const meta = y.at(-1); let k = y.length; while (k > 0 && Math.abs(y[k - 1] - meta) < 0.01 * meta) k--; return k; };
const SIERRA = { 'osc/2/frequency': 5, 'osc/2/sineLevel': 0, 'osc/2/sawtoothLevel': 1 };
const unaSierra = async (pines, mandos = {}) => {
  const s = await synthiQueSuena();
  await s.montar({ mandos: { ...SIERRA, ...mandos }, pines: [['audio', 'osc/2/sineSaw', 'salida/1'], ...pines] });
  s.ctx.pasar(0.5);
  return { s, oye: (segundos) => altura(s.ctx.pasar(segundos, { x: s.app._panelAudios[3].nodes[1].multiOsc }).x) };
};

describe('lo que llega por la matriz no pasa por el suavizado de los mandos', () => {
  it('todos los destinos de las matrices están aquí: o es una señal, o se mide lo que tarda', () => {
    const destinos = new Set([panel5, panel6].flatMap(p => [...compilePanelBlueprintMappings(p).destMap.values()].map(d => d.kind)));
    assert.deepEqual([...destinos].filter(d => !SEÑALES.has(d) && !TENSIONES[d]), [], 'sin apuntar en tests/mocks/escalonDeTension.js');
  });

  for (const [destino, caso] of Object.entries(TENSIONES)) {
    it(`${destino}: manda en ${caso.ms} ms o menos`, async () => {
      const ms = await tardaLaTension(caso);
      assert.ok(ms <= caso.ms, `ha tardado ${ms} ms: ¿pasa la tensión por el suavizado del mando?`);
    });
  }

  it('una tecla: la nota salta', async () => {
    const { s, oye } = await unaSierra([['control', 'teclado/upper/pitch', 'osc/2/frequency', 'GREY']]);
    const kb = s.modulos('teclado', 'upper');
    kb.noteOn(48, 100); const antes = oye(0.1).at(-1);
    kb.noteOff(48); kb.noteOn(60, 100);
    const y = oye(0.5);
    assert.ok(y.at(-1) > 1.5 * antes, 'la tecla no cambia la nota');
    assert.ok(llega(y) <= 1, `la nota tarda ${llega(y)} ms`);
  });

  it('el secuenciador: la nota salta', async () => {
    const { s, oye } = await unaSierra([['control', 'secuenciador/voltageA', 'osc/2/frequency', 'GREY']], { 'secuenciador/voltageA': 3 });
    const antes = oye(0.1).at(-1);
    s.app._sequencerModule.pressButton('testOP');
    const y = oye(0.5);
    assert.ok(y.at(-1) > 1.2 * antes, 'el secuenciador no cambia la nota');
    assert.ok(llega(y) <= 1, `la nota tarda ${llega(y)} ms`);
  });
});
