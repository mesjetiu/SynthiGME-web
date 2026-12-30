/**
 * Un mando movido con su módulo dormido no se oye llegar: al poner el pin, el módulo está ya donde dice el panel. Con suavizado, un
 * ruido que se dejó fuerte y se bajó sin pines entraba 20 dB por encima. En los navegadores, design/coste/despertar_mandos.mjs.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { synthi } from './dormirAlAzar.js';
import { deGolpe } from '../../src/assets/js/utils/deGolpe.js';

const X = 'osciloscopio/X';
/** Fuente en su matriz, y el valor de antes y el de después de cada mando. `quien`: el módulo, si no lo dice el nombre del mando. */
const CASOS = [
  ['audio', 'ruido/1', { 'ruido/1/level': [10, 4], 'ruido/1/colour': [10, 0] }],
  ['audio', 'lp/1', { 'lp/1/frequency': [10, 3], 'lp/1/response': [8, 0], 'lp/1/level': [10, 4] }],
  ['audio', 'hp/2', { 'hp/2/frequency': [1, 8], 'hp/2/level': [10, 4] }],
  ['audio', 'anillo/1', { 'anillo/1/level': [10, 4] }],
  ['audio', 'reverb', { 'reverb/mix': [10, 2], 'reverb/level': [10, 4] }],
  ['audio', 'eco', { 'eco/delay': [9, 2], 'eco/mix': [10, 3], 'eco/feedback': [8, 0], 'eco/level': [10, 4] }],
  ['audio', 'octava', { 'octava/3': [10, 4] }, s => s.app.octaveFilterBank],
  ['audio', 'entrada/1', { nivel: [10, 4] }, s => s.app.inputAmplifiers, (m, v) => m.setLevel(0, v)],
  ['audio', 'retorno/1', { nivel: [10, 4] }, s => s.app._treatmentReturnModules[0], (m, v) => m.setLevel(v)],
  ['control', 'azar/voltage1', { 'azar/mean': [5, -5], 'azar/variance': [5, -5], 'azar/voltage1': [10, 3], 'azar/key': [5, -5] }],
  ['control', 'joystick/left/x', { 'joystick/left/x': [1, -1], 'joystick/left/rangeX': [10, 3] }],
  ['control', 'invertor', { 'invertor/gain': [5, -2], 'invertor/offset': [5, -5] }],
  ['control', 'pvc', { 'pvc/range': [10, 2] }],
  ['control', 'slew/1', { 'slew/1/rate': [9, 1] }],
  ['control', 'seguidor/1', { 'seguidor/1/level': [10, 3] }]
];

/** Todo lo que tiene un valor que se mueve en los nodos de un módulo: los parámetros y lo que suavizan por dentro los worklets. */
function valores(modulo) {
  const dice = {};
  const nodo = (n, ruta) => {
    if (!n || typeof n !== 'object') return;
    if (Array.isArray(n)) { n.forEach((x, i) => nodo(x, `${ruta}/${i}`)); return; }
    for (const [k, p] of [...n.parameters ?? [], ...['gain', 'offset'].map(k => [k, n[k]])]) if (p?.eventos) dice[`${ruta}.${k}`] = p.actual;
    const suave = n.procesador?._smooth;
    if (suave !== undefined) Object.assign(dice, typeof suave === 'number' ? { [`${ruta}._smooth`]: suave } : Object.fromEntries(Object.entries(suave).map(([k, v]) => [`${ruta}._smooth.${k}`, v])));
  };
  for (const [k, v] of Object.entries(modulo)) if (!/^(engine|_keepaliveGain|outputs|inputs)$/.test(k)) nodo(v, k);
  return dice;
}

describe('al despertar, los mandos ya están en su sitio', () => {
  it('las ganancias del navegador, calladas nada más dormir: el pin llega un fotograma antes que el despertar', async () => {
    const s = await synthi(), { app } = s, nodos = () => [app.inputAmplifiers.gainNodes[0], app._treatmentReturnModules[0].levelGain, app._joystickModules.left.xGain, app._invertorBufferModule.levelGain];
    app.inputAmplifiers.setLevel(0, 10); app._treatmentReturnModules[0].setLevel(10); app._joystickModules.left.setRangeX(10); app._invertorBufferModule.setGain(5);
    const pines = [['audio', 'entrada/1', X], ['audio', 'retorno/1', X], ['control', 'joystick/left/x', X], ['control', 'invertor', X]];
    for (const p of pines) await s.pin(...p);
    s.ctx.pasar(0.1);
    for (const n of nodos()) assert.ok(n.gain.actual > 0.5);
    for (const p of pines) await s.pin(...p, { poner: false });
    for (const n of nodos()) assert.deepEqual(n.gain.eventos.map(e => [e.clase, e.v]), [['salto', 0]]);
  });

  for (const [matriz, fuente, mandos, quien, mover] of CASOS) it(fuente, async () => {
    const s = await synthi();
    const modulo = quien?.(s) ?? s.modulos(...Object.keys(mandos)[0].split('/'));
    const poner = async (i) => { for (const [k, v] of Object.entries(mandos)) await (mover ? mover(modulo, v[i]) : s.mando(k, v[i])); };
    await poner(0);
    await s.pin(matriz, fuente, X);
    s.ctx.pasar(0.3);
    const antes = valores(modulo);
    await s.pin(matriz, fuente, X, { poner: false });
    s.ctx.pasar(0.3);
    assert.ok(modulo.isDormant);
    await poner(1);
    s.ctx.pasar(0.1);
    await s.pin(matriz, fuente, X);
    assert.ok(!modulo.isDormant);
    assert.equal(deGolpe(), false, 'lo que se mueva después a mano vuelve a ir suave');
    s.ctx.pasar(0.003);
    const nada_mas = valores(modulo);
    s.ctx.pasar(0.5);
    const despues = valores(modulo);
    assert.ok(Object.keys(despues).some(k => Math.abs(despues[k] - antes[k]) > 1e-3), 'el mando ha de cambiar algo');
    for (const [k, v] of Object.entries(despues)) assert.ok(Math.abs(nada_mas[k] - v) < 1e-3 * Math.max(1, Math.abs(v)), `${k}: ${nada_mas[k]} y acaba en ${v}`);
  });
});
