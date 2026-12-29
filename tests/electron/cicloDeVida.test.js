/**
 * La ventana de escritorio de la primera a la última: main.cjs entero con un Electron de mentira.
 * Lo mismo, con el de verdad: design/caza-bugs-2026-12/escritorio.mjs.
 */
import { describe, it, before, after, beforeEach, mock } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { EventEmitter } from 'node:events';
import { existsSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const require = createRequire(import.meta.url);
const { rutaLocal } = require('../../electron/rutaLocal.cjs');
const esperar = () => new Promise(r => setImmediate(r));

const nativo = { atiende: {}, ventanas: [], urls: [], dialogos: [], errores: [], salidas: [], respuesta: 0, respuestaGrabando: 1, primera: true, escuchas: 0, falloPuerto: null };
class Ventana extends EventEmitter {
  constructor(opciones) {
    super();
    Object.assign(this, { opciones, viva: true, cierres: 0, destruida: false, recargas: 0, grabando: false, colgada: false, alFrente: 0 });
    this.webContents = Object.assign(new EventEmitter(), { send() {}, setWindowOpenHandler: (f) => { this.abrirOtra = f; } });
    nativo.ventanas.push(this);
  }
  loadURL() { return Promise.resolve(); }
  isDestroyed() { return !this.viva; }
  isMinimized() { return false; }
  show() {} focus() { this.alFrente++; } setTitle() {}
  reload() { this.recargas++; }
  _fin() { this.viva = false; this.emit('closed'); }
  destroy() { this.destruida = true; this._fin(); }
  close() {
    const e = { frenado: false, preventDefault() { this.frenado = true; } };
    this.emit('close', e);
    if (e.frenado || this.colgada) return;
    this.cierres++; // aquí la página recibe beforeunload
    if (this.grabando) {
      const p = { seVa: false, preventDefault() { this.seVa = true; } };
      this.webContents.emit('will-prevent-unload', p);
      if (!p.seVa) return;
    }
    this._fin();
  }
  static getAllWindows() { return nativo.ventanas.filter(v => v.viva); }
}
const datos = mkdtempSync(join(tmpdir(), 'synthi-datos-'));
after(() => rmSync(datos, { recursive: true, force: true }));
const app = Object.assign(new EventEmitter(), {
  getPath: () => datos, getVersion: () => '0', relaunch: () => nativo.salidas.push('otra vez'),
  setName() {}, commandLine: { hasSwitch: () => false, appendSwitch() {} }, whenReady: () => Promise.resolve(),
  requestSingleInstanceLock: () => nativo.primera,
  quit: () => nativo.salidas.push('quit'), exit: (n) => nativo.salidas.push(n)
});
const vacia = async () => {};
const deMentira = {
  app, BrowserWindow: Ventana, ipcMain: { on() {}, handle: (canal, f) => { nativo.atiende[canal] = f; } },
  powerSaveBlocker: { isStarted: () => false }, globalShortcut: { register() {}, unregisterAll() {} },
  session: { defaultSession: { on: (que, f) => { nativo.atiende[que] = f; }, setPermissionRequestHandler() {}, clearCache: vacia, clearCodeCaches: vacia, clearStorageData: vacia } },
  Menu: { buildFromTemplate: (p) => p, setApplicationMenu() {} },
  shell: { openExternal: async (u) => { nativo.urls.push(u); } },
  dialog: {
    showMessageBox: async (_, o) => { nativo.dialogos.push(o.message); return { response: nativo.respuesta }; },
    showMessageBoxSync: (_, o) => { nativo.dialogos.push(o.message); return nativo.respuestaGrabando; },
    showErrorBox: (_, texto) => nativo.errores.push(texto)
  }
};
const cargar = () => {
  const ruta = require.resolve('electron');
  require.cache[ruta] = { id: ruta, filename: ruta, loaded: true, exports: deMentira };
  // Sin abrir el puerto de verdad: puede haber una aplicación abierta en este ordenador
  require('http').createServer = () => Object.assign(new EventEmitter(), {
    listening: false, close() {},
    listen(puerto, ip, bien) {
      nativo.escuchas++;
      if (nativo.falloPuerto) { const e = nativo.falloPuerto; queueMicrotask(() => this.emit('error', e)); return; }
      this.listening = true; queueMicrotask(bien);
    }
  });
  delete require.cache[require.resolve('../../electron/main.cjs')];
  require('../../electron/main.cjs');
};
const montada = async () => { for (let i = 0; i < 20; i++) await esperar(); return nativo.ventanas.at(-1); };

describe('Escritorio: encerrado y empaquetado', () => {
  const leer = (ruta) => readFileSync(new URL(`../../${ruta}`, import.meta.url), 'utf8');

  it('la página corre en el sandbox de Chromium, y el preload solo pide lo que ahí se puede', () => {
    assert.match(leer('electron/main.cjs'), /^\s*sandbox: true,$/m);
    assert.deepEqual([...leer('electron/preload.cjs').matchAll(/require\(([^)]*)\)/g)].map(m => m[1]), ["'electron'"]);
  });

  it('un AppImage se vuelve a abrir cuando el de antes ha terminado, y no antes', { skip: process.platform === 'win32' }, async () => {
    const { abrirAlSalir } = require('../../electron/reabrir.cjs');
    const dicho = join(datos, 'reabierto');
    const antes = spawn('sleep', ['0.5']);
    abrirAlSalir('/bin/sh', ['-c', 'echo "$1" > "$0"', dicho, 'con sus opciones'], antes.pid);
    const seguia = new Promise(r => antes.on('exit', () => r(!existsSync(dicho))));
    assert.equal(await seguia, true);
    for (let i = 0; i < 100 && !existsSync(dicho); i++) await new Promise(r => setTimeout(r, 50));
    assert.equal(readFileSync(dicho, 'utf8'), 'con sus opciones\n');
  });

  it('en Linux salen un AppImage que no pide libfuse2 y un .deb que el escritorio reconoce', () => {
    const { build, desktopName } = JSON.parse(leer('package.json'));
    assert.deepEqual(build.linux.target, ['AppImage', 'deb']);
    assert.notEqual(build.toolsets.appimage, '0.0.0');
    assert.equal(desktopName, `${build.linux.executableName}.desktop`);
  });
});

describe('Escritorio: la ventana', () => {
  let v;
  before(() => { mock.method(console, 'error', () => {}); mock.method(console, 'log', () => {}); cargar(); });
  beforeEach(async () => {
    v = await montada();
    if (!v.viva) { app.emit('activate'); v = await montada(); }
    Object.assign(nativo, { respuesta: 0, respuestaGrabando: 1 });
    nativo.dialogos.length = nativo.urls.length = 0;
  });

  it('la X se despide de la página, para que guarde la sesión, en vez de destruirla', async () => {
    v.close(); await esperar();
    assert.deepEqual([v.viva, v.cierres, v.destruida], [false, 1, false]);
  });

  it('decir que no la deja abierta, y la próxima vez vuelve a preguntar', async () => {
    nativo.respuesta = 1;
    v.close(); await esperar(); v.close(); await esperar();
    assert.deepEqual([v.viva, v.cierres, nativo.dialogos.length], [true, 0, 2]);
  });

  it('volver a abrirla (macOS) no intenta ocupar el puerto otra vez, y pregunta al cerrar', async () => {
    v.close(); await esperar();
    app.emit('activate');
    const otra = await montada();
    assert.notEqual(otra, v);
    assert.equal(nativo.escuchas, 1);
    nativo.respuesta = 1;
    otra.close(); await esperar();
    assert.equal(otra.viva, true);
  });

  it('grabando pregunta: con «No» sigue abierta y con «Sí» se cierra', async () => {
    v.grabando = true;
    v.close(); await esperar();
    assert.equal(v.viva, true);
    assert.equal(nativo.dialogos.length, 2);
    nativo.respuestaGrabando = 0;
    v.close(); await esperar();
    assert.equal(v.viva, false);
    assert.equal(nativo.dialogos.length, 4, 'la salida cancelada no cuenta como confirmada');
  });

  it('la pregunta dice qué se pierde: la sesión sin guardar o a medias, y si se graba el sonido, el sonido', async () => {
    const menu = require('../../electron/electronMenu.cjs');
    const { ESTADO_INICIAL } = require('../../electron/menuTemplate.cjs');
    const conSesion = (s) => ({ sesion: { ...ESTADO_INICIAL.sesion, ...s } });
    v.grabando = true;
    try {
      for (const [estado, dice] of [[conSesion({ hay: true, guardada: false }), /session/], [conSesion({ grabando: true }), /session/], [{ ...conSesion({ grabando: true }), recording: true }, /recording/]]) {
        menu.updateMenuState({ recording: false, ...estado });
        nativo.dialogos.length = 0;
        v.close(); await esperar();
        assert.equal(v.viva, true);
        assert.match(nativo.dialogos[1], dice);
      }
    } finally { v.grabando = false; v.cierres = 0; menu.updateMenuState({ recording: false, sesion: ESTADO_INICIAL.sesion }); }
  });

  it('a la página se le dice cómo acaba cada descarga', () => {
    const item = Object.assign(new EventEmitter(), { getURL: () => 'blob:x' });
    const dichos = [];
    nativo.atiende['will-download']({}, item, { isDestroyed: () => false, send: (...a) => dichos.push(a) });
    item.emit('done', {}, 'cancelled');
    assert.deepEqual(dichos, [['descarga:fin', { url: 'blob:x', estado: 'cancelled' }]]);
  });

  it('pedir el multicanal pregunta, cierra guardando y vuelve a abrirse; con «No», no toca nada', async () => {
    nativo.respuesta = 1;
    assert.equal(await nativo.atiende['multicanal:pedir'](), false);
    assert.deepEqual([v.viva, existsSync(join(datos, 'multicanal.json'))], [true, false]);
    nativo.respuesta = 0;
    assert.equal(await nativo.atiende['multicanal:pedir'](), true);
    assert.deepEqual([v.viva, v.cierres, nativo.dialogos.length], [false, 1, 2]);
    assert.deepEqual(JSON.parse(readFileSync(join(datos, 'multicanal.json'))), { activo: true });
    app.emit('will-quit');
    assert.equal(nativo.salidas.at(-1), 'otra vez');
    rmSync(join(datos, 'multicanal.json'));
  });

  it('si la página no contesta, se cierra igual', async () => {
    mock.timers.enable({ apis: ['setTimeout'] });
    try {
      v.colgada = true;
      v.close(); await esperar();
      assert.equal(v.viva, true);
      mock.timers.tick(5000);
      assert.equal(v.destruida, true);
    } finally { mock.timers.reset(); }
  });

  it('los enlaces van al navegador del sistema y nada saca a la ventana de la aplicación', () => {
    assert.deepEqual(v.abrirOtra({ url: 'https://example.org/a' }), { action: 'deny' });
    assert.deepEqual(v.abrirOtra({ url: 'file:///etc/passwd' }), { action: 'deny' });
    const ir = (url) => { let frenado = false; v.webContents.emit('will-navigate', { preventDefault() { frenado = true; } }, url); return frenado; };
    assert.equal(ir('http://127.0.0.1:49371/'), false);
    assert.equal(ir('file:///tmp/soltado.json'), true);
    assert.equal(ir('https://example.org/b'), true);
    assert.deepEqual(nativo.urls, ['https://example.org/a', 'https://example.org/b']);
  });

  it('si la página se cae, lo dice y la recarga', async () => {
    v.webContents.emit('render-process-gone', {}, { reason: 'crashed' });
    await esperar();
    assert.deepEqual([nativo.dialogos.length, v.recargas], [1, 1]);
  });

  it('abrirla por segunda vez trae al frente la que ya está', () => {
    app.emit('second-instance');
    assert.equal(v.alFrente, 1);
  });

  it('el icono de la ventana existe', () => {
    const icono = v.opciones.icon.split('dist-app/')[1];
    assert.ok(existsSync(new URL(`../../src/${icono}`, import.meta.url)), icono);
  });

  it('la segunda copia se va sin abrir ventana, y un puerto ocupado por otro se dice', async () => {
    const habia = nativo.ventanas.length;
    app.removeAllListeners();
    nativo.primera = false;
    cargar(); await montada();
    assert.deepEqual([nativo.ventanas.length, nativo.salidas.at(-1)], [habia, 0]);
    nativo.primera = true;
    nativo.falloPuerto = Object.assign(new Error('ocupado'), { code: 'EADDRINUSE' });
    cargar(); await montada();
    assert.deepEqual([nativo.ventanas.length, nativo.salidas.at(-1)], [habia, 1]);
    assert.match(nativo.errores[0], /ya hay otro abierto.* 49371/);
  });
});

describe('Escritorio: lo que sirve su servidor', () => {
  it('nombres codificados y con parámetros, sí; lo de fuera de la carpeta, no', (t) => {
    const base = mkdtempSync(join(tmpdir(), 'synthi-ruta-'));
    t.after(() => rmSync(base, { recursive: true, force: true }));
    const raiz = join(base, 'app');
    mkdirSync(join(raiz, 'sub'), { recursive: true });
    mkdirSync(join(base, 'app-otra'));
    for (const f of ['app/index.html', 'app/sub/index.html', 'app/con espacio ñ.txt', 'app-otra/x', 'secreto']) writeFileSync(join(base, f), '');
    const da = (u) => rutaLocal(raiz, u)?.slice(base.length + 1) ?? null;
    assert.equal(da('/'), 'app/index.html');
    assert.equal(da('/?a=1'), 'app/index.html');
    assert.equal(da('/sub'), 'app/sub/index.html');
    assert.equal(da('/con%20espacio%20%C3%B1.txt?v=2'), 'app/con espacio ñ.txt');
    for (const u of ['/../secreto', '/%2e%2e/secreto', '/../app-otra/x', '/%zz', '/%00', '/nada']) assert.equal(da(u), null, u);
  });
});
