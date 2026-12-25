// Las sesiones en la aplicación de escritorio abierta de verdad: el menú Sesión con sus esperas, guardar y abrir, y la
// pregunta al cerrar con una sin guardar. Se abre y se cierra sola, dos veces, con la misma carpeta de datos.
// Uso: xvfb-run -a node design/sesion/escritorio.mjs <carpeta> [aplicación empaquetada]
//   sin la aplicación, `electron .` con lo que haya en dist-app/ (node scripts/build.mjs --outdir=dist-app)
// Todo va por el inspector del proceso principal, sin Playwright: Playwright cuenta como un gesto del usuario en cada
// orden, y sin un gesto Chromium deja cerrar la página sin preguntar.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import WebSocket from 'ws';

const [carpeta, empaquetada] = process.argv.slice(2);
const PUERTO = 9331;
const datos = mkdtempSync(join(tmpdir(), 'synthi-sesion-'));
const fichero = resolve(carpeta, 'escritorio.sesion.json');
const dormir = (ms) => new Promise(r => setTimeout(r, ms));
const hasta = async (que, mira, ms = 20000) => {
  const t = Date.now();
  for (;;) {
    const r = await mira();
    if (r) return r;
    if (Date.now() - t > ms) throw new Error(`no llega: ${que}`);
    await dormir(60);
  }
};

let proceso, ws, fin;
/** Ejecuta en el proceso principal. */
async function principal(fn, ...args) {
  const id = ++principal.turno;
  const r = await new Promise((bien, mal) => {
    principal.esperan.set(id, bien);
    ws.once('close', () => mal(new Error('la aplicación se ha cerrado')));
    ws.send(JSON.stringify({ id, method: 'Runtime.evaluate', params: {
      expression: `(${fn})(process.mainModule.require('electron'), ...${JSON.stringify(args)})`, returnByValue: true, awaitPromise: true
    } }));
  });
  if (r.result.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description ?? 'fallo en el proceso principal');
  return r.result.result.value;
}
principal.turno = 0;
principal.esperan = new Map();
/** Ejecuta en la página, sin gesto. */
const pagina = (fn, ...args) => principal(({ BrowserWindow }, codigo) => BrowserWindow.getAllWindows()[0].webContents.executeJavaScript(codigo), `(${fn})(...${JSON.stringify(args)})`);
const opcion = (id) => principal(({ Menu }, id) => {
  const { label, enabled, checked } = Menu.getApplicationMenu().getMenuItemById(id) ?? {};
  return { label, enabled, checked };
}, id);
const pulsar = (id) => principal(({ Menu, BrowserWindow }, id) => {
  const i = Menu.getApplicationMenu().getMenuItemById(id), w = BrowserWindow.getAllWindows()[0];
  if (!i?.enabled) throw new Error(`«${id}» no está o no se puede pulsar`);
  i.click({}, w, w.webContents);
}, id);
const estado = () => pagina(() => window._synthApp.sesiones.estado);
/** Lo que ha preguntado la aplicación desde la última vez, y lo que se le contesta a partir de ahora. */
const preguntas = (respuestas = null) => principal((_, r) => { const d = globalThis.__dichos; globalThis.__dichos = []; if (r) globalThis.__responde = r; return d; }, respuestas);
const foto = async (nombre) => writeFileSync(join(carpeta, `escritorio-${nombre}.png`), Buffer.from(await principal(async ({ BrowserWindow }) => (await BrowserWindow.getAllWindows()[0].webContents.capturePage()).toPNG().toString('base64')), 'base64'));

async function abrir() {
  const opciones = [`--inspect=${PUERTO}`, `--user-data-dir=${datos}`, '--enable-unsafe-swiftshader', '--mute-audio'];
  proceso = empaquetada ? spawn(empaquetada, opciones, { stdio: 'ignore' })
    : spawn('node_modules/electron/dist/electron', ['.', '--no-sandbox', ...opciones], { stdio: 'ignore' });
  fin = new Promise(r => proceso.once('exit', r));
  const [{ webSocketDebuggerUrl }] = await hasta('el inspector', () => fetch(`http://127.0.0.1:${PUERTO}/json/list`).then(r => r.json(), () => null), 60000);
  ws = new WebSocket(webSocketDebuggerUrl);
  await new Promise((bien, mal) => { ws.on('open', bien); ws.on('error', mal); });
  ws.setMaxListeners(0);
  ws.on('message', (m) => { const r = JSON.parse(m); principal.esperan.get(r.id)?.(r); });
  await hasta('la ventana', () => principal(({ BrowserWindow }) => BrowserWindow.getAllWindows().length > 0));
  await lista();
  await principal(({ dialog }) => {
    globalThis.__dichos = [];
    globalThis.__responde = { salir: 1, perder: 1 };
    dialog.showMessageBox = async (_, o) => { globalThis.__dichos.push(o.message); return { response: globalThis.__responde.salir }; };
    dialog.showMessageBoxSync = (_, o) => { globalThis.__dichos.push(o.message); return globalThis.__responde.perder; };
  });
}
/** La página, cargada y con el Synthi encendido. */
async function lista() {
  const mira = () => pagina(() => !!window._synthApp?.sesiones && !document.querySelector('#splash:not(.hidden)')).catch(() => false);
  await hasta('la página', mira, 90000);
  if (await pagina(() => { const k = 'synthigme-encender-al-abrir'; const ya = localStorage.getItem(k) === 'true'; localStorage.setItem(k, 'true'); return !ya; })) {
    await principal(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].webContents.reload());
    await dormir(1500);
    await hasta('la página otra vez', mira, 90000);
  }
  await dormir(3500);
  await pagina(() => document.querySelector('.confirm-dialog__btn--cancel')?.click());
  await hasta('los textos del menú', async () => (await opcion('sesionGrabar')).label);
  if (!await principal(({ Menu }) => Menu.getApplicationMenu().items.some(i => i.label === 'Archivo'))) await pulsar('idioma:es');
  await hasta('el menú en español', async () => (await opcion('sesionGrabar')).label.startsWith('Grabar'));
}
const cerrarX = () => principal(({ BrowserWindow }) => { BrowserWindow.getAllWindows()[0].close(); });
const viva = () => principal(({ BrowserWindow }) => BrowserWindow.getAllWindows().length === 1);
const como = () => pagina(() => {
  const app = window._synthApp;
  return JSON.stringify([app._oscillatorUIs['panel3-osc-3'].knobs.map(k => Math.round(k.getValue() * 1e4) / 1e4), app.largeMatrixAudio.pinesPuestos()]);
});
/** Lo próximo que se descargue: a `destino`, o cancelado, como quien cierra el diálogo. */
const alDescargar = (destino) => principal(({ session }, destino) => {
  session.defaultSession.once('will-download', (_, item) => { if (destino) item.setSavePath(destino); else item.cancel(); });
}, destino);

let fallos = 0;
const paso = async (texto, fn) => {
  try { console.log('✔', texto, await fn() ?? ''); } catch (e) { fallos++; console.log('✖', texto, '\n   ', e.message.split('\n').slice(0, 8).join('\n    ')); }
};
const PIERDE = /sin guardar|no se ha guardado|se perderá/i;

try {
  await abrir();
  let antes;
  await paso('grabar y parar desde el menú, que va contando lo que hay', async () => {
    assert.deepEqual([(await opcion('sesionTocar')).enabled, (await opcion('sesionGuardar')).enabled, (await opcion('sesionPrincipio')).enabled], [false, false, false]);
    const { label } = await opcion('sesionGrabar');
    await pulsar('sesionGrabar');
    await hasta('grabando', async () => (await estado()).grabando && (await opcion('sesionGrabar')).label !== label);
    await pagina(async () => {
      const app = window._synthApp;
      const espera = (ms) => new Promise(r => setTimeout(r, ms));
      const { knobs } = app._oscillatorUIs['panel3-osc-3'];
      for (let i = 0; i <= 40; i++) { knobs[2].setValue(i / 50); knobs[6].setValue(4 + i / 40); await espera(25); }
      app.largeMatrixAudio.ponerPin(91, 36, 'RED');
      await espera(3500);
      app._outputFadersModule.channels[0].ponerNivel(7);
      await espera(300);
    });
    await foto('grabando');
    await pulsar('sesionGrabar');
    await hasta('grabada', async () => (await opcion('sesionTocar')).enabled && (await opcion('sesionGuardar')).enabled);
    antes = await como();
    return JSON.stringify(await estado());
  });
  await paso('el submenú de esperas: una sola marcada, y la misma en la ventana', async () => {
    const ids = await principal(({ Menu }) => Menu.getApplicationMenu().getMenuItemById('sesionEspera').submenu.items.map(i => i.id));
    for (const id of [...ids.slice(1), ids[0], ids[1]]) {
      await pulsar(id);
      await hasta(id, async () => (await opcion(id)).checked);
      const marcadas = [];
      for (const i of ids) if ((await opcion(i)).checked) marcadas.push(i);
      assert.deepEqual(marcadas, [id]);
      const { espera } = await estado();
      assert.equal(`sesionEspera:${espera}`, id);
      const enVentana = await pagina(() => { const s = document.querySelector('.sesion-espera select'); return s.options[s.selectedIndex].text; });
      assert.equal(enVentana, (await opcion(id)).label);
    }
    return ids.join(' ');
  });
  await paso('reproducir, pausar, seguir, al principio y hasta el final', async () => {
    await pulsar('sesionTocar');
    await hasta('suena', async () => (await estado()).estado === 'sonando');
    await dormir(700);
    await pulsar('sesionTocar');
    await hasta('pausa', async () => (await estado()).estado === 'pausa');
    await hasta('se puede volver al principio', async () => (await opcion('sesionPrincipio')).enabled);
    await pulsar('sesionTocar');
    await hasta('sigue', async () => (await estado()).estado === 'sonando');
    await pulsar('sesionPrincipio');
    await dormir(300);
    await hasta('acaba', async () => (await estado()).estado === 'parado');
    assert.equal(await como(), antes);
  });
  for (const [texto, cerrar] of [['con la X', cerrarX], ['desde el menú', () => pulsar('salir')], ['al recargar', () => pulsar('recargar')]]) {
    await paso(`sin guardar pregunta ${texto}, y con «No» ahí sigue`, async () => {
      await preguntas({ salir: 0, perder: 1 });
      await cerrar();
      await dormir(1500);
      const dichas = await preguntas();
      assert.equal(dichas.length, 2, JSON.stringify(dichas));
      assert.match(dichas[1], PIERDE);
      assert.ok(await viva());
      const { hay, guardada } = await estado();
      assert.deepEqual([hay, guardada], [true, false]);
      return dichas[1];
    });
  }
  await paso('cancelar el guardado no la da por guardada', async () => {
    await alDescargar(null);
    await pulsar('sesionGuardar');
    await dormir(1500);
    assert.equal((await estado()).guardada, false);
  });
  await paso('guardar', async () => {
    await alDescargar(fichero);
    await pulsar('sesionGuardar');
    await hasta('guardada', async () => (await estado()).guardada);
    const { eventos, duracion } = JSON.parse(readFileSync(fichero, 'utf8'));
    return `${eventos.length} eventos, ${duracion} ms, ${readFileSync(fichero).length} bytes`;
  });
  await paso('guardada, se cierra con la pregunta de siempre y nada más', async () => {
    await preguntas({ salir: 1, perder: 1 });
    await cerrarX();
    await dormir(800);
    assert.equal((await preguntas({ salir: 0, perder: 1 })).length, 1);
    await cerrarX().catch(() => {});
    await dormir(1500);
    ws.close(); // con el inspector cogido, el proceso no acaba de irse
    assert.equal(await Promise.race([fin, dormir(8000).then(() => 'no se cierra')]), 0);
  });

  await abrir();
  await paso('otra vez abierta, abre el fichero desde el menú y queda igual', async () => {
    await principal(async ({ BrowserWindow }, fichero) => {
      const { debugger: d } = BrowserWindow.getAllWindows()[0].webContents;
      d.attach();
      await d.sendCommand('DOM.enable');
      await d.sendCommand('Page.enable');
      await d.sendCommand('Page.setInterceptFileChooserDialog', { enabled: true });
      d.on('message', (_, que, { backendNodeId }) => { if (que === 'Page.fileChooserOpened') d.sendCommand('DOM.setFileInputFiles', { files: [fichero], backendNodeId }); });
    }, fichero);
    await pulsar('sesionAbrir');
    await hasta('abierta', async () => (await estado()).hay);
    assert.equal((await estado()).guardada, true);
    assert.notEqual(await como(), antes, 'ya estaba igual antes de reproducir');
    await foto('abierta');
    await hasta('se puede reproducir', async () => (await opcion('sesionTocar')).enabled);
    await pulsar('sesionTocar');
    await hasta('suena', async () => (await estado()).estado === 'sonando');
    await hasta('acaba', async () => (await estado()).estado === 'parado');
    assert.equal(await como(), antes);
  });
  await paso('cerrar grabando pregunta, y con «Sí» se cierra', async () => {
    await pulsar('sesionGrabar');
    await hasta('grabando', async () => (await estado()).grabando);
    await preguntas({ salir: 0, perder: 1 });
    await cerrarX();
    await dormir(1500);
    const dichas = await preguntas({ salir: 0, perder: 0 });
    assert.match(dichas[1] ?? '', PIERDE);
    assert.ok((await estado()).grabando, 'ha dejado de grabar');
    await cerrarX().catch(() => {});
    await dormir(1500);
    ws.close(); // con el inspector cogido, el proceso no acaba de irse
    assert.equal(await Promise.race([fin, dormir(8000).then(() => 'no se cierra')]), 0);
  });
} finally {
  if (proceso?.exitCode === null) proceso.kill();
  await dormir(1000);
  rmSync(datos, { recursive: true, force: true });
}
console.log(fallos ? `MAL: ${fallos}` : 'bien');
process.exit(fallos ? 1 : 0);
