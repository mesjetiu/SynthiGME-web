// Un Synthi abierto en cualquiera de los tres navegadores, con dedos que da el navegador y no la página: en Chromium y
// WebKit por su protocolo, y en Firefox por WebDriver BiDi, que Playwright no sabe arrastrar el dedo allí.
// Lo usan dedo.mjs (la ventana de la sesión) y tacto.mjs (la vista, los interruptores y sus carteles).
import * as playwright from 'playwright';
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const GUARDADO = { 'synthigme-encender-al-abrir': 'true', 'synthigme-invitacion-vista': 'true', 'synthigme-telemetry-enabled': 'false', 'synthigme-language': 'es' };

async function conPlaywright(cual, ancho, alto, fallos) {
  const webkit = cual === 'webkit';
  const navegador = await playwright[cual].launch(webkit ? { executablePath: process.env.WEBKIT } : { args: ['--autoplay-policy=no-user-gesture-required'] });
  const ctx = await navegador.newContext({ viewport: { width: ancho, height: alto }, hasTouch: true, isMobile: true, serviceWorkers: 'block' });
  await ctx.addInitScript((g) => { for (const k in g) localStorage.setItem(k, g[k]); }, GUARDADO);
  // El protocolo de WebKit, al levantar un dedo, dice que no queda ninguno en `touches`: se le ponen los que quedan
  if (webkit) await ctx.addInitScript(() => {
    let hay = [];
    for (const t of ['touchstart', 'touchmove', 'touchend']) window.addEventListener(t, (e) => {
      if (t !== 'touchend') { hay = [...e.touches]; return; }
      const van = [...e.changedTouches].map(d => d.identifier);
      hay = hay.filter(d => !van.includes(d.identifier));
      Object.defineProperty(e, 'touches', { value: hay });
    }, true);
  });
  const p = await ctx.newPage();
  p.on('pageerror', e => fallos.push(`error en la página: ${e.message}`));
  await p.goto(process.env.WEB, { waitUntil: 'load' });
  // Playwright solo da el toque suelto; el protocolo de WebKit sí sabe arrastrar
  const canal = webkit ? playwright.default._connection.toImpl(p).delegate._pageProxySession : await ctx.newCDPSession(p);
  /** Los dedos que hay puestos, por su número */
  const puestos = new Map();
  return {
    js: (texto) => p.evaluate(texto),
    // El toque suelto de Playwright: en WebKit, el único que acaba en un `click`
    toque: (x, y) => p.touchscreen.tap(x, y),
    dedo: (type, x, y, id = 0) => {
      const este = type === 'touchEnd' ? puestos.get(id) : { x: Math.round(x), y: Math.round(y), id };
      if (type === 'touchEnd') puestos.delete(id); else puestos.set(id, este);
      // Al soltar, los dos quieren el dedo que se levanta: sin él, WebKit no da `pointerup` y Chromium los levanta todos
      return canal.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [este] : [...puestos.values()] });
    },
    foto: (ruta) => p.screenshot({ path: ruta }),
    cerrar: () => navegador.close()
  };
}

async function conFirefox(cual, ancho, alto) {
  const perfil = mkdtempSync(path.join(tmpdir(), 'dedo-'));
  writeFileSync(path.join(perfil, 'user.js'), ['"dom.w3c_touch_events.enabled", 1', '"ui.primaryPointerCapabilities", 1', '"ui.allPointerCapabilities", 1',
    '"media.autoplay.default", 0', '"browser.shell.checkDefaultBrowser", false', '"remote.active-protocols", 1'].map(l => `user_pref(${l});`).join('\n'));
  const proceso = spawn(playwright.firefox.executablePath(), ['--headless', '--no-remote', '--remote-debugging-port', '0', '--profile', perfil], { stdio: ['ignore', 'ignore', 'pipe'] });
  const url = await new Promise((ok, no) => {
    let todo = '';
    proceso.stderr.on('data', (d) => { todo += d; const m = todo.match(/BiDi listening on (ws:\S+)/); if (m) ok(m[1]); });
    proceso.on('exit', () => no(new Error(`Firefox no arranca: ${todo.slice(-400)}`)));
  });
  const ws = new WebSocket(`${url}/session`);
  await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = no; });
  let n = 0;
  const espera = new Map();
  ws.onmessage = ({ data }) => { const m = JSON.parse(data); const e = espera.get(m.id); if (!e) return; espera.delete(m.id); m.type === 'error' ? e.no(new Error(`${m.error}: ${m.message}`)) : e.ok(m.result); };
  const manda = (method, params) => new Promise((ok, no) => { espera.set(++n, { ok, no }); ws.send(JSON.stringify({ id: n, method, params })); });
  await manda('session.new', { capabilities: {} });
  const { contexts: [{ context }] } = await manda('browsingContext.getTree', {});
  await manda('browsingContext.setViewport', { context, viewport: { width: ancho, height: alto } });
  await manda('script.addPreloadScript', { functionDeclaration: `() => { const g = ${JSON.stringify(GUARDADO)}; try { for (const k in g) localStorage.setItem(k, g[k]); } catch {} }` });
  await manda('browsingContext.navigate', { context, url: process.env.WEB, wait: 'complete' });
  const js = async (texto) => {
    const r = await manda('script.evaluate', { expression: `Promise.resolve(${texto}).then(v => JSON.stringify(v))`, target: { context }, awaitPromise: true });
    if (r.type === 'exception') throw new Error(r.exceptionDetails.text);
    return r.result.value === undefined ? undefined : JSON.parse(r.result.value);
  };
  const gestos = { touchStart: (x, y) => [{ type: 'pointerMove', x, y }, { type: 'pointerDown', button: 0 }], touchMove: (x, y) => [{ type: 'pointerMove', x, y, duration: 0 }], touchEnd: () => [{ type: 'pointerUp', button: 0 }] };
  return {
    js,
    dedo: (type, x, y, id = 0) => manda('input.performActions', { context, actions: [{ type: 'pointer', id: `dedo${id}`, parameters: { pointerType: 'touch' }, actions: gestos[type](Math.round(x), Math.round(y)) }] }),
    foto: async (ruta) => writeFileSync(ruta, Buffer.from((await manda('browsingContext.captureScreenshot', { context })).data, 'base64')),
    cerrar: async () => { ws.close(); const fin = new Promise(r => proceso.once('exit', r)); proceso.kill(); await fin; rmSync(perfil, { recursive: true, force: true }); }
  };
}

/**
 * @returns {Promise<{js, dedo, foto, cerrar}>} js(texto); dedo('touchStart'|'touchMove'|'touchEnd', x, y, id = 0),
 *   que con otro `id` es otro dedo; foto(ruta); cerrar()
 */
export const abrirConDedo = (cual, ancho, alto, fallos) => (cual === 'firefox' ? conFirefox : conPlaywright)(cual, ancho, alto, fallos);
