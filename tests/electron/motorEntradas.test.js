/**
 * Las catorce entradas y el micrófono con el motor en C++ (motor/ventana.js), llevados por la web tal cual es (multicanal.js y
 * audioSetup.js): lo que le llega al programa, en qué orden, y qué pasa si dice que no o no contesta. Sonando,
 * tests/nativo/tomas.test.js.
 */
import { describe, it, before, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { setFlagsFromString } from 'node:v8';
import { runInNewContext } from 'node:vm';
import { VENTANA } from '../../motor/ventana.js';
import { CONTEXTO } from '../../motor/contexto.js';

setFlagsFromString('--expose-gc'); const basura = runInNewContext('gc');
const espera = (ms) => new Promise(r => setTimeout(r, ms));
const guardado = new Map(), letreros = [], fallos = [];
let web, ajustes, ctx, di, mandado = [], app, contesta, tarda, micros = [];
/** Lo que se le ha pedido al programa de las entradas, en orden */
const pedido = () => mandado.join('').split('\n').filter(l => l.startsWith('! entradas'));
const hasta = async (f) => { for (let i = 0; i < 300; i++) { const x = f(); if (x) return x; await espera(1); } throw new Error(`no llega: ${mandado.join('---\n')}`); };

before(async () => {
  const g = globalThis, pieza = () => ({ style: {}, setAttribute() {}, remove() {}, set textContent(t) { letreros.push(t); } });
  g.window = g; g.document = { baseURI: new URL('../../src/index.html', import.meta.url).href, body: { appendChild: (x) => x }, addEventListener() {}, dispatchEvent() {}, getElementById: () => null, createElement: pieza };
  Object.defineProperty(g, 'localStorage', { configurable: true, value: { getItem: (k) => guardado.get(k) ?? null, setItem: (k, v) => guardado.set(k, String(v)), removeItem: (k) => guardado.delete(k) } });
  const getUserMedia = async ({ audio }) => {
    await micros.espera; const p = { label: micros.hay?.find(x => x.deviceId === (audio.deviceId?.exact ?? 'default')).label ?? micros.nombre ?? audio.deviceId?.exact ?? 'Micro de casa', parada: false, stop() { this.parada = true; }, getSettings: () => ({ channelCount: micros.canales ?? 2, ...(micros.hay && { deviceId: audio.deviceId?.exact ?? 'default' }) }), addEventListener() {} };
    micros.push(p); return { getTracks: () => [p], getAudioTracks: () => [p] };
  };
  Object.defineProperty(g, 'navigator', { configurable: true, value: { userAgent: 'node', mediaDevices: { enumerateDevices: async () => micros.hay ?? [], getUserMedia } } });
  for (const k of ['AudioContext', 'AudioWorkletNode', 'GainNode', 'MediaStreamAudioSourceNode']) g[k] = class { constructor() { throw new Error(`${k} del navegador`); } };
  g.multicanalAPI = { posible: true, activo: false, fallo: (m) => fallos.push(m), dejar() {}, abrirEntradas: () => Promise.reject(new Error('las de antes')), cerrarEntradas() { throw new Error('las de antes'); } };
  VENTANA(CONTEXTO, { hz: 48000, bloque: 256, tomas: true, alDecir: (f) => { di = f; }, alCaer() {}, mandar: (t) => {
    mandado.push(t);
    for (const [, que, x] of t.matchAll(/^! (tomas|entradas) (si|no|\d+)/gm)) { const r = contesta(que, que === 'tomas' ? x === 'si' : +x); if (r !== undefined) setTimeout(() => di([r?.de === undefined ? { [que]: r } : r]), tarda[que]); }
  } });
  web = await import('../../src/assets/js/multicanal.js'); ajustes = await import('../../src/assets/js/audioSetup.js');
  ctx = new g.AudioContext({ latencyHint: 'interactive' }); await ctx.resume();
});

beforeEach(async () => {
  await espera(20); contesta = (que, x) => x; tarda = { tomas: 2, entradas: 2 }; micros = []; multicanalAPI.activo = true; guardado.set('synthigme-output-mode', 'multichannel');
  if (app?._multichannelInputActive) await ajustes.deactivateMultichannelInput(app);
  app?._disconnectSystemAudioInput();
  const amplis = Array.from({ length: 8 }, () => ctx.createGain());
  app = {
    engine: { audioCtx: ctx }, _multicanal: { entradas: [] }, amplis, inputAmplifiers: { isStarted: true, start() {}, getInputNode: (i) => amplis[i] }, _generateInputLabels: () => [],
    audioSettingsModal: null,
    // Como app.js
    _disconnectSystemAudioInput() {
      this._systemAudioStream?.getTracks().forEach(t => t.stop()); this._systemAudioStream = null;
      this._systemAudioSource?.disconnect(); this._systemAudioSource = null;
      this._inputRoutingGains?.forEach(f => f.forEach(x => x.disconnect())); this._inputRoutingGains = null; this._systemAudioSplitter?.disconnect(); this._systemAudioSplitter = null; this._systemAudioConnected = false;
    },
    async _reconnectSystemAudioInput(id) { this._disconnectSystemAudioInput(); await ajustes.ensureSystemAudioInput(this, id); }
  };
  await espera(20); mandado = []; letreros.length = fallos.length = 0;
});

describe('las catorce entradas con el motor nuevo', () => {
  it('se piden, y cada toma llega por su canal y por ningún otro', async () => {
    assert.deepEqual(await ajustes.activateMultichannelInput(app), { success: true }); await espera(5);
    assert.deepEqual(pedido(), ['! entradas 14']);
    const l = mandado.join('').split('\n'), fuente = l.filter(x => x.includes('MediaStreamAudioSourceNode')); assert.equal(fuente.length, 1); assert.match(fuente[0], / canales=14$/);
    assert.ok(!l.some(x => x.includes('worklet')));
    const unen = l.filter(x => x[0] === '+').map(x => x.split(' ').slice(1)), es = (id, que) => l.some(x => x.startsWith(`n ${id} ${que}`));
    /** A qué ampli llega el canal `k` de la fuente: por el que abre, el que junta y el que abre otra vez */
    const sigue = (id, k) => unen.filter(([de, s]) => de === id && +s === k).flatMap(([, , a, e]) => (es(a, 'ChannelMerger') ? unen.filter(([d]) => d === a).flatMap(([, , b]) => sigue(b, +e)) : [a]));
    const entra = unen.find(([de]) => de === fuente[0].split(' ')[1]); assert.ok(es(entra[2], 'ChannelSplitter'));
    for (let k = 0; k < 14; k++) {
      const suyas = sigue(entra[2], k), filas = app._inputMcRoutingGains.map(f => f.map(g => String(g.id)));
      assert.ok(suyas.length >= 8, `la toma ${k} no llega`); assert.deepEqual(filas.map(f => f.every(x => suyas.includes(x))), filas.map((_, i) => i === k), `la toma ${k}`); assert.ok(filas.every((f, i) => i === k || !f.some(x => suyas.includes(x))));
    }
    mandado = []; await ajustes.deactivateMultichannelInput(app); await espera(5); assert.deepEqual(pedido(), ['! entradas 0']); assert.ok(mandado.join('').includes(`- ${entra[0]} 0 ${entra[2]} 0`));
  });

  it('diez veces seguidas, cada respuesta es de la suya, y no queda nada colgando', async () => {
    // Las que siguen vivas al otro lado, con lo que la página ha olvidado ya recogido
    const limpia = async () => { for (let i = 0; i < 6; i++) { await espera(2); basura(); } await espera(5); };
    const vivas = new Set(), cuenta = () => { for (const x of mandado.splice(0).join('').split('\n')) { const [q, id] = x.split(' '); if (q === 'n') vivas.add(id); if (q === 'x') vivas.delete(id); } return vivas.size; };
    let tras; const pedidos = [];
    for (let i = 0; i < 10; i++) {
      assert.equal((await ajustes.activateMultichannelInput(app)).success, true); await ajustes.deactivateMultichannelInput(app); app._multicanal.entradas = []; await limpia(); pedidos.push(...pedido()); const n = cuenta();
      if (i === 0) tras = n;
      assert.ok(n <= tras, `${n} piezas tras ${i + 1} veces; con una, ${tras}`);
    }
    assert.deepEqual(pedidos, Array(10).fill(['! entradas 14', '! entradas 0']).flat()); assert.deepEqual(letreros, []);
  });

  it('las respuestas de las salidas y las de las entradas no se confunden, lleguen como lleguen', async () => {
    const engine = app.engine; Object.assign(engine, { merger: ctx.createChannelMerger(2), forcePhysicalChannels() {} });
    for (const [t, e] of [[30, 2], [2, 30]]) {
      const quien = { engine }; assert.equal((await web.activarSalidas(quien)).success, true); await espera(5); mandado = []; tarda = { tomas: t, entradas: e }; contesta = (que, x) => (que === 'entradas' && x ? false : x);
      // Se vuelve a estéreo y se piden las catorce a la vez: `tomas` dice que no quedan, y `entradas`, que no puede
      const errores = [], dice = console.error; console.error = (...x) => errores.push(x.join(' '));
      try { const para = web.pararSalidas(quien), va = ajustes.activateMultichannelInput(app); const r = await va; await para; await espera(40); assert.equal(r.success, false); assert.match(r.error, /no puede abrir las catorce/); } finally { console.error = dice; }
      assert.deepEqual(errores.filter(x => x.includes('estéreo')), []); contesta = (que, x) => x;
      const si = ajustes.activateMultichannelInput(app), otra = web.activarSalidas({ engine }); assert.equal((await otra).success, true); assert.equal((await si).success, true); await ajustes.deactivateMultichannelInput(app); await espera(40);
    }
  });

  it('si el programa dice que no, o no contesta, la web lo sabe; lo que llegue tarde no es de la siguiente', async () => {
    for (const r of [false, undefined]) {
      mandado = []; contesta = (que, x) => (r === undefined ? r : x === 14 ? r : x);
      const { success, error } = await ajustes.activateMultichannelInput(app); assert.equal(success, false); assert.match(error, r === false ? /no puede/ : /no contesta/);
      await espera(5); assert.deepEqual(pedido(), ['! entradas 14', '! entradas 0']); assert.ok(!mandado.join('').includes('MediaStreamAudioSourceNode')); assert.ok(!app._multichannelInputActive);
    }
    // El programa contesta siempre, y en orden: a las dos que no contestó, tarde, cuando ya se ha pedido otra vez
    contesta = () => undefined; const va = ajustes.activateMultichannelInput(app); await espera(5); di([{ entradas: false }]); di([{ entradas: 0 }]); let ya = false; va.then(() => { ya = true; }); await espera(5); assert.equal(ya, false);
    di([{ entradas: 14 }]); assert.equal((await va).success, true); contesta = (que, x) => x;
  });
});

describe('el micrófono con el motor nuevo', () => {
  it('se pide por su nombre al hacer la fuente, y se suelta al soltarla', async () => {
    micros.nombre = 'Micro\nde   clase'; await ajustes.ensureSystemAudioInput(app); await espera(5); assert.deepEqual(pedido(), ['! entradas 2 Micro de clase']);
    const l = mandado.join('').split('\n'); assert.equal(l.filter(x => x.includes('MediaStreamAudioSourceNode canales=2')).length, 1); assert.ok(l.findIndex(x => x.startsWith('! entradas')) < l.findIndex(x => x.includes('MediaStream')), 'delante de su fuente');
    mandado = []; app._disconnectSystemAudioInput(); await espera(5); assert.deepEqual(pedido(), ['! entradas 0']); assert.deepEqual(letreros, []);
    mandado = []; micros.nombre = ''; micros.canales = 1; await ajustes.ensureSystemAudioInput(app); await espera(5); assert.deepEqual(pedido(), ['! entradas 2']);
  });
  it('al cambiar de micrófono, se queda el segundo', async () => {
    await ajustes.ensureSystemAudioInput(app); await app._reconnectSystemAudioInput('Otro'); await espera(5); assert.deepEqual(pedido(), ['! entradas 2 Micro de casa', '! entradas 0', '! entradas 2 Otro']);
  });
  it('poner las catorce y quitarlas no lo deja sordo, diez veces', async () => {
    await ajustes.ensureSystemAudioInput(app);
    for (let i = 0; i < 10; i++) { assert.equal((await ajustes.activateMultichannelInput(app)).success, true); assert.equal(app._systemAudioSource, null); await ajustes.deactivateMultichannelInput(app); assert.ok(app._systemAudioSource); await espera(5); }
    const m = '! entradas 2 Micro de casa'; assert.equal(pedido()[0], m); assert.deepEqual(pedido().slice(1), Array(10).fill(['! entradas 14', '! entradas 0', m]).flat());
  });
  it('si llega mientras se abren las catorce, no se las quita; y al soltarlo, tampoco', async () => {
    tarda.entradas = 20; const va = ajustes.activateMultichannelInput(app); await hasta(() => pedido().length);
    await ajustes.ensureSystemAudioInput(app); assert.ok(app._systemAudioSource); assert.equal((await va).success, true); assert.equal(app._systemAudioSource, null); await espera(5); assert.deepEqual(pedido(), ['! entradas 14']);
  });
  it('si las catorce no se pueden abrir, se sigue con él', async () => {
    await ajustes.ensureSystemAudioInput(app); contesta = (que, x) => (x === 14 ? false : x);
    assert.equal((await ajustes.activateMultichannelInput(app)).success, false); await espera(5); assert.ok(app._systemAudioSource); assert.equal(pedido().at(-1), '! entradas 2 Micro de casa');
  });
  it('si llega mientras se montan las dieciséis, espera a lo que se monta y va detrás: el sonido no sube antes', async () => {
    const engine = Object.assign(app.engine, { merger: ctx.createChannelMerger(2), forcePhysicalChannels() {} }); tarda.tomas = 20; const quien = { engine }, va = web.activarSalidas(quien); await hasta(() => mandado.includes('! tomas si\n'));
    await ajustes.ensureSystemAudioInput(app); await espera(5); assert.deepEqual(pedido(), []); assert.equal((await va).success, true); await espera(5);
    const tras = mandado.slice(mandado.indexOf('! tomas si\n') + 1); assert.equal(tras.length, 1); const l = tras[0].trim().split('\n'); assert.deepEqual(l.slice(-2), ['! entradas 2 Micro de casa', '! ya']); await web.pararSalidas(quien);
  });
  it('si el programa dice que no, o no contesta, lo dice la ventana', async () => {
    for (const r of [false, undefined]) { letreros.length = 0; contesta = (que, x) => (x ? r : x); await app._reconnectSystemAudioInput('Otro'); await espera(r === false ? 10 : 3100); assert.equal(letreros.length, 1); assert.match(letreros[0], r === false ? /micrófono.*no puede/ : /micrófono.*no contesta/); }
    di([{ entradas: 2 }]);
  });
  describe('es el que se ha elegido, o se dice', () => {
    const micro = (deviceId, label) => ({ kind: 'audioinput', deviceId, label }), dice = (de, iguales = 1, orden = 1) => (que, x) => (x === 2 ? { entradas: 2, de, iguales, orden } : x);
    const elige = async (id, hay, responde) => { mandado = []; letreros.length = 0; micros.hay = hay; contesta = responde; await app._reconnectSystemAudioInput(id); await espera(8); return [pedido().at(-1), ...letreros]; };
    const LISTA = [micro('default', 'Default'), { ...micro('s', 'Micro'), kind: 'audiooutput' }, micro('a', 'Micro'), micro('b', 'Micro  2'), micro('p', 'Par'), micro('q', 'Par')];
    it('si entra él, no se dice nada', async () => { assert.deepEqual(await elige('a', LISTA, dice('Micro')), ['! entradas 2 Micro']); assert.deepEqual(await elige('b', LISTA, dice('Micro 2')), ['! entradas 2 Micro 2']); });
    it('el de por defecto se pide sin nombre, se llame «Default» o como sea, y si entra alguno no avisa', async () => {
      assert.deepEqual(await elige('default', LISTA, dice('Micro 2', 0)), ['! entradas 2']);
      assert.deepEqual(await elige('default', [micro('default', 'Por defecto'), micro('a', 'Micro')], dice('Micro', 0)), ['! entradas 2']);
      assert.deepEqual(await elige('x', [micro('x', 'Default')], dice('Default')), ['! entradas 2 Default']);      // uno que se llama así
    });
    it('de dos iguales se pide el que es, y se dice que no es seguro', async () => {
      const [a, m] = await elige('q', LISTA, dice('Par', 2, 2)); assert.equal(a, '! entradas 2:2 Par'); assert.match(m, /Hay 2 micrófonos que se llaman «Par».*entra el 2\.º/);
      const [b, n] = await elige('p', LISTA, dice('Par', 2, 1)); assert.equal(b, '! entradas 2:1 Par'); assert.match(n, /entra el 1\.º/);
      // Cada uno está en su sitio aunque el programa no los distinga: también se dice
      assert.match((await elige('q', LISTA, dice('Par', 1, 1)))[1], /«Par».*entra el 1\.º/);
    });
    it('si entra otro, o no entra nadie, se dice quién', async () => {
      assert.match((await elige('a', LISTA, dice('Casa', 0)))[1], /No se encuentra el micrófono «Micro»: entra «Casa»/);
      assert.match((await elige('a', LISTA, dice('', 0, 0)))[1], /El micrófono no entra: no se encuentra «Micro»/);
      assert.match((await elige('default', [micro('default', 'Default')], dice('', 0, 0)))[1], /El micrófono no entra: no se encuentra el de por defecto/);
    });
    it('si la lista falla, se pide por su nombre, como siempre', async () => { const l = [micro('a', 'Micro')]; l.filter = () => { throw new Error('sin lista'); }; assert.deepEqual(await elige('a', l, dice('Micro')), ['! entradas 2 Micro']); });
    it('lo que conteste de uno que ya se ha soltado no se dice', async () => { tarda.entradas = 15; micros.hay = LISTA; contesta = dice('Casa', 0); await app._reconnectSystemAudioInput('a'); app._disconnectSystemAudioInput(); await espera(40); assert.deepEqual(letreros, []); });
  });
  it('sin micrófono, al programa no se le pide nada', async () => { ctx.createGain().connect(ctx.destination); await espera(5); assert.deepEqual(pedido(), []); assert.ok(mandado.length); });
});
