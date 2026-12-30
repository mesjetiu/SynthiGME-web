// Los bloques de sonido cortos en la aplicación de escritorio abierta de verdad: el ajuste se pone en Ajustes → Audio,
// se cierra, se vuelve a abrir, y se mira el baseLatency que dice la página y que suene (el pico de lo que sale).
// Uso: node scripts/build.mjs --outdir=dist-app && xvfb-run -a node design/nativo/bloques.mjs
// Sin tarjeta hace falta una salida nula de PulseAudio o PipeWire (PULSE_SERVER); con MONITOR=<su monitor>, mira también
// con parec el pico de lo que le ha llegado. PUERTO, el del inspector.
// APLICACION=<AppImage>: prueba ese fichero, con el encierro de Chromium (sandbox) si el sistema lo deja, y no la carpeta.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import WebSocket from 'ws';

const PUERTO = Number(process.env.PUERTO ?? 9729);
const EMPAQUETADA = process.env.APLICACION;
const datos = mkdtempSync(join(tmpdir(), 'synthi-bloques-'));
const fichero = join(datos, 'bloques-cortos.json');
const dormir = (ms) => new Promise(r => setTimeout(r, ms));
const hasta = async (que, mira, ms = 60000) => {
  for (const t = Date.now(); ;) {
    const r = await mira();
    if (r) return r;
    if (Date.now() - t > ms) throw new Error(`no llega: ${que}`);
    await dormir(100);
  }
};
let proceso, ws, fin, turno = 0;
const esperan = new Map();
async function principal(fn, ...args) {
  const id = ++turno;
  const r = await new Promise((bien, mal) => {
    esperan.set(id, { bien, mal });
    ws.send(JSON.stringify({ id, method: 'Runtime.evaluate', params: {
      expression: `(${fn})(process.mainModule.require('electron'), ...${JSON.stringify(args)})`, returnByValue: true, awaitPromise: true, userGesture: true
    } }));
  });
  if (r.result.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description ?? 'fallo en el proceso principal');
  return r.result.result.value;
}
const pagina = (fn, ...args) => principal(({ BrowserWindow }, codigo) => BrowserWindow.getAllWindows()[0].webContents.executeJavaScript(codigo, true), `(${fn})(...${JSON.stringify(args)})`);

async function abrir(...mas) {
  const propias = [`--inspect=${PUERTO}`, `--user-data-dir=${datos}`, ...mas];
  proceso = EMPAQUETADA
    ? spawn(EMPAQUETADA, propias, { stdio: 'ignore' })
    : spawn('node_modules/electron/dist/electron', ['.', '--no-sandbox', '--enable-unsafe-swiftshader', ...propias], { stdio: 'ignore' });
  fin = new Promise(r => proceso.once('exit', (codigo, senal) => r(senal ?? codigo)));
  const [{ webSocketDebuggerUrl }] = await hasta('el inspector', () => fetch(`http://127.0.0.1:${PUERTO}/json/list`).then(r => r.json(), () => null));
  ws = new WebSocket(webSocketDebuggerUrl);
  ws.on('message', (m) => { const r = JSON.parse(m); esperan.get(r.id)?.bien(r); esperan.delete(r.id); });
  ws.on('close', () => { for (const { mal } of esperan.values()) mal(new Error('la aplicación se ha cerrado')); esperan.clear(); });
  await new Promise((bien, mal) => { ws.on('open', bien); ws.on('error', mal); });
  // el AppImage puede lanzar la aplicación con otro pid: se conoce por su carpeta de datos
  assert.equal(await hasta('la aplicación', () => principal(({ app }) => app.isReady() && app.getPath('userData')).catch(() => false)), datos, 'el inspector es de otra aplicación');
  await hasta('la página', () => pagina(() => !!window._synthApp?.sesiones && !document.querySelector('#splash')).catch(() => false), 120000);
  await dormir(1500);
  await pagina(() => document.querySelector('.confirm-dialog__btn--cancel')?.click());
}
async function cerrar() {
  await principal(({ dialog, BrowserWindow }) => {
    dialog.showMessageBox = async () => ({ response: 0 });
    dialog.showMessageBoxSync = () => 0;
    setTimeout(() => BrowserWindow.getAllWindows()[0].close(), 50);
  });
  await dormir(1500);
  ws.close(); // con el inspector cogido, el proceso no acaba de irse
  assert.equal(await Promise.race([fin, dormir(15000).then(() => 'no se cierra')]), 0);
}
/** Le pone un tono a la salida y dice el baseLatency y el pico de 2 s de lo que va a la tarjeta. */
const medir = () => pagina(async () => {
  const { engine } = window._synthApp;
  engine.start?.();
  const ctx = engine.audioCtx;
  await ctx.resume();
  const oido = ctx.createAnalyser(), tono = ctx.createOscillator(), nivel = ctx.createGain();
  nivel.gain.value = 0.1;
  tono.connect(nivel).connect(oido).connect(ctx.destination);
  tono.start();
  // El arranque aparte: en un ordenador cargado tarda, y no dice nada de si luego va seguido
  const pedido = performance.now(), parado = ctx.currentTime;
  while (ctx.currentTime < parado + 0.5 && performance.now() < pedido + 20000) await new Promise(r => setTimeout(r, 20));
  const arranque = performance.now() - pedido;
  const muestras = new Float32Array(oido.fftSize), antes = ctx.currentTime, reloj = performance.now();
  let pico = 0;
  for (let i = 0; i < 40; i++) {
    await new Promise(r => setTimeout(r, 50));
    oido.getFloatTimeDomainData(muestras);
    for (const m of muestras) pico = Math.max(pico, Math.abs(m));
  }
  const ritmo = 1000 * (ctx.currentTime - antes) / (performance.now() - reloj);
  tono.stop();
  return { base: 1000 * ctx.baseLatency, frecuencia: ctx.sampleRate, pico, arranque, ritmo };
});
/** Lo que llega de verdad a la salida mientras corre `fn`: su pico, o null si no hay monitor que escuchar. */
async function escuchando(fn) {
  if (!process.env.MONITOR) return [await fn(), null];
  const parec = spawn('parec', ['-d', process.env.MONITOR, '--format=float32le', '--channels=2'], { stdio: ['ignore', 'pipe', 'inherit'] });
  const trozos = [];
  parec.stdout.on('data', (d) => trozos.push(d));
  const cerrado = new Promise((bien, mal) => { parec.once('close', bien); parec.once('error', mal); });
  const r = await Promise.race([fn(), cerrado.then(() => { throw new Error('parec se ha cerrado solo'); })]);
  parec.kill();
  await cerrado;
  const todo = Buffer.concat(trozos);
  let pico = 0;
  for (let i = 0; i + 4 <= todo.length; i += 4) pico = Math.max(pico, Math.abs(todo.readFloatLE(i)));
  return [r, pico];
}
/** Pulsa el interruptor de Ajustes, y dice cómo queda. Sin `si`, solo mira. */
const ajuste = (si) => pagina((si) => {
  const { settingsModal } = window._synthApp;
  settingsModal._asegurarPestana?.('audio');
  const c = settingsModal.modal.querySelector('#bloquesCortosCheckbox');
  if (si !== null && c.checked !== si) c.click();
  return c.checked;
}, si ?? null);
const enElMenu = () => principal(({ Menu }) => Menu.getApplicationMenu().getMenuItemById('bloquesCortosCheckbox')?.checked);

let fallos = 0;
async function caso(texto, { opciones = [], bloque, puesto, luego }) {
  await abrir(...opciones);
  try {
    assert.equal(await ajuste(), puesto);
    await hasta('el menú', async () => await enElMenu() === puesto, 5000);
    const [m, fuera] = await escuchando(medir);
    console.log('  ', texto, `· baseLatency ${m.base.toFixed(2)} ms (a ${m.frecuencia}) · pico ${m.pico.toFixed(3)} · en la salida ${fuera?.toFixed(3) ?? 'sin mirar'} · medio segundo en ${m.arranque.toFixed(0)} ms · y luego, a ${m.ritmo.toFixed(3)} del tiempo real`);
    if (luego !== undefined) {
      assert.equal(await ajuste(luego), luego);
      assert.deepEqual(JSON.parse(readFileSync(fichero, 'utf8')), { activo: luego });
    }
    // Lo último, para que un fallo aquí no deje el ajuste a medias y arrastre al caso siguiente
    assert.ok(m.pico > 0.01 && (fuera === null || fuera > 0.01), 'no suena');
    assert.ok(Math.abs(m.ritmo - 1) < 0.1, 'el sonido no va al paso del reloj');
    assert.ok(Math.abs(m.base - 1000 * bloque / m.frecuencia) < 0.05, `se esperaba un bloque de ${bloque}`);
    console.log('✔', texto);
  } catch (e) { fallos++; console.log('✖', texto, e.message); }
  await cerrar();
}
try {
  assert.ok(!existsSync(fichero));
  await caso('de fábrica', { bloque: 512, puesto: false, luego: true });
  await caso('puesto, y vuelta a abrir', { bloque: 128, puesto: true });
  await caso('puesto, y con 256 por la línea de órdenes', { opciones: ['--audio-buffer-size=256'], bloque: 256, puesto: true, luego: false });
  await caso('quitado, y vuelta a abrir', { bloque: 512, puesto: false });
  writeFileSync(fichero, '{"activo":tr');
  await caso('con el fichero roto', { bloque: 512, puesto: false });
} catch (e) {
  fallos++;
  console.log('✖', e.message);
} finally {
  if (proceso?.exitCode === null && proceso.signalCode === null) proceso.kill('SIGKILL');
  await dormir(1000);
  rmSync(datos, { recursive: true, force: true });
}
console.log(fallos ? `MAL: ${fallos}` : 'bien');
process.exit(fallos ? 1 : 0);
