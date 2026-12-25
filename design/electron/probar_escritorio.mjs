/**
 * La aplicación de escritorio de verdad (la empaquetada o `electron .`): se pulsa su menú nativo
 * opción por opción, se mira que la vista WebGL tenga sus texturas y se guarda y se abre un patch
 * con secuenciador. Además: pantalla completa, exportar e importar, un sonido grabado de punta a
 * punta, un tutorial entero, los teclados y la sesión que se recupera al volver a abrir.
 *
 * Se abre aparte, con los dos puertos de depuración; si es en otro ordenador, por un túnel:
 *
 *   SynthiGME --inspect=9229 --remote-debugging-port=9222 --user-data-dir=<carpeta vacía>
 *   node design/electron/probar_escritorio.mjs [carpeta para las capturas]
 *
 * Sin tarjeta gráfica (un servidor, con xvfb-run), --enable-unsafe-swiftshader le da WebGL por software.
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
// Playwright se queda con las descargas, y Electron ni se entera: se le devuelven
await (await navegador.newBrowserCDPSession()).send('Browser.setDownloadBehavior', { behavior: 'default' });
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

// ── Lo que Chromium solo deja con un gesto del usuario ──
// Playwright da por hecho un gesto en cada evaluate(), y dura unos segundos: hay que esperar a que se
// pase, o saldría bien lo que al pulsar el menú de verdad no va.
const sinGesto = async () => {
  const activo = () => principal(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].webContents.executeJavaScript('navigator.userActivation.isActive'));
  while (await activo()) await dormir(500);
};
/** Lo próximo que se descargue, sin que pregunte dónde: { nombre, bytes en base64 } */
const descarga = async (pedir) => {
  await principal(({ session, app }) => {
    const [fs, ruta] = ['fs', 'path'].map(process.mainModule.require);
    globalThis.__descarga = new Promise((bien) => {
      session.defaultSession.once('will-download', (_, item) => {
        const destino = ruta.join(app.getPath('temp'), `synthigme-prueba-${Date.now()}`);
        item.setSavePath(destino);
        item.once('done', (_, estado) => {
          const datos = estado === 'completed' ? fs.readFileSync(destino).toString('base64') : null;
          fs.rmSync(destino, { force: true });
          bien({ nombre: item.getFilename(), estado, datos });
        });
      });
    });
  });
  await pedir();
  const d = await principal(() => Promise.race([globalThis.__descarga, new Promise(r => setTimeout(r, 20000, { estado: 'no llega' }))]));
  assert.equal(d.estado, 'completed', JSON.stringify(d).slice(0, 200));
  return { nombre: d.nombre, datos: Buffer.from(d.datos, 'base64') };
};
await paso('pantalla completa, y el menú vuelve al salir', async () => {
  const como = () => principal(({ BrowserWindow }) => { const [w] = BrowserWindow.getAllWindows(); return [w.isFullScreen(), w.isMenuBarVisible()]; });
  await sinGesto();
  await pulsar('pantallaCompleta', 2500);
  assert.equal((await como())[0], true);
  assert.ok(await pagina(() => !!document.fullscreenElement));
  await foto('completa');
  await pulsar('pantallaCompletaF11', 2500);
  assert.deepEqual(await como(), [false, true]);
});
await paso('las asignaciones MIDI se exportan y se importan', async () => {
  const { nombre, datos } = await descarga(async () => { await sinGesto(); await pulsar('midiExportar', 0); });
  JSON.parse(datos);
  const selector = page.waitForEvent('filechooser', { timeout: 20000 });
  selector.catch(() => {});
  await dormir(300);
  await sinGesto();
  await pulsar('midiImportar', 0);
  await (await selector).setFiles({ name: nombre, mimeType: 'application/json', buffer: datos });
  return nombre;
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
    app._oscillatorUIs['panel3-osc-1'].knobs[2].setValue(0.42);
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

await paso('se abre apagado, y la llave lo enciende y lo apaga desde el menú', async () => {
  const motor = () => pagina(() => window._synthApp.engine.audioCtx?.state);
  if ((await opcion('llave')).label === 'Apagar') await pulsar('llave', 1500);
  assert.equal(await motor(), 'suspended');
  await sinGesto();
  await pulsar('llave', 2500);
  await exigir('llave', { label: 'Apagar' });
  assert.equal(await motor(), 'running');
  await pulsar('llave', 1500);
  assert.equal(await motor(), 'suspended');
  await foto('apagado');
  await pulsar('llave', 2500);
  assert.equal(await motor(), 'running');
});
await paso('un oscilador suena y se graba', async () => {
  await pagina(async () => {
    const app = window._synthApp, { sourceMap, destMap } = app._panel3Routing;
    await app.ensureAudio?.();
    const fila = [...sourceMap].find(([, s]) => s.kind === 'panel3Osc' && s.oscIndex === 0 && s.channelId === 'sineSaw')[0];
    const columna = [...destMap].find(([, d]) => d.kind === 'outputBus' && d.bus === 1)[0];
    app.largeMatrixAudio.getPinElement(fila, columna).click();
    app._oscillatorUIs['panel3-osc-1'].knobs[2].setValue(1);
    app._oscillatorUIs['panel3-osc-1'].knobs[6].setValue(5);
    app._outputChannelsPanel.channels[0].ponerEncendido(true);
    app.engine.setOutputLevel(0, 1);
  });
  await dormir(1500);
  const { nombre, datos } = await descarga(async () => {
    await sinGesto();
    await pulsar('grabar', 0);
    await exigir('grabar', { label: 'Parar de grabar' });
    await dormir(3000);
    await sinGesto();
    await pulsar('grabar', 0);
  });
  await pagina(() => document.dispatchEvent(new CustomEvent('synth:resetToDefaults')));
  const r = await pagina(async (datos) => {
    const audio = await window._synthApp.engine.audioCtx.decodeAudioData(Uint8Array.from(atob(datos), c => c.charCodeAt(0)).buffer);
    return { canales: audio.numberOfChannels, segundos: audio.duration, pico: audio.getChannelData(0).reduce((m, v) => Math.max(m, Math.abs(v)), 0) };
  }, datos.toString('base64'));
  assert.ok(r.pico > 0.01 && r.segundos > 2, `${nombre}: ${JSON.stringify(r)}`);
  return `${nombre}: ${JSON.stringify(r)}`;
});
await paso('la regleta: la luz de la clavija sigue al sonido, y un enchufe se une y se quita en su caja', async () => {
  const mira = () => pagina(() => {
    const el = (id, q) => document.querySelector(`[data-enchufe="${id}"] ${q}`);
    return { luz: el('pan-1', '.regleta-piloto').className, puesta: !el('out-3', '.regleta-clavija').hidden, unido: window._synthApp.audioSettingsModal.outputRouting[2][0] };
  });
  assert.match((await mira()).luz, /esta-viva/);
  await pagina(() => window.__synthAnimateToPanel('panel-a', 100));
  await dormir(1500);
  await page.click('[data-enchufe="out-3"]');
  for (const unido of [true, false]) {
    await page.click('.conexiones-caja button[data-sitio="0"]');
    await dormir(300);
    const { luz, ...hay } = await mira();
    assert.deepEqual(hay, { puesta: unido, unido });
    if (unido) await foto('regleta');
  }
  await page.keyboard.press('Escape');
  await pagina(() => window.__synthAnimateToPanel(null, 100));
  await dormir(1200);
});
await paso('los tutoriales y los teclados', async () => {
  await pulsar('aprender', 1500);
  const cuantos = await pagina(() => document.querySelectorAll('.tutorial-tarjeta.es-menu [data-tutorial]').length);
  assert.ok(cuantos > 0, 'no sale la lista');
  await foto('tutoriales');
  await pagina(() => document.querySelector('.tutorial-tarjeta__boton--salir').click());
  const antes = (await opcion('teclados')).checked;
  await pulsar('teclados', 1200);
  await exigir('teclados', { checked: !antes });
  await foto('teclados');
  await pulsar('teclados', 1200);
  await exigir('teclados', { checked: antes });
  return `${cuantos} tutoriales`;
});
await paso('el tutorial de guardar y grabar, entero: el sonido se guarda, se carga, y lo grabado acaba en un fichero', async () => {
  const boton = (texto) => page.locator('.tutorial-tarjeta button', { hasText: new RegExp(`^${texto}$`) });
  const suyos = () => pagina(() => window._synthApp.patchBrowser._loadPatches().then(() => window._synthApp.patchBrowser.patches.map(p => p.id)));
  const antes = await suyos();
  await pulsar('aprender', 1500);
  await pagina(() => document.querySelector('.es-menu [data-tutorial="guardar-y-grabar"]').click());
  await dormir(1000);
  await boton('Empezar').click();
  await dormir(2500);
  const { nombre, datos } = await descarga(async () => {
    while (await boton('Siguiente').count()) {
      if (await boton('Siguiente').isDisabled()) {
        await sinGesto();
        await pagina(() => [...document.querySelectorAll('.tutorial-tarjeta button')].find(b => b.textContent === 'Hazlo por mí').click());
        await page.waitForFunction(() => [...document.querySelectorAll('.tutorial-tarjeta button')].some(b => b.textContent === 'Siguiente' && !b.disabled), null, { timeout: 60000 });
      }
      await boton('Siguiente').click();
      await dormir(1500);
    }
  });
  await foto('guardar-y-grabar');
  const nuevos = (await suyos()).filter(id => !antes.includes(id));
  assert.equal(nuevos.length, 1, 'el sonido guardado');
  await boton('Ver todos los tutoriales').click();
  await dormir(1000);
  await pagina(() => document.querySelector('.tutorial-tarjeta__boton--salir').click());
  await pagina((id) => { const p = window._synthApp.patchBrowser; p.selectedPatchId = id; p._handleDelete(); }, nuevos[0]);
  await dormir(600);
  await pagina(() => document.querySelector('.confirm-dialog__btn--confirm').click());
  await dormir(800);
  assert.deepEqual(await suyos(), antes, 'el sonido de prueba, borrado');
  assert.ok(datos.length > 5000, `${nombre}: ${datos.length} bytes`);
  return `${nombre}, ${datos.length} bytes`;
});
await paso('la sesión se recupera al volver a abrir', async () => {
  const mando = () => pagina(() => window._synthApp._oscillatorUIs['panel3-osc-2'].knobs[2].getValue());
  await pagina(() => { window._synthApp._oscillatorUIs['panel3-osc-2'].knobs[2].setValue(0.42); document.dispatchEvent(new CustomEvent('synth:userInteraction')); });
  await dormir(500);
  await page.reload();
  await page.waitForFunction(() => window._synthApp?.largeMatrixControl?.pinesPuestos && document.getElementById('btnSala'));
  await page.locator('.confirm-dialog__btn--confirm').click({ timeout: 60000 });
  await dormir(3000);
  assert.ok(Math.abs(await mando() - 0.42) < 0.001, `quedó en ${await mando()}`);
});

await paso('el audio', async () => {
  const r = await pagina(async () => { const c = window._synthApp.engine.audioCtx; return { estado: c?.state, hz: c?.sampleRate, canales: c?.destination.maxChannelCount }; });
  return `${JSON.stringify(r)} (que suene bien solo se sabe oyéndolo)`;
});
console.log('errores de consola:', JSON.stringify([...new Set(quejas)].slice(0, 12), null, 1));
ws.close();
console.log(fallos ? `${fallos} fallos` : 'Todo bien');
process.exit(fallos ? 1 : 0);
