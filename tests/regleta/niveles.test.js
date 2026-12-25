/**
 * El piloto de cada clavija sigue al sonido que pasa por ella (regleta/niveles.js), y no se mide nada de más.
 */
import { afterEach, beforeEach, describe, it, mock } from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';

const dom = new JSDOM('<!DOCTYPE html><body></body>', { url: 'https://ejemplo.test/', pretendToBeVisual: true });
for (const k of ['window', 'document', 'CustomEvent', 'localStorage']) globalThis[k] = k === 'window' ? dom.window : dom.window[k];
const { luzDeUnPico, Niveles } = await import('../../src/assets/js/regleta/niveles.js');
const { enchufeDe } = await import('../../src/assets/js/regleta/enchufes.js');
const { setEncendido } = await import('../../src/assets/js/utils/corriente.js');

const nodo = (nombre) => ({ nombre, unidos: [], connect(a, s) { this.unidos.push([a, s]); }, disconnect(a) { this.unidos = this.unidos.filter(([x]) => x !== a); } });

/** Los de las pruebas de antes siguen escuchando al documento, sin nada que medir */
let prueba = 0;
let analizadores, pico, app, conexiones, puestos, luces;
beforeEach(() => {
  mock.timers.enable({ apis: ['setInterval'] });
  setEncendido(true, { alMomento: true });
  analizadores = 0;
  pico = 0;
  luces = {};
  const salidas = Array.from({ length: 8 }, (_, i) => ({ outputNode: nodo(`out-${i + 1}`) }));
  app = {
    _systemAudioSplitter: nodo('entradas'),
    engine: {
      audioCtx: { createAnalyser: () => { analizadores++; return { getFloatTimeDomainData(m) { m.fill(0); m[7] = -pico; } }; } },
      outputBuses: salidas,
      stereoBuses: { A: { outputL: nodo('pan-1'), outputR: nodo('pan-2') }, B: { outputL: nodo('pan-3'), outputR: nodo('pan-4') } }
    }
  };
  conexiones = {
    multi: false, escuchar(f) { this.cambia = f; },
    modal: { inputRouting: [[true, true, false, false, false, false, false, false], [false, true, false, false, false, false, false, false]] }
  };
  puestos = [enchufeDe('out-3')];
  const esta = ++prueba;
  new Niveles({ app, conexiones, puestos: () => (esta === prueba ? puestos : []), alCambiar: (e, luz) => { luces[e.id] = luz; } });
});
afterEach(() => {
  setEncendido(false, { alMomento: true });
  mock.timers.reset();
});

describe('La luz de las clavijas', () => {
  it('va por escalones: sin sonido no luce, y a tope luce del todo', () => {
    assert.deepEqual([0, 0.0005, 0.002, 0.03, 0.15, 1].map(luzDeUnPico), [0, 0, 1, 2, 3, 4]);
  });

  it('sigue al sonido, y se apaga poco a poco', () => {
    pico = 1;
    mock.timers.tick(100);
    assert.equal(luces['out-3'], 4);
    pico = 0;
    const baja = [1, 2, 3, 4, 5].map(() => { mock.timers.tick(100); return luces['out-3']; });
    assert.deepEqual(baja, [3, 2, 1, 0, 0]);
  });

  it('cada enchufe que sale se mide en el suyo; el que entra, en los canales que le llegan', () => {
    puestos = ['pan-1', 'pan-4', 'out-8', 'in-2'].map(enchufeDe);
    mock.timers.tick(100);
    const { stereoBuses, outputBuses } = app.engine;
    for (const n of [stereoBuses.A.outputL, stereoBuses.B.outputR, outputBuses[7].outputNode]) assert.equal(n.unidos.length, 1, n.nombre);
    assert.deepEqual(app._systemAudioSplitter.unidos.map(([, canal]) => canal), [0, 1]);
    assert.equal(analizadores, 5);
  });

  it('el mismo canal para dos entradas se mide una vez', () => {
    puestos = ['in-1', 'in-2'].map(enchufeDe);
    pico = 1;
    mock.timers.tick(100);
    assert.equal(analizadores, 2);
    assert.deepEqual([luces['in-1'], luces['in-2']], [4, 4]);
  });

  it('al sacar la clavija se deja de medir', () => {
    pico = 1;
    mock.timers.tick(100);
    puestos = [];
    conexiones.cambia();
    assert.equal(luces['out-3'], 0);
    assert.equal(app.engine.outputBuses[2].outputNode.unidos.length, 0);
  });

  it('apagado no se mide, ni quedan luces', () => {
    pico = 1;
    mock.timers.tick(100);
    setEncendido(false, { alMomento: true });
    assert.equal(luces['out-3'], 0);
    assert.equal(app.engine.outputBuses[2].outputNode.unidos.length, 0);
    pico = 1;
    mock.timers.tick(1000);
    assert.equal(luces['out-3'], 0);
  });

  it('sin motor de audio no pasa nada', () => {
    app.engine = {};
    app._systemAudioSplitter = null;
    puestos = ['pan-1', 'out-3', 'send-1', 'in-1'].map(enchufeDe);
    mock.timers.tick(300);
    assert.equal(analizadores, 0);
  });
});
