// La app de escritorio de verdad (electron .), sin pantalla ni tarjeta de sonido: cerrar con la X,
// cerrar grabando, abrirla dos veces, los enlaces y lo que sirve su servidor.
//   node scripts/build.mjs --outdir=dist-app && xvfb-run -a node design/caza-bugs-2026-12/escritorio.mjs
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import http from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const require = createRequire(import.meta.url);
const { _electron } = require('playwright');
const dormir = ms => new Promise(r => setTimeout(r, ms));
const datos = mkdtempSync(join(tmpdir(), 'synthi-escritorio-'));
const args = ['.', '--no-sandbox', `--user-data-dir=${datos}`];

async function abrir() {
  const app = await _electron.launch({ args });
  // Los diálogos no los puede pulsar nadie: se apuntan y se contestan con lo que diga globalThis.respuesta
  await app.evaluate(({ dialog, shell }) => {
    globalThis.dialogos = []; globalThis.urls = []; globalThis.respuesta = 0;
    dialog.showMessageBox = async (...a) => { globalThis.dialogos.push(a.at(-1).message); return { response: globalThis.respuesta }; };
    dialog.showMessageBoxSync = (...a) => { globalThis.dialogos.push(a.at(-1).message); return globalThis.respuesta; };
    shell.openExternal = async u => { globalThis.urls.push(u); };
  });
  const p = await app.firstWindow();
  p.on('dialog', () => {}); // que Playwright no conteste al beforeunload: le toca a la aplicación
  await p.waitForFunction(() => window._synthApp?.engine?.audioCtx, null, { timeout: 60000 });
  await dormir(3000);
  let salio = false; app.process().on('exit', () => { salio = true; });
  return { app, p, salio: () => salio, mirar: () => app.evaluate(({ BrowserWindow }) => ({ dialogos: globalThis.dialogos, urls: globalThis.urls, ventanas: BrowserWindow.getAllWindows().length })) };
}
const equis = a => a.app.evaluate(({ BrowserWindow }) => { BrowserWindow.getAllWindows().find(w => w.webContents.getURL().includes('49371')).close(); });
const hasta = async (f, ms = 8000) => { for (const t = Date.now(); Date.now() - t < ms; await dormir(50)) if (await f()) return true; return false; };

let a = await abrir();
// 1. La X guarda la sesión, como al cerrar la pestaña
await a.p.evaluate(() => { localStorage.setItem('synthigme-save-on-exit', 'true'); window._synthApp._saveOnExit = true; localStorage.removeItem('synthigme-last-state'); });
await a.p.evaluate(() => document.dispatchEvent(new CustomEvent('synth:userInteraction', { bubbles: true })));
await equis(a);
console.log('X: sale', await hasta(a.salio));
a = await abrir();
console.log('X: estado guardado', await a.p.evaluate(() => { const e = localStorage.getItem('synthigme-last-state'); return e ? JSON.parse(e).savedOnExit ?? 'sin marca' : null; }));

// 2. Los enlaces, al navegador del sistema
await a.p.evaluate(() => { window.open('https://github.com/mesjetiu/SynthiGME-web/releases', '_blank'); });
await dormir(1500);
console.log('enlace', await a.mirar());

// 3. Abrirla otra vez
const otra = spawn(require('electron'), args, { stdio: 'pipe' }); let dicho = '';
otra.stderr.on('data', d => { dicho += d; }); otra.stdout.on('data', d => { dicho += d; });
const codigo = await Promise.race([new Promise(r => otra.on('exit', r)), dormir(15000).then(() => { otra.kill(); return 'no salió'; })]);
console.log('segunda copia: salida', codigo, dicho.split('\n').filter(l => /Puerto|EADDR/.test(l)));

// 4. El servidor: nombres con acentos o espacios codificados, y nada de fuera de la carpeta
const pedir = path => new Promise(r => http.get({ host: '127.0.0.1', port: 49371, path }, x => { x.resume(); r(x.statusCode); }));
for (const u of ['/', '/index%2Ehtml', '/index.html?a=1', '/../package.json', '/%2e%2e/package.json', '/%zz']) console.log('servidor', u, await pedir(u));

// 5. Cerrar grabando: pregunta; con «No» sigue abierta y grabando, con «Sí» se cierra
await a.p.evaluate(async () => { window._synthApp.ensureAudio(); document.dispatchEvent(new CustomEvent('synth:toggleRecording')); });
await dormir(1500);
const graba = () => a.p.evaluate(() => window._synthApp._recordingEngine.isRecording);
console.log('graba', await graba());
// «Salir» a la primera pregunta y «No» a la de la grabación
await a.app.evaluate(({ dialog }) => { globalThis.dialogos = []; dialog.showMessageBoxSync = (...x) => { globalThis.dialogos.push(x.at(-1).message); return globalThis.respuestaGrabando; }; globalThis.respuestaGrabando = 1; });
await equis(a);
console.log('cerrar grabando y decir que no: sale', await hasta(a.salio, 7000), a.salio() ? '' : JSON.stringify([await a.mirar(), await graba()]));

if (!a.salio()) {
  await a.app.evaluate(() => { globalThis.respuestaGrabando = 0; });
  await equis(a);
  console.log('cerrar grabando y decir que sí: sale', await hasta(a.salio, 8000));
}
if (!a.salio()) a.app.process().kill('SIGKILL');
rmSync(datos, { recursive: true, force: true });
