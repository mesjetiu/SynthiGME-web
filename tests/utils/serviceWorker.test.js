/**
 * El service worker de verdad (src/sw.js) en un mundo de mentira, y su registro en la página.
 * Fija lo que veía quien entraba por primera vez (revisión del 20-dic-2026).
 */
import { describe, it, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import vm from 'node:vm';
import { JSDOM } from 'jsdom';

const AMBITO = 'https://ejemplo.test/SynthiGME-web/';
const WORKLET = './assets/js/worklets/uno.worklet.js';

function montarSW({ red, cachesPrevias = {} }) {
  const oyentes = {};
  const almacen = new Map(Object.entries(cachesPrevias).map(([k, v]) => [k, new Map(Object.entries(v))]));
  const abs = r => new URL(typeof r === 'string' ? r : r.url, AMBITO).href;
  const abrir = nombre => {
    if (!almacen.has(nombre)) almacen.set(nombre, new Map());
    const m = almacen.get(nombre);
    return { match: async r => m.get(abs(r)), put: async (r, resp) => { m.set(abs(r), resp); } };
  };
  const pedidas = [];
  const self = {
    location: new URL(AMBITO), registration: { scope: AMBITO }, clients: { claim: async () => {} },
    addEventListener: (t, f) => { oyentes[t] = f; }, skipWaiting() {}
  };
  const fuente = readFileSync('src/sw.js', 'utf8').replace(/__BUILD_VERSION__/g, 'nueva').replace('/* __WORKLETS__ */', `'${WORKLET}'`);
  vm.runInNewContext(fuente, {
    self, URL, console: { warn() {} },
    Request: class { constructor(u, o) { this.url = abs(u); this.cache = o?.cache; } },
    caches: { open: async n => abrir(n), keys: async () => [...almacen.keys()], delete: async k => almacen.delete(k) },
    fetch: async (r, o) => { const url = abs(r); pedidas.push({ url, cache: o?.cache ?? r.cache }); return red(url); }
  });
  const lanzar = async (tipo, extra = {}) => {
    const esperas = []; let respuesta;
    oyentes[tipo]({ waitUntil: p => esperas.push(p), respondWith: p => { respuesta = p; }, ...extra });
    await Promise.all(esperas);
    return respuesta;
  };
  return { lanzar, almacen, pedidas };
}
const bien = url => ({ ok: true, status: 200, url, clone() { return this; } });
const pedir = (ruta, mode = 'no-cors') => ({ request: { method: 'GET', mode, url: new URL(ruta, AMBITO).href } });

describe('sw.js', () => {
  it('guarda de antemano los módulos de audio, saltándose la caché del navegador', async () => {
    const sw = montarSW({ red: bien });
    await sw.lanzar('install');
    const cache = sw.almacen.get('synthigme-cache-vnueva');
    assert.ok(cache.has(new URL(WORKLET, AMBITO).href));
    assert.ok(sw.pedidas.every(p => p.cache === 'reload'));
  });

  it('no se instala a medias: si falta algo esencial falla, y si falta un adorno no', async () => {
    const sinApp = montarSW({ red: url => { if (url.endsWith('app.js')) throw new Error('corte'); return bien(url); } });
    await assert.rejects(sinApp.lanzar('install'));
    const sin404 = montarSW({ red: url => url.endsWith('uno.worklet.js') ? { ok: false, status: 404 } : bien(url) });
    await assert.rejects(sin404.lanzar('install'));
    const sinFondo = montarSW({ red: url => { if (url.endsWith('.svg')) throw new Error('corte'); return bien(url); } });
    await sinFondo.lanzar('install');
  });

  it('al activarse borra solo sus cachés viejas, no las de otras páginas del mismo dominio', async () => {
    const sw = montarSW({ red: bien, cachesPrevias: { 'synthigme-cache-vieja': {}, 'otra-aplicacion-v1': {} } });
    await sw.lanzar('activate');
    assert.deepEqual([...sw.almacen.keys()], ['otra-aplicacion-v1']);
  });

  it('sin red abre la página, pero no hace pasar index.html por un script', async () => {
    const sw = montarSW({ red: () => { throw new Error('sin red'); }, cachesPrevias: { 'synthigme-cache-vnueva': { [AMBITO + 'index.html']: 'PORTADA' } } });
    assert.equal(await sw.lanzar('fetch', pedir('./?sala=x', 'navigate')), 'PORTADA');
    await assert.rejects(async () => sw.lanzar('fetch', pedir('./assets/js/otro.js')));
  });

  it('lo que no tiene guardado lo revalida, y no guarda los errores', async () => {
    const sw = montarSW({ red: url => url.endsWith('no.js') ? { ok: false, status: 404, clone() { return this; } } : bien(url) });
    await sw.lanzar('fetch', pedir('./si.js')); await sw.lanzar('fetch', pedir('./no.js'));
    assert.ok(sw.pedidas.every(p => p.cache === 'no-cache'));
    const cache = sw.almacen.get('synthigme-cache-vnueva');
    assert.ok(cache.has(AMBITO + 'si.js')); assert.ok(!cache.has(AMBITO + 'no.js'));
  });

  it('guarda lo que la página cargó antes de que él existiera, y solo lo suyo', async () => {
    const sw = montarSW({ red: bien });
    await sw.lanzar('message', { data: { type: 'GUARDAR', urls: [AMBITO + 'a.svg', 'https://fuera.test/b.js', AMBITO + 'pruebas/c.png'] } });
    assert.deepEqual([...sw.almacen.get('synthigme-cache-vnueva').keys()], [AMBITO + 'a.svg']);
  });

  it('el build pone todos los worklets en la lista', () => {
    assert.match(readFileSync('src/sw.js', 'utf8'), /const WORKLETS = \[\/\* __WORKLETS__ \*\/\]/);
    assert.match(readFileSync('scripts/build.mjs', 'utf8'), /__WORKLETS__/);
    assert.ok(readdirSync('src/assets/js/worklets').length > 10);
  });
});

describe('registro del service worker', () => {
  const antes = {};
  let dom, oyentes, mensajes, recargas, sw, registro;
  beforeEach(() => {
    for (const k of ['window', 'document', 'localStorage', 'requestAnimationFrame']) antes[k] = Object.getOwnPropertyDescriptor(globalThis, k);
    antes.navigator = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
    dom = new JSDOM('<body></body>', { url: AMBITO });
    oyentes = {}; mensajes = []; recargas = 0;
    sw = { controller: null, addEventListener: (t, f) => { oyentes[t] = f; }, register: async () => registro };
    registro = { update: async () => {}, waiting: null, addEventListener: (t, f) => { oyentes[t] = f; } };
    const poner = (k, value) => Object.defineProperty(globalThis, k, { value, configurable: true, writable: true });
    poner('window', { location: { href: AMBITO, reload: () => { recargas++; } } });
    poner('document', dom.window.document); poner('localStorage', dom.window.localStorage);
    // El repaso de los 5 s no debe llegar cuando la prueba ya ha terminado
    const reloj = setTimeout; antes.setTimeout = Object.getOwnPropertyDescriptor(globalThis, 'setTimeout');
    poner('setTimeout', (f, ms, ...a) => ms >= 5000 ? 0 : reloj(f, ms, ...a));
    poner('requestAnimationFrame', f => f()); poner('navigator', { serviceWorker: sw });
  });
  afterEach(() => { for (const [k, d] of Object.entries(antes)) d ? Object.defineProperty(globalThis, k, d) : delete globalThis[k]; });
  const registrar = async () => { const m = await import(`../../src/assets/js/utils/serviceWorker.js?${Math.random()}`); m.registerServiceWorker(); await new Promise(r => setTimeout(r, 5)); };
  const instalar = () => { // como en WebKit: ya controla la página cuando llega el aviso
    let f; registro.installing = { state: 'installed', postMessage() {}, addEventListener: (_, g) => { f = g; } };
    oyentes.updatefound(); sw.controller = { postMessage: m => mensajes.push(m) }; f();
  };
  const pregunta = () => dom.window.document.querySelector('.confirm-dialog-overlay--visible');

  it('en la primera visita ni recarga la página ni anuncia una versión nueva', async () => {
    await registrar(); instalar(); oyentes.controllerchange();
    await new Promise(r => setTimeout(r, 5));
    assert.equal(recargas, 0); assert.equal(pregunta(), null); assert.equal(mensajes[0]?.type, 'GUARDAR');
  });

  it('con una versión anterior en marcha, pregunta y al cambiar recarga una sola vez', async () => {
    sw.controller = { postMessage() {} };
    await registrar(); instalar(); await new Promise(r => setTimeout(r, 5));
    assert.ok(pregunta());
    oyentes.controllerchange(); oyentes.controllerchange();
    assert.equal(recargas, 1);
  });

  // Se decía «Ya tienes la última versión» con la nueva a medio bajar
  it('buscar actualizaciones a mano espera a que la nueva termine de bajar', async () => {
    const m = await import(`../../src/assets/js/utils/serviceWorker.js?${Math.random()}`);
    sw.controller = { postMessage() {} };
    m.registerServiceWorker(); await new Promise(r => setTimeout(r, 5));
    for (const [estado, espera] of [['installed', { found: true, waiting: true }], ['redundant', { found: false, waiting: false, error: 'install-failed' }]]) {
      let cambia; const nueva = { state: 'installing', postMessage() {}, addEventListener: (_, g) => { cambia = g; } };
      registro.installing = nueva; registro.waiting = null;
      let dicho = null; m.checkForUpdates().then(r => { dicho = r; });
      await new Promise(r => setTimeout(r, 1200));
      assert.equal(dicho, null, 'aún está bajando');
      nueva.state = estado; registro.installing = null; if (estado === 'installed') registro.waiting = nueva;
      cambia(); await new Promise(r => setTimeout(r, 5));
      assert.deepEqual(dicho, espera);
    }
    registro.waiting = registro.installing = null;
    assert.deepEqual(await m.checkForUpdates(), { found: false, waiting: false });
  });

  // Allí los ficheros vienen dentro de la aplicación, y su caché serviría los de la versión anterior
  it('en el escritorio y en la aplicación de Android no se registra; con Capacitor en un navegador, sí', async () => {
    let registros = 0;
    sw.register = async () => { registros++; return registro; };
    window.oscAPI = {}; await registrar(); assert.equal(registros, 0);
    delete window.oscAPI;
    window.Capacitor = { isNativePlatform: () => true }; await registrar(); assert.equal(registros, 0);
    window.Capacitor = { isNativePlatform: () => false }; await registrar(); assert.equal(registros, 1);
  });
});
