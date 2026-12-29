// El programa de sonido manejado desde la aplicación de escritorio abierta de verdad: la opción de Ajustes → Audio, una
// tecla pulsada con el ratón que llega al programa, la recarga, la caída y que al acabar no quede ninguno en marcha.
// Uso: nativo/compilar.sh linux && node scripts/build.mjs --outdir=dist-app
//      xvfb-run -a node design/nativo/ventana.mjs <carpeta para las fotos>
// La que sale del instalador, con el programa que lleva dentro: APLICACION=<el AppImage, o synthigme> delante de node, y
// sin compilar nada. El .deb, en un contenedor (DEVELOPMENT.md, «Probar la aplicación de verdad»).
// Va por el inspector del proceso principal, como design/sesion/escritorio.mjs. Que la tecla llega se ve por los dos
// lados: lo que Electron escribe y los bytes que el programa ha leído (/proc/<pid>/io).
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync, readlinkSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import WebSocket from 'ws';

const carpeta = resolve(process.argv[2]);
const INSTALADA = process.env.APLICACION;
const PROGRAMA = INSTALADA ? null : resolve('nativo/salida/synthigme-sonido');
const PUERTO = 9332;
const datos = mkdtempSync(join(tmpdir(), 'synthi-nativo-'));
const dormir = (ms) => new Promise(r => setTimeout(r, ms));
const hasta = async (que, mira, ms = 20000) => {
  for (const t = Date.now(); ;) {
    const r = await mira();
    if (r) return r;
    if (Date.now() - t > ms) throw new Error(`no llega: ${que}`);
    await dormir(40);
  }
};

let proceso, ws, fin, elPrincipal, turno = 0;
const esperan = new Map();
async function principal(fn, ...args) {
  const id = ++turno;
  const r = await new Promise((bien, mal) => {
    esperan.set(id, { bien, mal });
    ws.send(JSON.stringify({ id, method: 'Runtime.evaluate', params: {
      expression: `(${fn})(process.mainModule.require('electron'), ...${JSON.stringify(args)})`, returnByValue: true, awaitPromise: true
    } }));
  });
  if (r.result.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description ?? 'fallo en el proceso principal');
  return r.result.result.value;
}
const pagina = (fn, ...args) => principal(({ BrowserWindow }, codigo) => BrowserWindow.getAllWindows()[0].webContents.executeJavaScript(codigo), `(${fn})(...${JSON.stringify(args)})`);
const menu = (id) => principal(({ Menu }, id) => {
  const i = Menu.getApplicationMenu().getMenuItemById(id);
  return i && { label: i.label, checked: i.checked };
}, id);
const pulsarMenu = (id) => principal(({ Menu, BrowserWindow }, id) => {
  const w = BrowserWindow.getAllWindows()[0];
  Menu.getApplicationMenu().getMenuItemById(id).click({}, w, w.webContents);
}, id);

/** Si es de esta aplicación: el AppImage tiene otro proceso por delante, y lo que no cambia es la carpeta de datos. */
const esDeAqui = (pid) => { try { return readFileSync(`/proc/${pid}/cmdline`, 'utf8').includes(datos); } catch { return false; } };
/** Los programas de sonido en marcha que cuelgan de esta aplicación, y de ninguna otra. */
const programas = () => readdirSync('/proc').filter(p => /^\d+$/.test(p)).filter(p => {
  try {
    const [, nombre, estado, ppid] = readFileSync(`/proc/${p}/stat`, 'utf8').match(/^\d+ \((.*)\) (\S) (\d+)/);
    return nombre.startsWith('synthigme-sonid') && estado !== 'Z' && esDeAqui(ppid);
  } catch { return false; }
}).map(Number);
const enMarcha = (pid) => { try { return !/\) [ZX] /.test(readFileSync(`/proc/${pid}/stat`, 'utf8')); } catch { return false; } };
const unPrograma = (menos) => hasta('el programa en marcha', () => programas().find(p => p !== menos));
const leido = (pid) => Number(readFileSync(`/proc/${pid}/io`, 'utf8').match(/rchar: (\d+)/)[1]);
/** Lo escrito al programa desde la última vez. */
const escrito = () => principal(() => globalThis.__escrito.splice(0));

const lista = async () => {
  await hasta('la página', () => pagina(() => !!window._synthApp?.sesiones && !document.querySelector('#splash')).catch(() => false), 120000);
  await dormir(1500);
  await pagina(() => document.querySelector('.confirm-dialog__btn--cancel')?.click());
};
const matar = async () => { process.kill(elPrincipal, 'SIGKILL'); await fin; };
async function abrir(programa = PROGRAMA) {
  const { SYNTHIGME_SONIDO, ...entorno } = process.env;
  proceso = spawn(INSTALADA ?? 'node_modules/electron/dist/electron', [...INSTALADA ? [] : ['.', '--no-sandbox'], `--inspect=${PUERTO}`, `--user-data-dir=${datos}`,
    '--enable-unsafe-swiftshader', '--mute-audio'], {
    stdio: 'ignore', env: { ...entorno, ...programa && { SYNTHIGME_SONIDO: programa }, SYNTHIGME_SONIDO_OPCIONES: '--salida nada' }
  });
  fin = new Promise(r => proceso.once('exit', (codigo, senal) => r(senal ?? codigo)));
  const [{ webSocketDebuggerUrl }] = await hasta('el inspector', () => fetch(`http://127.0.0.1:${PUERTO}/json/list`).then(r => r.json(), () => null), 60000);
  ws = new WebSocket(webSocketDebuggerUrl);
  ws.on('message', (m) => { const r = JSON.parse(m); esperan.get(r.id)?.bien(r); esperan.delete(r.id); });
  ws.on('close', () => { for (const { mal } of esperan.values()) mal(new Error('la aplicación se ha cerrado')); esperan.clear(); });
  await new Promise((bien, mal) => { ws.on('open', bien); ws.on('error', mal); });
  elPrincipal = await hasta('la aplicación', () => principal(() => process.pid).catch(() => false));
  await principal(() => {
    globalThis.__escrito = [];
    const { Socket } = process.mainModule.require('net');
    const { write } = Socket.prototype;
    Socket.prototype.write = function (x, ...resto) {
      if (typeof x === 'string' && /^(nota|fuera|nivel|motor)\b/.test(x)) globalThis.__escrito.push(x.trim());
      return write.call(this, x, ...resto);
    };
  });
  await hasta('la ventana', () => principal(({ BrowserWindow }) => BrowserWindow.getAllWindows().length > 0));
  await lista();
}
const opcion = () => pagina(() => {
  const app = window._synthApp;
  app.settingsModal._asegurarPestana?.('audio');
  const c = document.getElementById('sonidoNativoCheckbox') ?? app.settingsModal.modal.querySelector('#sonidoNativoCheckbox');
  return c && { puesta: c.checked, escondida: !!c.closest('[hidden].settings-row'), guardada: localStorage.getItem('synthigme-sonido-nativo') };
});
/** Pulsa y suelta con el ratón una tecla blanca del teclado de arriba. */
async function tocar() {
  if (!await pagina(() => !!document.querySelector('.keyboard-window--visible, .keyboard-window.visible, .keyboard-window .white-key')?.getBoundingClientRect().width)) await pulsarMenu('teclados');
  const [x, y] = await hasta('los teclados a la vista', () => pagina(() => {
    const cajas = [...document.querySelectorAll('.white-key')].map(k => k.getBoundingClientRect())
      .filter(r => r.width > 3 && r.left > 0 && r.right < innerWidth && r.top > 0 && r.bottom < innerHeight);
    if (!cajas.length) return null;
    const arriba = Math.min(...cajas.map(r => r.top));
    const fila = cajas.filter(r => r.top < arriba + 5).sort((a, b) => a.left - b.left);
    const r = fila[Math.floor(fila.length / 2)];
    return [Math.round(r.left + r.width / 2), Math.round(r.bottom - r.height * 0.1)];
  }));
  for (const type of ['mouseMove', 'mouseDown', 'mouseUp']) {
    await principal(({ BrowserWindow }, e) => BrowserWindow.getAllWindows()[0].webContents.sendInputEvent(e), { type, x, y, button: 'left', clickCount: 1 });
    await dormir(150);
  }
}
const foto = async (nombre) => writeFileSync(join(carpeta, `${nombre}.png`), Buffer.from(await principal(async ({ BrowserWindow }) => (await BrowserWindow.getAllWindows()[0].webContents.capturePage()).toPNG().toString('base64')), 'base64'));

let fallos = 0;
const paso = async (texto, fn) => {
  try { console.log('✔', texto, await fn() ?? ''); } catch (e) { fallos++; console.log('✖', texto, '\n   ', e.message.split('\n').slice(0, 8).join('\n    ')); }
};

try {
  if (!INSTALADA) {
    await abrir('/no/esta');
    await paso('sin el programa no hay ni fila ni opción en el menú', async () => {
      assert.equal(await opcion(), null);
      assert.equal(await menu('sonidoNativoCheckbox'), null);
    });
    ws.close();
    await matar();
  }

  await abrir();
  if (INSTALADA) {
    console.log('  ', await principal(({ app, BrowserWindow }) => {
      const pagina = BrowserWindow.getAllWindows()[0].webContents.getOSProcessId();
      const filtro = process.mainModule.require('fs').readFileSync(`/proc/${pagina}/status`, 'utf8').match(/Seccomp:\s*(\d)/)[1];
      return `empaquetada: ${app.isPackaged} · versión ${app.getVersion()} · sandbox: ${filtro === '2' && !app.commandLine.hasSwitch('no-sandbox') ? 'puesto' : 'NO'}`;
    }));
  }
  let pid;
  await paso('con él sale, apagada, y no arranca nada', async () => {
    assert.deepEqual(await opcion(), { puesta: false, escondida: false, guardada: null });
    assert.equal((await menu('sonidoNativoCheckbox')).checked, false);
    assert.deepEqual(programas(), []);
    await pagina(() => {
      const { upper } = window._synthApp._keyboardModules, { noteOn } = upper;
      window.__tocadas = 0;
      upper.noteOn = function (...a) { window.__tocadas++; return noteOn.apply(this, a); };
    });
    await tocar();
    assert.equal(await pagina(() => window.__tocadas), 1, 'el ratón no ha dado en una tecla de arriba');
    assert.deepEqual(await escrito(), []);
  });
  await paso('se enciende, y una tecla llega al programa', async () => {
    await pulsarMenu('ajustesAudio');
    await dormir(800);
    await pagina(() => document.getElementById('sonidoNativoCheckbox').click());
    pid = await unPrograma();
    const suyo = readlinkSync(`/proc/${pid}/exe`);
    if (INSTALADA) assert.ok(suyo.endsWith('/resources/nativo/synthigme-sonido'), suyo);
    await hasta('el nivel', () => principal(() => globalThis.__escrito.some(l => l.startsWith('nivel'))));
    await dormir(1500); // el interruptor llega despacio a su sitio
    await foto('opcion');
    await pagina(() => window._synthApp.settingsModal.close());
    await dormir(500);
    const alEncender = await escrito();
    const antes = leido(pid);
    await tocar();
    const ordenes = await escrito();
    assert.match(ordenes.join(), /^nota \d+ \d+,fuera \d+$/);
    await hasta('que lo lea', () => leido(pid) - antes >= ordenes.join('\n').length + 1, 2000);
    assert.equal((await menu('sonidoNativoCheckbox')).checked, true);
    return `${suyo} · ${alEncender.join(' · ')} · ${ordenes.join(' · ')}: ${leido(pid) - antes} bytes leídos`;
  });
  await paso('al recargar la ventana, el programa se va y arranca otro; con el Synthi encendido, con volumen', async () => {
    await pagina(() => localStorage.setItem('synthigme-encender-al-abrir', 'true'));
    await principal(({ BrowserWindow }) => { BrowserWindow.getAllWindows()[0].webContents.reload(); });
    await hasta('que se vaya', () => !enMarcha(pid), 60000);
    await dormir(1000);
    await lista();
    pid = await unPrograma(pid);
    const niveles = [];
    await hasta('el volumen', async () => { niveles.push(...await escrito()); return niveles.includes('nivel 0.2'); });
    await tocar();
    assert.match((await escrito()).join(), /^nota \d+ \d+,fuera \d+$/);
    assert.deepEqual(programas(), [pid]);
    return niveles.join(' · ');
  });
  await paso('si se mata el programa, la opción se apaga y lo dice', async () => {
    process.kill(pid, 'SIGKILL');
    const dicho = await hasta('el aviso', () => pagina(() => document.querySelector('.toast--visible.toast--error')?.textContent));
    assert.match(dicho, /SIGKILL/);
    assert.deepEqual(await opcion(), { puesta: false, escondida: false, guardada: 'false' });
    await hasta('el menú', async () => (await menu('sonidoNativoCheckbox')).checked === false);
    await foto('caida');
    await escrito();
    await tocar();
    assert.deepEqual(await escrito(), []);
    return dicho;
  });
  await paso('al cerrar la aplicación no queda ninguno', async () => {
    await pulsarMenu('sonidoNativoCheckbox');
    pid = await unPrograma();
    await principal(({ dialog, BrowserWindow }) => {
      dialog.showMessageBox = async () => ({ response: 0 });
      dialog.showMessageBoxSync = () => 0;
      setTimeout(() => BrowserWindow.getAllWindows()[0].close(), 50);
    });
    await dormir(1500);
    ws.close(); // con el inspector cogido, el proceso no acaba de irse
    assert.equal(await Promise.race([fin, dormir(10000).then(() => 'no se cierra')]), 0);
    assert.ok(!enMarcha(pid), 'sigue en marcha');
  });
  await paso('guardada, arranca sola; y si a la aplicación la matan de golpe, tampoco queda', async () => {
    await abrir();
    pid = await unPrograma();
    ws.close();
    await matar();
    const t = Date.now();
    await hasta('que se vaya', () => !enMarcha(pid), 5000);
    return `se ha ido en ${Date.now() - t} ms`;
  });
} catch (e) {
  fallos++;
  console.log('✖', e.message);
} finally {
  if (proceso?.exitCode === null && proceso.signalCode === null) proceso.kill('SIGKILL');
  if (elPrincipal && enMarcha(elPrincipal) && esDeAqui(elPrincipal)) process.kill(elPrincipal, 'SIGKILL');
  await dormir(1000);
  for (const p of programas()) { fallos++; console.log('✖ queda vivo', p); }
  rmSync(datos, { recursive: true, force: true });
}
console.log(fallos ? `MAL: ${fallos}` : 'bien');
process.exit(fallos ? 1 : 0);
