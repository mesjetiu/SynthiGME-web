/**
 * Las dieciséis salidas con el motor en C++ (motor/ventana.js), llevadas por la web tal cual es (multicanal.js): lo que le llega
 * al programa, en qué orden, y qué pasa si dice que no o no contesta. Sonando, motor/ventana.probar.mjs y nativo/tomas.mjs.
 */
import { describe, it, before, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { VENTANA } from '../../motor/ventana.js';
import { CONTEXTO } from '../../motor/contexto.js';

const espera = (ms) => new Promise(r => setTimeout(r, ms));
const PROPIAS = [{ kind: 'audiooutput', deviceId: 'otra', label: 'Otra' }], guardado = new Map();
/** Lo que hace Ajustes al elegir un modo (audioSettingsModal.js): lo guarda, y luego llama a quien lo pone */
const elegir = (modo) => guardado.set('synthigme-output-mode', modo);
let activarSalidas, pararSalidas, comoLatencyHint, ajustes, AudioEngine, ctx, di, mandado = [], contesta = (si) => si, app, fallos = [];

before(async () => {
  const g = globalThis;
  g.window = g; g.document = { baseURI: new URL('../../src/index.html', import.meta.url).href, body: null, addEventListener() {} };
  Object.defineProperty(g, 'localStorage', { configurable: true, value: { getItem: (k) => guardado.get(k) ?? null, setItem: (k, v) => guardado.set(k, String(v)), removeItem: (k) => guardado.delete(k) } });
  Object.defineProperty(g, 'navigator', { configurable: true, value: { userAgent: 'node', mediaDevices: { enumerateDevices: async () => [...PROPIAS] } } });
  for (const k of ['AudioContext', 'AudioWorkletNode', 'GainNode']) g[k] = class { constructor() { throw new Error(`${k} del navegador`); } };
  g.multicanalAPI = { posible: true, activo: false, fallo: (m) => fallos.push(m), dejar() {} };
  VENTANA(CONTEXTO, { hz: 48000, bloque: 256, tomas: true, alDecir: (f) => { di = f; }, alCaer() {}, mandar: (t) => {
    mandado.push(t);
    for (const [, si] of t.matchAll(/^! tomas (si|no)$/gm)) { const r = contesta(si === 'si'); if (r !== undefined) setTimeout(() => di([{ tomas: r }]), 5); }
  } });
  ({ activarSalidas, pararSalidas } = await import('../../src/assets/js/multicanal.js'));
  ({ comoLatencyHint } = await import('../../src/assets/js/utils/audio.js')); ({ AudioEngine } = await import('../../src/assets/js/core/engine.js'));
  ajustes = await import('../../src/assets/js/audioSetup.js');
  ctx = new g.AudioContext({ latencyHint: 'interactive' }); await ctx.resume();
});
beforeEach(async () => {
  await espera(10); mandado = []; fallos = []; contesta = (si) => si; multicanalAPI.activo = true; elegir('multichannel');
  const engine = { audioCtx: ctx, merger: ctx.createChannelMerger(2), canales: [], forcePhysicalChannels(n, nombres, suelta) {
    this.canales.push(n); this.merger.disconnect(); this.merger = ctx.createChannelMerger(n);
    if (!suelta) { ctx.destination.channelCount = n; this.merger.connect(ctx.destination); }
  } };
  engine.merger.connect(ctx.destination); app = { engine }; await espera(10); mandado.length = 0;
});

describe('las dieciséis salidas con el motor nuevo', () => {
  it('se piden, callado hasta que está todo montado, y lo montado llega en una sola tanda', async () => {
    const va = activarSalidas(app); await espera(0);
    while (!mandado.includes('! tomas si\n')) await espera(1);
    ctx.createGain(); await espera(1);                                  // algo de otro sitio, en medio: no puede subir el sonido antes
    assert.deepEqual(await va, { success: true }); await espera(10);
    assert.equal(mandado.length, 2, mandado.join('---\n')); assert.equal(mandado[0], '! tomas si\n');
    const t = mandado[1].trim().split('\n'); assert.equal(t.filter(x => x[0] === '@').length, 1); assert.match(t[0], /^@ /); assert.equal(t.at(-1), '! ya');
    assert.ok(t.includes('v 0 channelCount 16')); assert.ok(!t.includes('v 0 channelCount 8')); assert.ok(t.includes('v 0 channelInterpretation "discrete"'));
    const { sale } = app._multicanal; assert.ok(t.includes(`v ${sale.id} channelCount 16`)); assert.ok(t.includes(`+ ${app.engine.merger.id} 0 ${sale.id} 0`)); assert.ok(t.includes(`+ ${sale.id} 0 0 0`));
    mandado.length = 0; elegir('stereo'); await pararSalidas(app); await ctx.setSinkId(''); app.engine.forcePhysicalChannels(2, ['L', 'R'], false); await espera(10);
    assert.equal(mandado.length, 1); const v = mandado[0].split('\n'); assert.match(v[0], /^@ /); assert.equal(v[1], '! tomas no'); assert.ok(v.includes(`- ${sale.id} 0 0 0`)); assert.ok(v.includes('v 0 channelCount 2'));
    assert.equal(ctx.destination.maxChannelCount, 2);
  });
  it('diez veces seguidas, cada respuesta es de la suya', async () => {
    for (let i = 0; i < 10; i++) { elegir('multichannel'); assert.equal((await activarSalidas(app)).success, true); elegir('stereo'); await pararSalidas(app); await ctx.setSinkId(''); app.engine.forcePhysicalChannels(2); }
    await espera(20); assert.deepEqual(mandado.join('').match(/! tomas \w+/g), Array(10).fill(['! tomas si', '! tomas no']).flat()); assert.deepEqual(fallos, []);
  });
  it('si el programa dice que no, o no contesta, la web lo sabe, sigue en estéreo y no se pierde nada de en medio', async () => {
    for (const r of [false, undefined]) {
      mandado.length = 0; multicanalAPI.activo = true; contesta = () => r; const va = activarSalidas(app);
      while (!mandado.includes('! tomas si\n')) await espera(1);
      const g = ctx.createGain(), { success } = await va; await espera(10);
      assert.equal(success, false); assert.equal(app.engine.canales.at(-1), 2); assert.equal(app._multicanal, undefined);
      const t = mandado.join(''); assert.match(t, /! tomas no\n! ya/); assert.ok(t.includes(`n ${g.id} GainNode`)); assert.ok(!t.includes('channelCount 16'));
    }
    di([{ tomas: false }, { tomas: false }]);                           // las dos que no contestó, tarde: no son de las siguientes
    assert.equal(fallos.length, 2); assert.match(fallos[0], /no puede/); assert.match(fallos[1], /no contesta/);
  });
  it('con ellas puestas, otra tarjeta no se puede elegir, y se dice', async () => { await assert.rejects(ctx.setSinkId('otra'), { name: 'NotFoundError' }); });
});

// Lo mismo que antes de que hubiera dieciséis: las tres cosas de las que se fía la web para saber por dónde suena
describe('en estéreo, con el motor nuevo, todo como estaba', () => {
  beforeEach(async () => { elegir('stereo'); await ctx.setSinkId?.(''); });
  it('la latencia es la elegida, sin redondear a bloques de las tarjetas del multicanal', () => {
    assert.deepEqual(['interactive', 'balanced', 'playback', '0.1'].map(comoLatencyHint), ['interactive', 'balanced', 'playback', 0.1]);
    elegir('multichannel'); assert.equal(comoLatencyHint('balanced'), 1024 / 48000);
  });
  it('no hay con qué cambiar de tarjeta, y la web lo sabe', async () => {
    assert.equal(ctx.setSinkId, undefined);
    assert.equal((await AudioEngine.prototype.setOutputDevice.call({ audioCtx: ctx, physicalChannels: 2 }, 'otra')).success, false);
    elegir('multichannel'); assert.equal(typeof ctx.setSinkId, 'function');
  });
  it('la lista de tarjetas es la del sistema, sin las nuestras', async () => {
    assert.deepEqual(await navigator.mediaDevices.enumerateDevices(), PROPIAS);
    elegir('multichannel'); assert.equal((await navigator.mediaDevices.enumerateDevices()).length, 3);
  });
  it('a las dieciséis y de vuelta, como lo hace Ajustes, con otra tarjeta guardada: suenan los dos canales, sin avisos, y vuelve a estar como estaba', async () => {
    const avisos = [], puestas = [], { engine } = app; document.dispatchEvent = () => {};
    Object.assign(app, {
      audioSettingsModal: { selectedOutputDevice: 'otra', setOutputMode: (m) => { elegir(m); avisos.push(m); }, updatePhysicalChannels() {} }, _applyAllRoutingToEngine() {},
      inputAmplifiers: { isStarted: true }
    });
    Object.assign(engine, { physicalChannels: 2, _conectarAlDestino() {}, async _detectPhysicalChannels() { puestas.push(ctx.destination.maxChannelCount); return 2; }, setOutputDevice: AudioEngine.prototype.setOutputDevice });
    elegir('multichannel'); assert.equal(await ajustes.activateMultichannelOutput(app).then(r => r.success), true); assert.equal(multicanalAPI.activo, true);
    elegir('stereo'); await ajustes.deactivateMultichannelOutput(app); assert.equal(typeof ctx.setSinkId, 'function', 'hace falta hasta que se ha vuelto');
    await ajustes.volverALaTarjeta(app);
    assert.deepEqual(puestas, [2]); assert.equal(app._salidaPerdida, false); assert.deepEqual(avisos, []); assert.deepEqual(fallos, []);
    assert.equal(ctx.setSinkId, undefined); assert.equal(multicanalAPI.activo, false); assert.deepEqual(await navigator.mediaDevices.enumerateDevices(), PROPIAS);
  });
  it('si no se pueden abrir, se vuelve a los dos canales y a estar como estaba; y al elegirlas otra vez se pide volver a abrir', async () => {
    const puestas = [], { engine } = app; contesta = () => false;
    app.audioSettingsModal = { selectedOutputDevice: 'default' };
    Object.assign(engine, { physicalChannels: 2, async _detectPhysicalChannels() { puestas.push(ctx.destination.maxChannelCount); return 2; }, setOutputDevice: AudioEngine.prototype.setOutputDevice });
    elegir('multichannel'); assert.equal((await activarSalidas(app)).success, false); elegir('stereo'); await ajustes.volverALaTarjeta(app);
    assert.deepEqual(puestas, [2]); assert.equal(ctx.setSinkId, undefined); elegir('multichannel'); assert.equal(multicanalAPI.activo, false); assert.equal(ctx.setSinkId, undefined);
  });
  it('dejarlas mientras se abren no las da por fallidas', async () => {
    elegir('multichannel'); const va = activarSalidas(app); elegir('stereo'); assert.equal((await va).success, true); assert.deepEqual(fallos, []); await pararSalidas(app); await ctx.setSinkId('');
  });
});
