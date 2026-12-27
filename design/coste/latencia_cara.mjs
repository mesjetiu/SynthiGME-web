#!/usr/bin/env node
// La prueba de la latencia, vista desde Ajustes → Audio: lanzarla, seguirla, cancelarla, aceptar lo que propone y volver a abrir.
//   node design/coste/latencia_cara.mjs <dirección> <carpeta de capturas> [pc|movil|pie …]
//   NAVEGADOR=chromium|firefox|webkit · CHROMIUM|WEBKIT=<ejecutable> · DE_VERDAD=1 (además, la prueba entera, sin motor de mentira) · ESCRITORIO=<perfil vacío> (Electron sin empaquetar, con `dist-app/` compilado; la dirección no se usa)
import { _electron, chromium, firefox, webkit } from 'playwright';
const [web, carpeta, ...cuales] = process.argv.slice(2);
const { NAVEGADOR = 'chromium', ESCRITORIO, DE_VERDAD } = process.env;
const TAMANOS = { pc: { width: 1280, height: 800 }, movil: { width: 764, height: 324 }, pie: { width: 390, height: 780 } };
let mal = 0;
const mira = (que, si, detalle = '') => { if (!si) mal++; console.log(`${si ? 'bien' : 'MAL '}  ${que}${detalle !== '' ? ` · ${detalle}` : ''}`); };

async function recorrer(page, nombre, abrirDesdeElMenu) {
  page.setDefaultTimeout(60000);
  const espera = (ms) => page.waitForTimeout(ms);
  const listo = () => page.waitForFunction(() => window._synthApp?.settingsModal && window._synthApp.audioSettingsModal?._contexto(), null, { timeout: 120000 });
  const abrir = async () => { await (abrirDesdeElMenu?.() ?? page.evaluate(() => document.dispatchEvent(new CustomEvent('synth:toggleSettings', { detail: { tabId: 'audio', control: 'latencyTestButton' } })))); await espera(700); };
  const foto = (que) => page.screenshot({ path: `${carpeta}/${NAVEGADOR}-${nombre}-${que}.png` });
  const dice = () => page.locator('.settings-row--result [role=status]').textContent();
  const boton = page.locator('#latencyTestButton'), usar = page.locator('#latencyTestUse');
  await listo(); await espera(2500); await abrir();
  // En WebKit el telón de la entrada tarda en irse
  const aLaVista = () => boton.evaluate(b => { const r = b.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight && document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2) === b; });
  for (let i = 0; i < 90 && !await aLaVista(); i++) await espera(1000);
  mira('el botón queda a la vista', await aLaVista());
  await foto('antes');
  if (DE_VERDAD) {
    const t = Date.now(), huecos = () => page.evaluate(() => window._synthApp.engine.audioCtx?.playbackStats?.underrunEvents ?? null), antes = await huecos();
    await boton.click(); await espera(3000); console.log('      ', await dice());
    await page.waitForFunction(() => !window._synthApp.audioSettingsModal._prueba, null, { timeout: 900000 });
    mira('la prueba de verdad acaba y dice algo', !!await dice(), `${((Date.now() - t) / 1000).toFixed(0)} s · ${await dice()} · huecos del Synthi: ${antes} → ${await huecos()}`);
    await foto('de-verdad');
  }
  await page.evaluate(() => { window._synthApp.audioSettingsModal._buscarLatencia = (o) => new Promise(listo => { window.P = { o, listo }; o.señal.addEventListener('abort', () => listo({ estado: 'cancelada' })); }); });
  await boton.click();
  await page.evaluate(() => window.P.o.alAvanzar({ valor: '0.03', ms: 32, hecho: 0.6, vuelta: 2 }));
  mira('mientras mide, lo cuenta', await page.locator('.settings-progress').isVisible() && /32/.test(await dice()), await dice());
  await foto('midiendo');
  await boton.click();
  mira('se cancela con el botón', !await page.locator('.settings-progress').isVisible(), await dice());
  await boton.click();
  await page.evaluate(() => window._synthApp.settingsModal.close());
  mira('y al cerrar Ajustes', await page.evaluate(() => window.P.o.señal.aborted));
  await abrir(); await boton.click();
  await page.evaluate(() => window.P.listo({ estado: 'ninguno' })); await espera(100);
  await foto('ninguno');
  await boton.click();
  await page.evaluate(() => window.P.listo({ estado: 'bien', valor: '0.04', ms: 43 })); await espera(100);
  mira('propone, sin cambiar nada', await usar.isVisible() && await page.evaluate(() => localStorage.getItem('synthigme-latency-mode')) === null, await dice());
  await foto('propone');
  await usar.click(); await espera(200);
  mira('aceptada, guardada', await page.evaluate(() => localStorage.getItem('synthigme-latency-mode')) === '0.04');
  await foto('aceptada');
  mira('nada se sale por los lados', await page.evaluate(() => [...document.querySelectorAll('.audio-settings-content .settings-row')].filter(f => f.offsetParent).every(f => f.scrollWidth <= f.clientWidth + 1)));
  await page.reload(); await listo(); await espera(3000);
  const c = await page.evaluate(() => { const c = window._synthApp.engine.audioCtx; return c && { base: Math.round(1000 * c.baseLatency), sale: Math.round(1000 * (c.outputLatency || 0)), sinkId: c.sinkId }; });
  mira('al volver a abrir, el contexto nace con lo aceptado', NAVEGADOR === 'chromium' ? c?.base >= 35 && c.base <= 60 : !!c, JSON.stringify(c));
  await abrir();
  mira('y el desplegable lo enseña', await page.locator('#webAudioLatencySelect').inputValue() === '0.04');
  await foto('despues');
}

const GUARDADO = { 'telemetry-enabled': 'false', 'encender-al-abrir': 'true', 'invitacion-vista': 'true', 'restore-on-start': 'false', language: 'es' };
const guardar = (g) => { for (const [k, v] of Object.entries(g)) localStorage.setItem(`synthigme-${k}`, v); };

if (ESCRITORIO) {
  const app = await _electron.launch({ args: ['.', '--no-sandbox', `--user-data-dir=${ESCRITORIO}`, '--enable-unsafe-swiftshader'] });
  await app.evaluate(({ dialog }) => { dialog.showMessageBox = async () => ({ response: 0 }); });
  const page = await app.firstWindow();
  await page.waitForFunction(() => window._synthApp?.settingsModal, null, { timeout: 120000 });
  await page.evaluate(guardar, GUARDADO);
  await page.reload();
  const delMenu = (que) => app.evaluate(({ Menu }, id) => { const m = Menu.getApplicationMenu().getMenuItemById(id); return m && { texto: m.label, puesto: m.checked }; }, que);
  mira('la entrada está en el menú', !!await delMenu('latenciaProbar'), (await delMenu('latenciaProbar'))?.texto);
  mira('un texto con los segundos no lo admite el contexto; el número, sí', await page.evaluate(async () => {
    let falla = false;
    try { await new AudioContext({ latencyHint: '0.1' }).close(); } catch { falla = true; }
    await new AudioContext({ latencyHint: 0.1 }).close();
    return falla;
  }));
  await recorrer(page, 'escritorio', () => app.evaluate(({ Menu }) => { Menu.getApplicationMenu().getMenuItemById('latenciaProbar').click(); })).catch(e => mira('el recorrido llega al final', false, e.message.split('\n')[0]));
  const suya = await delMenu('webAudioLatencySelect:0.04');
  mira('el menú enseña la aceptada, y marcada', suya?.puesto === true, suya?.texto);
  await Promise.race([app.close(), new Promise(r => setTimeout(r, 8000))]);
} else {
  const args = NAVEGADOR === 'chromium' ? ['--headless=new', '--autoplay-policy=no-user-gesture-required'] : [];
  const b = await { chromium, firefox, webkit }[NAVEGADOR].launch({ executablePath: process.env[NAVEGADOR.toUpperCase()], args,
    ...(NAVEGADOR === 'firefox' ? { firefoxUserPrefs: { 'media.autoplay.default': 0, 'media.autoplay.blocking_policy': 0 } } : {}) });
  for (const nombre of cuales.length ? cuales : Object.keys(TAMANOS)) {
    console.log(`— ${NAVEGADOR}, ${nombre}`);
    const ctx = await b.newContext({ viewport: TAMANOS[nombre], hasTouch: nombre !== 'pc', locale: 'es-ES' });
    await ctx.addInitScript(guardar, GUARDADO);
    const page = await ctx.newPage();
    page.on('pageerror', e => mira('sin errores', false, e.message));
    await page.goto(web);
    await recorrer(page, nombre).catch(e => mira('el recorrido llega al final', false, e.message.split('\n')[0]));
    await ctx.close();
  }
  await b.close();
}
console.log(mal ? `${mal} MAL` : 'todo bien');
process.exit(mal ? 1 : 0);
