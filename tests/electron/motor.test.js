/**
 * El motor en C++ en la aplicación de escritorio (electron/motor.cjs y motor/ventana.js), sin abrir Electron: que sin
 * SYNTHIGME_MOTOR=1 no haya nada de él, y con ella, la ventana y el programa unidos. Con la aplicación de verdad:
 * motor/ventana.probar.mjs.
 */
import { describe, it, after, afterEach, before, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { EventEmitter } from 'node:events';
import { createRequire } from 'node:module';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PassThrough } from 'node:stream';

const require = createRequire(import.meta.url), { Motor, pedido } = require('../../electron/motor.cjs');
const espera = (ms = 0) => new Promise(r => setTimeout(r, ms));
let datos, programa, errores, avisos;
before(() => { datos = mkdtempSync(join(tmpdir(), 'synthi-motor-')); programa = join(datos, 'synthigme-sonido'); writeFileSync(programa, ''); });
after(() => rmSync(datos, { recursive: true, force: true }));
beforeEach(() => { errores = console.error; avisos = console.log; console.error = console.log = () => {}; });
afterEach(() => { console.error = errores; console.log = avisos; });

/** main.cjs con un Electron de mentira: la ventana que abre, los canales que atiende y lo que da su servidor. */
async function aplicacion(entorno) {
  const oye = {}, ventanas = [], nada = () => {}, vacia = async () => {}; let sirve;
  const app = Object.assign(new EventEmitter(), { getPath: () => datos, getVersion: () => '0', setName: nada, commandLine: { hasSwitch: () => false, appendSwitch: nada }, whenReady: () => Promise.resolve(), requestSingleInstanceLock: () => true, quit: nada, exit: nada });
  class Ventana extends EventEmitter {
    constructor(o) { super(); this.o = o; this.webContents = Object.assign(new EventEmitter(), { send: nada, setWindowOpenHandler: nada }); ventanas.push(this); }
    loadURL() { return Promise.resolve(); } isDestroyed() { return false; } setTitle() {} static getAllWindows() { return ventanas; }
  }
  const electron = { app, BrowserWindow: Ventana, ipcMain: { on: (c, f) => { oye[c] = f; }, handle: (c, f) => { oye[c] = f; } }, powerSaveBlocker: {}, globalShortcut: { register: nada, unregisterAll: nada },
    session: { defaultSession: { on: nada, setPermissionRequestHandler: nada, clearCache: vacia, clearCodeCaches: vacia, clearStorageData: vacia } }, Menu: { buildFromTemplate: (p) => p, setApplicationMenu: nada }, dialog: { showErrorBox: nada } };
  const http = require('http'), { createServer } = http, antes = { ...process.env }, ruta = require.resolve('electron'), main = require.resolve('../../electron/main.cjs');
  const quejas = ['uncaughtException', 'unhandledRejection'].map(q => [q, process.listeners(q)]);
  http.createServer = (f) => { sirve = f; return Object.assign(new EventEmitter(), { close: nada, listen: (p, ip, bien) => queueMicrotask(bien) }); };
  require.cache[ruta] = { id: ruta, filename: ruta, loaded: true, exports: electron }; delete require.cache[main]; delete process.env.SYNTHIGME_MOTOR; Object.assign(process.env, entorno);
  try { require(main); for (let i = 0; i < 20; i++) await new Promise(r => setImmediate(r)); }
  finally {
    http.createServer = createServer; delete require.cache[ruta]; delete require.cache[main]; for (const k of Object.keys(process.env)) if (!(k in antes)) delete process.env[k]; Object.assign(process.env, antes);
    for (const [q, l] of quejas) for (const f of process.listeners(q)) if (!l.includes(f)) process.off(q, f);
  }
  const da = (url) => { const r = {}; sirve({ url }, { writeHead: (c, h) => { r.codigo = c; r.tipo = h?.['Content-Type']; }, end: (t) => { r.texto = String(t); } }); return r; };
  return { oye, prefs: ventanas[0].o.webPreferences, da };
}
/** preload.cjs en una página de mentira. */
function preload(argv) {
  const pedidos = [], ipcRenderer = { sendSync: (c) => { pedidos.push(c); return c === 'motor:abrir' ? { hz: 44100 } : { posible: true, activo: true }; }, send: (...a) => pedidos.push(a), on() {}, invoke() {} }, window = {};
  vm.runInNewContext(readFileSync('electron/preload.cjs', 'utf8'), { window, process: { argv, platform: 'linux' }, require: () => ({ ipcRenderer }) });
  return { window, pedidos };
}

describe('sin SYNTHIGME_MOTOR, la aplicación de siempre', () => {
  it('ni programa, ni canales, ni guion, ni nada en la ventana', async () => {
    for (const e of [{}, { SYNTHIGME_MOTOR: '' }, { SYNTHIGME_MOTOR: '0' }]) assert.equal(pedido(e), false);
    const { oye, prefs, da } = await aplicacion({ SYNTHIGME_SONIDO: programa });
    assert.deepEqual(Object.keys(oye).filter(c => c.startsWith('motor')), []); assert.ok(oye['sonidoNativo:encender']);
    assert.ok(!('additionalArguments' in prefs)); assert.equal(da('/motor.js').codigo, 404);
    const { window, pedidos } = preload(['electron']);
    assert.ok(!('motorAPI' in window)); assert.ok(!pedidos.includes('motor:abrir')); assert.equal(window.sonidoNativoAPI.posible, true); assert.equal(window.multicanalAPI.activo, true);
  });
});

describe('con SYNTHIGME_MOTOR=1', () => {
  it('la ventana lo pide, el servidor da el guion, y las dieciséis salidas las pone él, sin la voz suelta ni volver a abrir', async () => {
    const { oye, prefs, da } = await aplicacion({ SYNTHIGME_MOTOR: '1', SYNTHIGME_SONIDO: join(datos, 'no-está') });
    assert.deepEqual(prefs.additionalArguments, ['--synthigme-motor']);
    const g = da('/motor.js?1'); assert.equal(g.codigo, 200); assert.equal(g.tipo, 'application/javascript'); assert.doesNotMatch(g.texto, /^export /m); new vm.Script(g.texto);
    const e = {}; await oye['motor:abrir'](e); assert.deepEqual(e.returnValue, { error: 'no está el programa' });
    const { window } = preload(['electron', '--synthigme-motor']);
    assert.equal(window.motorAPI.hz, 44100); assert.equal(window.sonidoNativoAPI.posible, false); assert.ok(window.motorAPI.tomas && window.multicanalAPI.posible); assert.equal(window.multicanalAPI.activo, false, 'en estéreo, hasta que se elijan (motor/ventana.js)'); await assert.rejects(window.multicanalAPI.abrirEntradas(), { message: /catorce entradas/ });
  });
  it('el guion va antes que nada de la web, y en el instalador también', () => {
    const html = new Motor({ env: {} }).pagina(readFileSync('src/index.html'));
    assert.ok(html.indexOf('./motor.js') > 0 && html.indexOf('./motor.js') < html.indexOf('arranque.js'));
    const { build } = JSON.parse(readFileSync('package.json', 'utf8')); for (const f of ['motor/contexto.js', 'motor/ventana.js']) assert.ok(build.files.includes(f), f);
  });
});

describe('el programa del motor', () => {
  const nuevo = (o = {}) => {
    const dichos = [], caidas = [], van = [];
    const m = new Motor({ env: { SYNTHIGME_SONIDO: programa, SYNTHIGME_SONIDO_OPCIONES: '--salida nada' }, plataforma: 'linux', plazo: 60, gracia: 40, alDecir: (l) => dichos.push(l), alCaer: (x) => caidas.push(x), ...o,
      spawn: (f, args) => {
        const p = Object.assign(new EventEmitter(), { pid: 999999999, args, recibido: '', stdin: new PassThrough(), stdout: new PassThrough(), kill() { p.morir(null, 'SIGKILL'); }, morir(...a) { p.emit('exit', ...a); p.stdout.end(); setTimeout(() => p.emit('close', ...a), 15); } });
        p.stdin.on('data', (d) => { p.recibido += d; if (/^! fin$/m.test(p.recibido)) p.morir(0, null); }); van.push(p); if (!o.mudo) p.stdout.write(`{"listo":{"hz":44100,"bloque":256,"vez":${van.length}}}\n`); return p;
      } });
    return { m, dichos, caidas, van };
  };
  it('lleva el grafo, da su frecuencia, pasa las órdenes tal cual y junta lo que contesta', async () => {
    const { m, dichos, van } = nuevo(); m.encender();
    assert.equal((await m.paraLaPagina()).hz, 44100); assert.equal(van.length, 1); assert.deepEqual(van[0].args, ['--grafo', '--bloque', '256', '--salida', 'nada']);
    m.ordenes('@ 0\nd 1 f32 AA==\n! ya\n'); van[0].stdout.write('{"hora":2}\n{"id":3,"type":"quieto"}\n{"ho'); await espera(5); van[0].stdout.write('ra":4}\n'); await espera(5);
    assert.equal(van[0].recibido, '@ 0\nd 1 f32 AA==\n! ya\n'); assert.deepEqual(dichos, [[{ hora: 2 }, { id: 3, type: 'quieto' }], [{ hora: 4 }]]);
  });
  it('otra página, otro programa, cuando el de antes se ha ido', async () => {
    const { m, caidas, van } = nuevo(); m.encender(); await m.paraLaPagina(); let ido = false; van[0].once('close', () => { ido = true; });
    const otro = await m.paraLaPagina(); assert.equal(ido, true); assert.equal(otro.vez, 2); assert.deepEqual(caidas, []); assert.equal(van.length, 2);
  });
  it('si no arranca o se cae, se sabe por qué', async () => {
    const { m, caidas } = nuevo({ mudo: true }); assert.deepEqual(await m.paraLaPagina(), { error: 'no ha contestado a tiempo' }); assert.equal(caidas.length, 1);
    const b = nuevo(); await b.m.paraLaPagina(); b.van[0].morir(3, null); await espera(30); assert.deepEqual(b.caidas, ['se ha cerrado solo (código 3)']);
  });
});

describe('la ventana', () => {
  /** El guion entero, en una página de mentira con su propio sonido. */
  const pagina = (api = { hz: 44100, bloque: 256 }) => {
    const mandado = [], cb = {}, puesto = {}; class Suyo { constructor(o) { this.o = o; } } class Ganancia { constructor(c) { this.c = c; } }
    const g = { MessageChannel, EventTarget, Event, MessageEvent, DOMException, FinalizationRegistry, WeakRef, console: { error() {}, warn: (x) => { puesto.dicho = x; } }, btoa, setTimeout, AudioContext: Suyo, GainNode: Ganancia,
      document: { body: { appendChild: (e) => (puesto.cartel = e) }, getElementById: () => null, createElement: () => ({ style: {}, setAttribute() {} }) } };
    g.window = g; g.motorAPI = { ...api, mandar: (t) => mandado.push(t), alDecir: (f) => { cb.di = f; }, alCaer: (f) => { cb.cae = f; } };
    vm.runInNewContext(new Motor({ env: {} }).sirve('/motor.js'), g); return { g, mandado, cb, puesto, Suyo, Ganancia };
  };
  it('el contexto del Synthi es el nuestro, a la frecuencia de la tarjeta, y los demás, los del navegador con sus piezas', () => {
    const { g, Suyo, Ganancia } = pagina();
    for (const o of [undefined, { sinkId: 'x', latencyHint: 'playback', sampleRate: 48000 }]) assert.ok(new g.AudioContext(o) instanceof Suyo);
    const c = new g.AudioContext({ latencyHint: 'interactive' }); assert.equal(c.sampleRate, 44100); assert.ok(c instanceof g.AudioContext); assert.equal(c.baseLatency, 256 / 44100);
    const otro = new g.AudioContext({ latencyHint: 0.02 }); assert.ok(otro instanceof Suyo); assert.ok(new g.GainNode(otro) instanceof Ganancia); assert.ok(new g.GainNode(c) instanceof g.GainNode); assert.ok(c.createGain() instanceof g.GainNode);
  });
  it('cada tanda acaba en «! ya»; la hora es la última dicha y no va hacia atrás; y los que faltan se enseñan', async () => {
    const { g, mandado, cb, puesto } = pagina(), c = new g.AudioContext({ latencyHint: 'interactive' });
    cb.di([{ hora: 8 }, { hora: 6 }]); assert.equal(c.currentTime, 8 * 128 / 44100); c.createGain(); await espera(10);
    assert.deepEqual(mandado, ['@ 8\nn 1 GainNode\n! ya\n']); cb.di([{ faltan: ['sequencer'] }]); assert.match(puesto.dicho, /sequencer/); assert.equal(puesto.cartel, undefined);
    const cuentas = g.__motor.cuentas(); assert.equal(mandado.at(-1), '! cuentas\n'); cb.di([{ cuentas: { tarde: 0 } }]); assert.equal((await cuentas).tarde, 0);
  });
  it('sin programa lo dice en la ventana, y no manda nada', async () => {
    const { g, mandado, puesto } = pagina({ error: 'no está el programa' }); assert.match(puesto.cartel.textContent, /no está el programa/);
    new g.AudioContext({ latencyHint: 'interactive' }).createGain(); await espera(10); assert.deepEqual(mandado, []);
    const b = pagina(); b.cb.cae('la tarjeta ha desaparecido'); assert.match(b.puesto.cartel.textContent, /la tarjeta ha desaparecido/); await assert.rejects(b.g.__motor.cuentas());
  });
});
