/**
 * Las catorce entradas y el micrófono con el motor en C++ (motor/ventana.js), llevados por la web tal cual es (multicanal.js y
 * audioSetup.js): lo que le llega al programa, en qué orden, y qué pasa si dice que no o no contesta. Sonando,
 * tests/nativo/tomas.test.js.
 */
import { describe, it, before, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { setFlagsFromString } from 'node:v8';
import { runInNewContext } from 'node:vm';
import { EventEmitter } from 'node:events';
import { createRequire } from 'node:module';
import { VENTANA } from '../../motor/ventana.js';
import { CONTEXTO } from '../../motor/contexto.js';

const { MicroDelSistema } = createRequire(import.meta.url)('../../electron/microDelSistema.cjs');

setFlagsFromString('--expose-gc'); const basura = runInNewContext('gc');
const espera = (ms) => new Promise(r => setTimeout(r, ms));
const guardado = new Map(), letreros = [], fallos = [];
let web, ajustes, ctx, di, mandado = [], app, contesta, tarda, micros = [], sistema = null, cambia = () => {};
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
  VENTANA(CONTEXTO, { hz: 48000, bloque: 256, tomas: true, alDecir: (f) => { di = f; }, alCaer() {}, microDelSistema: async () => sistema?.cual() ?? null, alCambiarMicro: (f) => { cambia = f; }, mandar: (t) => {
    mandado.push(t);
    for (const [, que, x] of t.matchAll(/^! (tomas|entradas) (si|no|\d+)/gm)) { const r = contesta(que, que === 'tomas' ? x === 'si' : +x); if (r !== undefined) setTimeout(() => di([Object(r) === r ? r : { [que]: r }]), tarda[que]); }
  } });
  web = await import('../../src/assets/js/multicanal.js'); ajustes = await import('../../src/assets/js/audioSetup.js');
  ctx = new g.AudioContext({ latencyHint: 'interactive' }); await ctx.resume();
});

beforeEach(async () => {
  await espera(20); contesta = (que, x) => x; tarda = { tomas: 2, entradas: 2 }; micros = []; multicanalAPI.activo = true; guardado.set('synthigme-output-mode', 'multichannel');
  if (app?._multichannelInputActive) await ajustes.deactivateMultichannelInput(app);
  app?._disconnectSystemAudioInput(); sistema?.parar(); sistema = null;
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

/** Un PipeWire de mentira: lo que cuenta `pw-dump -m`. Los micrófonos, { nodo: descripción }, en el orden en que llegan; los números van al revés, que se vuelven a usar */
class PwDump extends EventEmitter {
  constructor(micros, puesto, mas = {}) { super(); this.micros = micros; this.mas = mas; this.stdout = Object.assign(new EventEmitter(), { setEncoding() {} }); this.veces = 0; setTimeout(() => this.cuenta([...Object.keys(micros).flatMap(k => this.nodo(k)), ...this.suena(), this.puesto(puesto)]), 5); }
  cuenta(lista) { this.stdout.emit('data', `${JSON.stringify(lista, null, 2)}\n`); }
  num(nodo) { return 900 - 10 * Object.keys(this.micros).indexOf(nodo); }
  de(id, nodo, descripcion, serie, mas = {}) { return [{ id, type: 'PipeWire:Interface:Node', info: { props: { 'node.name': nodo, 'node.description': descripcion, 'media.class': 'Audio/Source' } } },
    ...['FL', 'FR'].map((c, k) => ({ id: id + 1 + k, type: 'PipeWire:Interface:Port', info: { direction: 'output', props: { 'node.id': id, 'port.name': `capture_${c}`, 'port.id': k, 'format.dsp': '32 bit float mono audio', 'object.serial': serie + k, ...mas } } }))]; }
  nodo(k) { return this.de(this.num(k), k, this.micros[k], 2000 - this.num(k) + 1000 * this.veces, this.mas); }
  /** Lo que suena por unos cascos, que se llaman como un micrófono: no es un micrófono */
  suena() { return this.de(300, 'cascos', 'Micro  B', 1, { 'port.monitor': true }); }
  puesto(nodo) { return { id: 5, type: 'PipeWire:Interface:Metadata', metadata: [{ key: 'default.audio.source', value: { name: nodo } }] }; }
  quita(k) { this.cuenta([1, 2, 0].map(x => ({ id: this.num(k) + x, info: null }))); }
  vuelve(k) { this.veces++; this.cuenta(this.nodo(k)); }
  kill() {}
}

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
    it('el de por defecto, si no se sabe cuál es, se pide sin nombre, se llame «Default» o como sea, y se dice quién entra', async () => {
      const [a, m] = await elige('default', LISTA, dice('Micro 2', 0)); assert.equal(a, '! entradas 2'); assert.match(m, /No se sabe qué micrófono tiene puesto el sistema: entra «Micro 2»/);
      assert.equal((await elige('default', [micro('default', 'Por defecto'), micro('a', 'Micro')], dice('Micro', 0)))[0], '! entradas 2');
      assert.deepEqual(await elige('x', [micro('x', 'Default')], dice('Default')), ['! entradas 2 Default']);      // uno que se llama así
    });
    describe('el de por defecto es el que tiene puesto el sistema', () => {
      const DEFECTO = [micro('default', 'Default'), micro('a', 'Micro A'), micro('b', 'Micro B')]; let pw = null;
      const con = (...a) => { sistema = new MicroDelSistema({ alCambiar: (el) => cambia(el), lanzar: () => (pw = new PwDump(...a)) }); };
      it('con dos, entra el segundo si es el puesto, y no se dice nada', async () => {
        con({ a: 'Micro A', b: 'Micro  B' }, 'b'); assert.deepEqual(await elige('default', DEFECTO, dice('Micro B')), ['! entradas 2 Micro B']);
        await espera(500); assert.deepEqual(pedido(), ['! entradas 2 Micro B'], 'y una sola vez');
      });
      it('si se cambia en el sistema, entra el nuevo; si es el mismo, no se toca', async () => {
        con({ a: 'Micro A', b: 'Micro B' }, 'b'); await elige('default', DEFECTO, dice('Micro B')); mandado = []; contesta = dice('Micro A');
        pw.cuenta([pw.puesto('a')]); await espera(500); assert.deepEqual(pedido(), ['! entradas 2 Micro A']);
        pw.cuenta([pw.puesto('b')]); pw.cuenta([pw.puesto('a')]); await espera(500); assert.deepEqual(pedido(), ['! entradas 2 Micro A']);
        app._disconnectSystemAudioInput(); await espera(8); mandado = []; pw.cuenta([pw.puesto('b')]); await espera(500); assert.deepEqual(pedido(), []);      // suelto, no entra nadie
        await app._reconnectSystemAudioInput('default'); await espera(8); assert.deepEqual(pedido(), ['! entradas 2 Micro B']);
        await app._reconnectSystemAudioInput('a'); await espera(8); mandado = []; pw.cuenta([pw.puesto('a')]); await espera(500); assert.deepEqual(pedido(), []);      // elegido uno, manda ese
        assert.deepEqual(letreros, []);
      });
      it('si se desenchufa entra el que ponga el sistema, y si vuelve él, se une otra vez aunque se llame igual', async () => {
        con({ a: 'Micro A', b: 'Micro B' }, 'b'); await elige('default', DEFECTO, dice('Micro B')); mandado = [];
        pw.quita('b'); await espera(100); pw.cuenta([pw.puesto('a')]); await espera(500); assert.deepEqual(pedido(), ['! entradas 2 Micro A']);
        pw.vuelve('b'); pw.cuenta([pw.puesto('b')]); await espera(500); assert.deepEqual(pedido().slice(1), ['! entradas 2 Micro B']);
        pw.quita('b'); pw.vuelve('b'); await espera(500); assert.deepEqual(pedido().slice(2), ['! entradas 2 Micro B']);
      });
      it('si hay otro que se llama igual, se pide por su orden de llegada, y se dice', async () => {
        con({ a: 'Par', x: 'Otro', b: 'Par' }, 'b'); const [o, m] = await elige('default', DEFECTO, dice('Par', 2, 2)); assert.equal(o, '! entradas 2:2 Par'); assert.match(m, /Hay 2 micrófonos que se llaman «Par».*entra el 2\.º/);
      });
      it('si no se ve ni el puesto ni el que lo sustituye, se dice las dos veces; y si no cambia, no se repite', async () => {
        // Un null-audio-sink hecho micrófono da por monitores las tomas por las que se le oye, y esas no se cuentan
        con({ a: 'Micro A', b: 'Micro B' }, 'b', { 'port.monitor': true }); const [o, m] = await elige('default', DEFECTO, dice('', 0, 0)); assert.equal(o, '! entradas 2'); assert.match(m, /no se encuentra el de por defecto/);
        await espera(500); letreros.length = 0; pw.cuenta([pw.puesto('a')]); await espera(500); assert.equal(letreros.length, 1); assert.match(letreros[0], /no se encuentra el de por defecto/);
        pw.cuenta([pw.puesto('b')]); pw.cuenta([pw.puesto('a')]); await espera(500); assert.equal(letreros.length, 1);
      });
      it('sin pw-dump, entra el que dé el programa y se dice cuál; y se vuelve a probar la próxima vez', async () => {
        const dice0 = console.error; console.error = () => {}; let veces = 0;
        try {
          sistema = new MicroDelSistema({ alCambiar: (el) => cambia(el), lanzar: () => { veces++; const p = new PwDump({}, ''); p.cuenta = () => {}; setTimeout(() => p.emit('error', new Error('spawn pw-dump ENOENT')), 2); return p; } });
          for (const n of [1, 2]) { const [o, m] = await elige('default', DEFECTO, dice('Casa', 0)); assert.equal(o, '! entradas 2'); assert.match(m, /No se sabe qué micrófono tiene puesto el sistema: entra «Casa»/); assert.equal(veces, n); }
        } finally { console.error = dice0; }
      });
      it('si pw-dump tarda, entra uno, se dice, y al saberlo se cambia', async () => {
        con({ a: 'Micro A', b: 'Micro B' }, 'b'); const cual = sistema.cual(), { cuenta } = pw; let lista; pw.cuenta = (l) => { lista = l; }; assert.equal(await cual, null);
        const [o, m] = await elige('default', DEFECTO, dice('Casa', 0)); assert.equal(o, '! entradas 2'); assert.match(m, /entra «Casa»/);
        contesta = dice('Micro B'); mandado = []; cuenta.call(pw, lista); await espera(500); assert.deepEqual(pedido(), ['! entradas 2 Micro B']);
      });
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
    it('si el nuevo no se puede abrir y sigue el de antes, se dice cuál sigue', async () => {
      const no = (que, x) => (x ? { entradas: false, sigue: 'Micro 2' } : x);
      assert.match((await elige('a', LISTA, no))[1], /no se ha podido abrir «Micro», y sigue el de antes, «Micro 2»/);
      assert.match((await elige('default', [micro('default', 'Default')], no))[1], /no se ha podido abrir el de por defecto, y sigue el de antes, «Micro 2»/);
    });
    it('si la lista falla, se pide por su nombre, como siempre', async () => { const l = [micro('a', 'Micro')]; l.filter = () => { throw new Error('sin lista'); }; assert.deepEqual(await elige('a', l, dice('Micro')), ['! entradas 2 Micro']); });
    it('lo que conteste de uno que ya se ha soltado no se dice', async () => { tarda.entradas = 15; micros.hay = LISTA; contesta = dice('Casa', 0); await app._reconnectSystemAudioInput('a'); app._disconnectSystemAudioInput(); await espera(40); assert.deepEqual(letreros, []); });
  });
  it('sin micrófono, al programa no se le pide nada', async () => { ctx.createGain().connect(ctx.destination); await espera(5); assert.deepEqual(pedido(), []); assert.ok(mandado.length); });
});
