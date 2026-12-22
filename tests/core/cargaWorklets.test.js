/**
 * La descarga de los worklets: con que falle uno de los veinte no suena nada, así que
 * se reintenta, se aprovecha lo ya bajado y un fallo no deja el motor mudo para siempre.
 */
import { describe, it, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import '../mocks/localStorage.mock.js';
import { createMockAudioContext } from '../mocks/audioContext.mock.js';
import { AudioEngine } from '../../src/assets/js/core/engine.js';

const DE_SERIE = AudioEngine.WORKLET_REINTENTOS;

/** Contexto cuyo addModule obedece a `responder(url, vez)`; apunta lo que se le pide. */
function contextoConRed(responder) {
  const ctx = createMockAudioContext();
  const pedidas = [];
  ctx.audioWorklet = {
    addModule(url) { pedidas.push(url); return responder(url, pedidas.filter(u => u === url).length); }
  };
  return { ctx, pedidas, delFiltro: () => pedidas.filter(u => u.includes('synthiFilter')) };
}
const falla = () => Promise.reject(new Error('AbortError'));

describe('carga de los worklets', () => {
  beforeEach(() => { AudioEngine.WORKLET_REINTENTOS = { ESPERAS: [1, 1], PLAZO: 40 }; });
  afterEach(() => { AudioEngine.WORKLET_REINTENTOS = DE_SERIE; });

  it('si falla uno, se reintenta con otra dirección y el motor queda listo', async () => {
    const { ctx, delFiltro } = contextoConRed(u => u.endsWith('synthiFilter.worklet.js') ? falla() : Promise.resolve());
    const engine = new AudioEngine();
    engine.start({ audioContext: ctx });
    assert.equal(await engine.ensureWorkletReady(), true);
    assert.equal(delFiltro().length, 2);
    assert.match(delFiltro()[1], /\?reintento=1$/);
  });

  it('si no se puede, dice que no; y al volver la red se carga sólo lo que faltaba', async () => {
    let cortada = true;
    const { ctx, pedidas, delFiltro } = contextoConRed(u => cortada && u.includes('synthiFilter') ? falla() : Promise.resolve());
    const engine = new AudioEngine();
    let avisos = 0;
    engine.onWorkletsReady(() => avisos++);
    engine.start({ audioContext: ctx });
    assert.equal(await engine.ensureWorkletReady(), false);
    assert.equal(delFiltro().length, 3);
    assert.equal(avisos, 0);

    cortada = false;
    const antes = pedidas.length;
    assert.equal(await engine.ensureWorkletReady(), true);
    assert.equal(pedidas.length, antes + 1, 'los otros diecinueve no se vuelven a pedir');
    assert.equal(avisos, 1);
    assert.ok(engine.outputBuses.every(b => b.filterNode && b.dcBlockerWorklet));
  });

  it('una descarga colgada no deja esperando para siempre', async () => {
    const { ctx } = contextoConRed(u => u.endsWith('dcBlocker.worklet.js') ? new Promise(() => {}) : Promise.resolve());
    const engine = new AudioEngine();
    engine.start({ audioContext: ctx });
    assert.equal(await engine.ensureWorkletReady(), true);
  });

  it('si la descarga lenta llega cuando ya se había pedido otra, vale la que llegue', async () => {
    const { ctx } = contextoConRed(u => {
      if (!u.includes('dcBlocker')) return Promise.resolve();
      // La segunda encuentra el procesador ya registrado, o se cae: no importa
      return u.includes('reintento') ? new Promise((_, no) => setTimeout(no, 30)) : new Promise(si => setTimeout(si, 60));
    });
    const engine = new AudioEngine();
    engine.start({ audioContext: ctx });
    assert.equal(await engine.ensureWorkletReady(), true);
  });
});

describe('forcePhysicalChannels', () => {
  it('reconstruye la salida aunque sólo cambie si va o no a los altavoces', () => {
    const engine = new AudioEngine();
    engine.start({ audioContext: createMockAudioContext({ maxChannelCount: 12 }) });
    const antes = engine.merger;
    engine.forcePhysicalChannels(12, null, true);
    assert.notStrictEqual(engine.merger, antes);
    assert.equal(engine.merger._calls.connect, 0, 'el multicanal nativo no va además a los altavoces');
    engine.forcePhysicalChannels(12, null, false);
    assert.equal(engine.merger._calls.connect, 1);
  });
});
