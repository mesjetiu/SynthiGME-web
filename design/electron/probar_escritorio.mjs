/**
 * La aplicación de escritorio de verdad (la empaquetada o `electron .`): se pulsa su menú nativo
 * opción por opción, se mira que la vista WebGL tenga sus texturas y se guarda y se abre un patch
 * con secuenciador.
 *
 * Se abre aparte, con los dos puertos de depuración; si es en otro ordenador, por un túnel:
 *
 *   SynthiGME --inspect=9229 --remote-debugging-port=9222 --user-data-dir=<carpeta vacía>
 *   node design/electron/probar_escritorio.mjs [carpeta para las capturas]
 *
 * INSPECTOR y CDP cambian los puertos. Deja los ajustes como estaban y borra el patch que guarda.
 * Para la sala entre el escritorio y la web: design/sala/probar_sala.mjs con ESCRITORIO=1.
 */
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import WebSocket from 'ws';

const { INSPECTOR = 'http://127.0.0.1:9229', CDP = 'http://127.0.0.1:9222' } = process.env;
const capturas = process.argv[2];
const dormir = (ms) => new Promise(r => setTimeout(r, ms));

// ── El proceso principal, por su inspector ──
const [{ webSocketDebuggerUrl }] = await (await fetch(`${INSPECTOR}/json/list`)).json();
const ws = new WebSocket(webSocketDebuggerUrl.replace(/\/\/[^/]+/, `//${new URL(INSPECTOR).host}`));
await new Promise((bien, mal) => { ws.on('open', bien); ws.on('error', mal); });
let turno = 0;
const esperan = new Map();
ws.on('message', (m) => { const r = JSON.parse(m); esperan.get(r.id)?.(r); });
const principal = async (fn, ...args) => {
  const id = ++turno;
  const r = await new Promise(resolve => {
    esperan.set(id, resolve);
    ws.send(JSON.stringify({ id, method: 'Runtime.evaluate', params: {
      expression: `(${fn})(process.mainModule.require('electron'), ...${JSON.stringify(args)})`, returnByValue: true, awaitPromise: true
    } }));
  });
  if (r.result.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description ?? 'fallo en el proceso principal');
  return r.result.result.value;
};
const menu = () => principal(({ Menu }) => {
  const ir = (items, en) => items.flatMap(i => (i.type === 'separator' ? [] : [{ id: i.id, label: i.label, type: i.type, checked: i.checked, enabled: i.enabled, en }, ...(i.submenu ? ir(i.submenu.items, i.label) : [])]));
  return ir(Menu.getApplicationMenu().items, '');
});
const opcion = async (id) => (await menu()).find(i => i.id === id);
const pulsar = async (id, ms = 250) => {
  await principal(({ Menu, BrowserWindow }, id) => {
    const i = Menu.getApplicationMenu().getMenuItemById(id), w = BrowserWindow.getAllWindows()[0];
    if (!i) throw new Error(`no hay ninguna opción «${id}»`);
    i.click({}, w, w.webContents);
  }, id);
  await dormir(ms);
};

/** Espera a que el menú enseñe lo que toca: sin tarjeta gráfica, pintar puede tener ocupada la página un rato. */
const queda = async (id, que, ms = 15000) => {
  const t = Date.now();
  while (Date.now() - t < ms) {
    const o = await opcion(id);
    if (Object.entries(que).every(([k, v]) => o[k] === v)) return true;
    await dormir(40);
  }
  return false;
};
const exigir = async (id, que, ms) => assert.ok(await queda(id, que, ms), `${id} no llega a ${JSON.stringify(que)}: ${JSON.stringify(await opcion(id))}`);

// ── La página ──
const navegador = await chromium.connectOverCDP(CDP);
const page = navegador.contexts()[0].pages()[0];
const quejas = [];
page.on('console', m => { if (m.type() === 'error') quejas.push(m.text().slice(0, 220)); });
page.on('pageerror', e => quejas.push(`excepción: ${e.message}`));

let fallos = 0;
const paso = async (texto, fn) => {
  try { console.log('✔', texto, await fn() ?? ''); } catch (e) { fallos++; console.log('✖', texto, '\n   ', e.message.split('\n').slice(0, 8).join('\n    ')); }
};
const foto = async (nombre) => { if (capturas) await page.screenshot({ path: `${capturas}/${nombre}.png` }); };
const pagina = (fn, arg) => page.evaluate(fn, arg);

await page.reload();
await page.waitForFunction(() => window._synthApp?.largeMatrixControl?.pinesPuestos && document.getElementById('btnSala'));
await dormir(4000);
// La pregunta de la primera vez (informes anónimos)
await pagina(() => document.querySelector('.confirm-dialog__btn--cancel')?.click());
await dormir(600);

await paso('contexto seguro, crypto.subtle, WebRTC y memoria compartida', async () => {
  const r = await pagina(() => ({ seguro: isSecureContext, aislado: crossOriginIsolated, subtle: !!crypto.subtle, rtc: typeof RTCPeerConnection === 'function' }));
  assert.ok(Object.values(r).every(Boolean), JSON.stringify(r));
});
await paso('versión', () => principal(({ app }) => `${app.getVersion()}, Electron ${process.versions.electron}, ${process.platform}, empaquetada: ${app.isPackaged}`));

// ── Menú ──
const NO = new Set(['recargar', 'salir', 'devTools', 'repositorio', 'fallo', 'versiones', // salen de la aplicación
  'midiExportar', 'midiImportar', 'grabar', // abren el diálogo de ficheros del sistema
  'osc-enable-checkbox', 'osc-sc-send-checkbox', 'osc-sc-receive-checkbox']); // abajo, con la red
await paso('el menú entero, en español', async () => {
  const items = await menu();
  if (!items.some(i => i.label === 'Archivo')) await pulsar('idioma:es', 800);
  const es = await menu();
  assert.deepEqual(es.filter(i => !i.label || /^[a-z]+\.[a-z.]+$/i.test(i.label)), []);
  return `${es.length} opciones en ${es.filter(i => !i.en).length} menús`;
});
await paso('cada casilla se pone y se quita', async () => {
  const mal = [];
  const ids = (await menu()).filter(i => i.type === 'checkbox' && i.enabled && !NO.has(i.id) && !i.id.startsWith('pip-')).map(i => i.id);
  for (const id of ids) {
    const antes = (await opcion(id)).checked;
    await pulsar(id, 0);
    if (!await queda(id, { checked: !antes })) mal.push(`${id} no cambia`);
    await pulsar(id, 0);
    if (!await queda(id, { checked: antes })) mal.push(`${id} no vuelve`);
  }
  assert.deepEqual(mal, []);
  return ids.length;
});
await paso('cada valor de los grupos', async () => {
  const mal = [];
  const todos = (await menu()).filter(i => i.type === 'radio' && i.enabled);
  const grupos = [...new Set(todos.map(i => i.id.split(':')[0]))];
  for (const g of grupos) {
    const antes = todos.find(i => i.id.startsWith(`${g}:`) && i.checked)?.id;
    for (const { id } of todos.filter(i => i.id.startsWith(`${g}:`))) {
      await pulsar(id, g === 'idioma' ? 700 : 350);
      const marcadas = (await menu()).filter(i => i.id?.startsWith(`${g}:`) && i.checked).map(i => i.id);
      if (marcadas.join() !== id) mal.push(`${id} → ${marcadas}`);
    }
    if (antes) await pulsar(antes, 700);
  }
  assert.deepEqual(mal, []);
  return `${todos.length} en ${grupos.length} grupos`;
});
await paso('los paneles flotantes salen y vuelven', async () => {
  await pulsar('modoTrabajo:pip', 1500);
  await pulsar('pip-panel-3');
  await exigir('pip-panel-3', { checked: true });
  await exigir('bloqueoPan', { enabled: true });
  await pulsar('bloqueoPan');
  await exigir('bloqueoPan', { checked: true });
  await pulsar('bloqueoPan');
  await exigir('bloqueoPan', { checked: false });
  await pulsar('devolverTodos');
  await exigir('pip-panel-3', { checked: false }, 30000);
  await pulsar('modoTrabajo:zoom', 1500);
});
await paso('los candados de la vista general', async () => {
  await exigir('bloqueoZoom', { enabled: true });
  await pulsar('bloqueoZoom');
  await exigir('bloqueoZoom', { checked: true });
  assert.equal(await pagina(() => document.getElementById('btnLockZoom').getAttribute('aria-pressed')), 'true');
  await pulsar('bloqueoZoom');
});
await paso('silencio, y las pestañas de Ajustes', async () => {
  const antes = (await opcion('mute')).label;
  await pulsar('mute');
  assert.notEqual((await opcion('mute')).label, antes);
  await pulsar('mute');
  for (const [id, tab] of [['ajustesAudio', 'audio'], ['ajustesMidi', 'midi'], ['ajustesOsc', 'osc'], ['acercaDe', 'about']]) {
    await pulsar(id, 500);
    assert.equal(await pagina(() => window._synthApp.settingsModal.isOpen && window._synthApp.settingsModal.activeTab), tab);
  }
  await pagina(() => window._synthApp.settingsModal.close());
});
await paso('OSC: se enciende, escucha en la red y se apaga', async () => {
  const encender = async () => { await pulsar('osc-enable-checkbox', 1500); return (await opcion('osc-enable-checkbox')).checked; };
  const estaba = (await opcion('osc-enable-checkbox')).checked;
  assert.equal(await encender(), !estaba);
  const estado = await pagina(() => window.oscAPI.getStatus());
  assert.equal(await encender(), estaba);
  return JSON.stringify(estado);
});
await paso('reiniciar pregunta antes', async () => {
  await pulsar('reiniciar', 600);
  assert.ok(await pagina(() => document.querySelector('.confirm-dialog')?.getBoundingClientRect().width > 0));
  await pagina(() => document.querySelector('.confirm-dialog__btn--cancel').click());
  await dormir(400);
});

// ── Vista ──
await paso('la vista general, con sus fondos y texturas', async () => {
  await pulsar('zoomReset', 2500);
  await foto('general');
  const r = await pagina(() => {
    const info = (c) => { try { return c.getContext('webgl2'); } catch { return null; } };
    const gl = document.createElement('canvas').getContext('webgl2');
    const ext = gl?.getExtension('WEBGL_debug_renderer_info');
    return { tarjeta: gl ? gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER) : null,
      lienzosWebGL: [...document.querySelectorAll('canvas')].filter(c => c.width > 0 && info(c)?.isContextLost() === false).length,
      clases: document.body.className };
  });
  assert.ok(r.tarjeta, `sin WebGL: ${r.clases}`);
  return JSON.stringify(r);
});
await paso('de cerca', async () => {
  for (const id of ['panel-5', 'panel-output']) {
    await pagina((id) => window.__synthAnimateToPanel(id), id);
    await dormir(2500);
    await foto(id);
  }
  await pulsar('zoomReset', 1500);
});

// ── Patch con secuenciador, por la ventana de patches ──
await paso('un patch con secuenciador se guarda y se abre igual', async () => {
  const nombre = `prueba de escritorio ${Date.now()}`;
  const foto = () => pagina(() => { const { matrixAudio, matrixControl, ...m } = window._synthApp._serializeCurrentState().modules; return JSON.stringify({ ...m, pines: [window._synthApp.largeMatrixAudio, window._synthApp.largeMatrixControl].map(x => x.pinesPuestos().sort()) }); });
  await pagina(() => {
    const app = window._synthApp, sec = app._sequencerModule;
    sec._escribir(0, Uint8Array.from({ length: 8192 }, (_, i) => (i % 8 === 7 ? 0 : i % 8 === 6 ? (i >> 3) & 15 : (i * 37) >> 2)));
    sec.setMemoria(sec.getMemoria());
    app._oscillatorUIs['panel3-osc-1'].knobs[6].setValue(3.21);
    app.largeMatrixAudio.getPinElement(3, 4).click();
  });
  const guardado = await foto();
  const memoria = await pagina(() => window._synthApp._sequencerModule.getMemoria().length);
  assert.ok(memoria > 1000, `la memoria del secuenciador ocupa ${memoria}`);
  await pulsar('patches', 800);
  assert.equal((await opcion('patches')).checked, true);
  await page.fill('.patch-browser__name-input', nombre);
  await pagina(() => document.querySelector('.patch-browser__btn--primary').click());
  await dormir(1200);
  await pagina(() => document.dispatchEvent(new CustomEvent('synth:resetToDefaults')));
  await dormir(2500);
  assert.notEqual(await foto(), guardado, 'al reiniciar tenía que cambiar');
  if (!(await opcion('patches')).checked) await pulsar('patches', 800);
  const elegir = () => pagina((nombre) => [...document.querySelectorAll('.patch-browser__item')].find(i => i.textContent.includes(nombre)).click(), nombre);
  const aceptar = () => pagina(() => document.querySelector('.confirm-dialog__btn--confirm')?.click());
  await elegir();
  await pagina(() => document.querySelector('.patch-browser__action-btn').click());
  await dormir(600); await aceptar(); await dormir(3000);
  const abierto = await foto();
  if (!(await opcion('patches')).checked) await pulsar('patches', 800);
  await elegir();
  await pagina(() => document.querySelector('.patch-browser__action-btn--danger').click());
  await dormir(600); await aceptar(); await dormir(800);
  if ((await opcion('patches')).checked) await pulsar('patches', 800);
  assert.equal(abierto, guardado);
  return `${memoria} caracteres de memoria de secuenciador`;
});

await paso('el audio', async () => {
  const r = await pagina(async () => { const c = window._synthApp.engine.audioCtx; return { estado: c?.state, hz: c?.sampleRate, canales: c?.destination.maxChannelCount }; });
  return `${JSON.stringify(r)} (que suene bien solo se sabe oyéndolo)`;
});
console.log('errores de consola:', JSON.stringify([...new Set(quejas)].slice(0, 12), null, 1));
ws.close();
console.log(fallos ? `${fallos} fallos` : 'Todo bien');
process.exit(fallos ? 1 : 0);
