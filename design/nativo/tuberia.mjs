// Cuánto pasa desde que la ventana recibe la tecla hasta que la orden llega al programa que suena: ventana → proceso
// principal → tubería. Con la aplicación de verdad y un programa de mentira que apunta la hora de cada línea.
// Uso: node scripts/build.mjs --outdir=dist-app
//      xvfb-run -a node design/nativo/tuberia.mjs <fichero.json> [pulsaciones=200]     (una tanda por vez)
// Con SONDA=1, además, cuánto cuesta medir de nuevo dónde está cada tecla, que es lo primero que hace la página: no vale
// como tanda, porque se lo adelanta.
// La hora de la tecla es la del suceso (event.timeStamp), que nace al entrar en Electron: el ratón o el teclado de
// verdad y el sistema van antes, y no se miden. El Synthi va encendido, con sus worklets en marcha.
// Los relojes: el principal y el de mentira se comparan por el reloj del sistema que comparten; la ventana y el
// principal, preguntándose la hora muchas veces (el desfase queda entre lo que da la ida y lo que da la vuelta).
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import WebSocket from 'ws';

const destino = resolve(process.argv[2]);
const CUANTAS = Number(process.argv[3] ?? 200);
const PUERTO = 9342;
const REGLA = { mediana: 2, p99: 5 };
const datos = mkdtempSync(join(tmpdir(), 'synthi-tuberia-'));
const LLEGADAS = join(datos, 'llegadas.jsonl');
const dormir = (ms) => new Promise(r => setTimeout(r, ms));
const carga = () => readFileSync('/proc/loadavg', 'utf8').split(' ').slice(0, 3).map(Number);
const hasta = async (que, mira, ms = 30000) => {
  for (const t = Date.now(); ;) {
    const r = await mira();
    if (r) return r;
    if (Date.now() - t > ms) throw new Error(`no llega: ${que}`);
    await dormir(50);
  }
};

let ws, turno = 0;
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
const lista = async () => {
  await hasta('la página', () => pagina(() => !!window._synthApp?.sesiones && !document.querySelector('#splash')).catch(() => false), 120000);
  await dormir(1500);
  await pagina(() => document.querySelector('.confirm-dialog__btn--cancel')?.click());
};
const llegadas = () => readFileSync(LLEGADAS, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l));

/** Cuánto va adelantado el reloj de la ventana al del principal, en ms: entre qué dos valores está seguro. */
const desfaseVentana = () => principal(async ({ BrowserWindow }) => {
  const { webContents } = BrowserWindow.getAllWindows()[0], hora = () => performance.timeOrigin + performance.now();
  let de = -Infinity, a = Infinity;
  for (let i = 0; i < 300; i++) {
    const ida = hora(), alli = await webContents.executeJavaScript('performance.timeOrigin + performance.now()'), vuelta = hora();
    de = Math.max(de, alli - vuelta);
    a = Math.min(a, alli - ida);
    await new Promise(r => setTimeout(r, 5));
  }
  return { de, a };
});
/** Cuánto va adelantado el reloj del principal al del programa de mentira, en ms. */
async function desfasePrograma() {
  const p = await principal(() => { const a = process.hrtime.bigint(), h = performance.timeOrigin + performance.now(), b = process.hrtime.bigint(); return { h, mono: Number(a + b) / 2e6 }; });
  const m = llegadas().at(-1).reloj;
  return (p.h - p.mono) - (m.h - m.mono);
}
const parte = (v, q) => { const o = [...v].sort((a, b) => a - b); return o[Math.min(o.length - 1, Math.ceil(q * o.length) - 1)]; };
const resumen = (v) => Object.fromEntries([['mediana', .5], ['p90', .9], ['p99', .99], ['maximo', 1]].map(([n, q]) => [n, +parte(v, q).toFixed(3)]));

let proceso, codigo = 1;
try {
  if (await fetch(`http://127.0.0.1:${PUERTO}/json/list`).then(() => true, () => false)) throw new Error(`el puerto ${PUERTO} ya lo tiene otra`);
  proceso = spawn('node_modules/electron/dist/electron', ['.', '--no-sandbox', `--inspect=${PUERTO}`, `--user-data-dir=${datos}`, '--enable-unsafe-swiftshader', '--mute-audio'], {
    stdio: 'ignore', detached: true, env: { ...process.env, SYNTHIGME_SONIDO: resolve('design/nativo/programa_de_mentira.mjs'), LLEGADAS }
  });
  const [{ webSocketDebuggerUrl }] = await hasta('el inspector', () => fetch(`http://127.0.0.1:${PUERTO}/json/list`).then(r => r.json(), () => null), 60000);
  ws = new WebSocket(webSocketDebuggerUrl);
  ws.on('message', (m) => { const r = JSON.parse(m); esperan.get(r.id)?.bien(r); esperan.delete(r.id); });
  ws.on('close', () => { for (const { mal } of esperan.values()) mal(new Error('la aplicación se ha cerrado')); esperan.clear(); });
  await new Promise((bien, mal) => { ws.on('open', bien); ws.on('error', mal); });
  await hasta('la ventana', () => principal(({ BrowserWindow }) => BrowserWindow.getAllWindows().length > 0).catch(() => false));
  assert.equal(await principal(({ app }) => app.getPath('userData')), datos, 'esta aplicación es de otra');
  await lista();
  await pagina(() => { localStorage.setItem('synthigme-encender-al-abrir', 'true'); localStorage.setItem('synthigme-sonido-nativo', 'true'); });
  await principal(({ BrowserWindow }) => { BrowserWindow.getAllWindows()[0].webContents.reload(); });
  await dormir(1000);
  await lista();
  await hasta('el Synthi encendido', () => { try { return llegadas().some(l => l.lineas.includes('nivel 0.2')); } catch { return false; } });

  // Lo que se apunta por el camino: el suceso, cuando la página empieza a atenderlo, cuando pide la nota y cuando el principal la escribe
  await principal(() => {
    globalThis.__escritas = [];
    const { Socket } = process.mainModule.require('net'), { write } = Socket.prototype;
    Socket.prototype.write = function (x, ...resto) {
      if (typeof x === 'string' && x.startsWith('nota ')) globalThis.__escritas.push(performance.timeOrigin + performance.now());
      return write.call(this, x, ...resto);
    };
  });
  await pagina((sonda) => {
    window.__sucesos = []; window.__sonda = []; window.__atendidos = []; window.__pedidas = [];
    window.addEventListener('pointerdown', (e) => {
      window.__atendidos.push(performance.timeOrigin + performance.now());
      window.__sucesos.push(performance.timeOrigin + e.timeStamp);
      if (!sonda) return;
      const t = performance.now();
      for (const k of document.querySelectorAll('.white-key, .black-key')) k.getBoundingClientRect();
      window.__sonda.push(performance.now() - t);
    }, true);
    const { upper } = window._synthApp._keyboardModules, { noteOn } = upper;
    upper.noteOn = function (...a) { window.__pedidas.push(performance.timeOrigin + performance.now()); return noteOn.apply(this, a); };
  }, !!process.env.SONDA);
  // Las teclas blancas del centro del teclado de arriba, en su ventana: las del mueble son un dibujo, y ahí las de verdad
  // están debajo, ocultas. Por eso se pregunta qué hay en el sitio que se va a pulsar
  const teclas = () => pagina(() => {
    const sitio = (r) => [Math.round(r.left + r.width / 2), Math.round(r.bottom - r.height * 0.1)];
    const cajas = [...document.querySelectorAll('.white-key')].map(k => [k, k.getBoundingClientRect()])
      .filter(([k, r]) => r.width > 3 && document.elementFromPoint(...sitio(r))?.closest('.white-key') === k).map(([, r]) => r);
    if (!cajas.length) return null;
    const arriba = Math.min(...cajas.map(r => r.top)), fila = cajas.filter(r => r.top < arriba + 5).sort((a, b) => a.left - b.left), medio = fila.length >> 1;
    return fila.slice(medio - 3, medio + 4).map(sitio);
  });
  if (!await teclas()) {
    await principal(({ Menu, BrowserWindow }) => { const w = BrowserWindow.getAllWindows()[0]; Menu.getApplicationMenu().getMenuItemById('teclados').click({}, w, w.webContents); });
  }
  await hasta('los teclados', teclas);
  await dormir(1500);
  const sitios = await teclas();
  const pulsa = (sitios, esperas) => principal(async ({ BrowserWindow }, sitios, esperas) => {
    const { webContents } = BrowserWindow.getAllWindows()[0], dormir = (ms) => new Promise(r => setTimeout(r, ms));
    for (let i = 0; i < esperas.length; i++) {
      const [x, y] = sitios[i * 3 % sitios.length];
      webContents.sendInputEvent({ type: 'mouseMove', x, y });
      await dormir(40);
      webContents.sendInputEvent({ type: 'mouseDown', x, y, button: 'left', clickCount: 1 });
      await dormir(60);
      webContents.sendInputEvent({ type: 'mouseUp', x, y, button: 'left', clickCount: 1 });
      await dormir(esperas[i] - 100);
    }
  }, sitios, esperas);
  // Dos de prueba, para no lanzar la tanda si las teclas no son esas
  await pulsa(sitios, [300, 300]);
  const recoge = async () => ({
    ...await pagina(() => ({ sucesos: window.__sucesos.splice(0), atendidos: window.__atendidos.splice(0), pedidas: window.__pedidas.splice(0), aLaVista: document.visibilityState })),
    escritas: await principal(() => globalThis.__escritas.splice(0))
  });
  const prueba = await recoge();
  assert.deepEqual([prueba.sucesos.length, prueba.pedidas.length, prueba.escritas.length], [2, 2, 2], 'las teclas de prueba no llegan');
  assert.equal(prueba.aLaVista, 'visible');

  // La carga del arranque de la propia aplicación cuenta: se le deja bajar, con un límite
  const LIMITE = Number(process.env.CARGA ?? 2);
  await hasta(`la carga de 5 minutos por debajo de ${LIMITE}`, async () => carga()[1] < LIMITE || (await dormir(15000), false), 15 * 60000);
  const antes = { carga: carga(), ventana: await desfaseVentana(), programa: await desfasePrograma() };
  const desde = llegadas().length;
  const esperas = Array.from({ length: CUANTAS }, () => 150 + Math.random() * 200);
  await pulsa(sitios, esperas);
  await dormir(500);
  const despues = { ventana: await desfaseVentana(), programa: await desfasePrograma(), carga: carga() };
  const { sucesos, atendidos, pedidas, escritas, aLaVista } = await recoge();
  const llegan = llegadas().slice(desde).flatMap(l => l.lineas.filter(x => x.startsWith('nota ')).map(() => l.t));
  const cuantas = { pulsadas: CUANTAS, sucesos: sucesos.length, pedidas: pedidas.length, escritas: escritas.length, llegan: llegan.length };
  console.log('cuántas', JSON.stringify(cuantas), '· ventana', aLaVista);
  assert.ok([sucesos, pedidas, escritas, llegan].every(v => v.length === CUANTAS), 'no han llegado todas: no se pueden emparejar');

  if (process.env.SONDA) console.log('sonda', JSON.stringify(resumen(await pagina(() => window.__sonda.splice(0)))));

  // Lo que hay que quitarle a cada resta por la diferencia de relojes: el centro de lo que se sabe, y su duda
  const de = Math.max(antes.ventana.de, despues.ventana.de), a = Math.min(antes.ventana.a, despues.ventana.a);
  const relojes = {
    ventana_principal: +((de + a) / 2).toFixed(3), duda: +((a - de) / 2).toFixed(3),
    principal_programa: +((antes.programa + despues.programa) / 2).toFixed(3), se_mueve: +Math.abs(despues.programa - antes.programa).toFixed(3)
  };
  const vp = relojes.ventana_principal, pp = relojes.principal_programa;
  const bruto = sucesos.map((t, i) => llegan[i] - t), total = bruto.map(x => x + vp + pp);
  const r = {
    cuantas, relojes, detalle_relojes: { antes, despues }, bruto: resumen(bruto), total: resumen(total),
    tramos: {
      suceso_a_pagina: resumen(sucesos.map((t, i) => atendidos[i] - t)),
      dentro_de_la_pagina: resumen(atendidos.map((t, i) => pedidas[i] - t)),
      pagina_a_principal: resumen(pedidas.map((t, i) => escritas[i] - t + vp)),
      principal_a_programa: resumen(escritas.map((t, i) => llegan[i] - t + pp))
    }
  };
  // Con la duda de los relojes en contra
  r.cumple = r.total.mediana + relojes.duda <= REGLA.mediana && r.total.p99 + relojes.duda <= REGLA.p99;
  for (const [que, v] of Object.entries({ cargas: [antes.carga, despues.carga], relojes, ...r.tramos, bruto: r.bruto, total: r.total, cumple: r.cumple })) console.log(que, JSON.stringify(v));
  writeFileSync(destino, JSON.stringify({ ...r, cada_una: total.map(x => +x.toFixed(3)) }));
  codigo = 0;
} catch (e) {
  console.log('✖', e.message);
} finally {
  ws?.close();
  if (proceso) { try { process.kill(-proceso.pid, 'SIGKILL'); } catch { /* ya se ha ido */ } }
  await dormir(1000);
  rmSync(datos, { recursive: true, force: true });
}
process.exit(codigo);
