// Maneja un navegador ya abierto en otra máquina (abrir.ps1), por un túnel: Edge por CDP con Playwright, y el Firefox de serie por WebDriver BiDi, que
// Playwright no habla. Los dos dan lo mismo: evaluar, clic (de verdad: cuenta como gesto), foto y errores.
import { writeFileSync } from 'node:fs';
import { chromium } from 'playwright';

const espera = (ms) => new Promise(r => setTimeout(r, ms));
const ALMACEN = { 'synthigme-telemetry-enabled': 'false', 'synthigme-encender-al-abrir': 'true', 'synthigme-invitacion-vista': 'true', 'synthigme-language': 'es' };
const PASADA = Date.now();
// Cada pasada empieza sin nada guardado: un tutorial que quedó a medias en la anterior se abre solo en vez del menú
const PREPARAR = `(a) => { try {
  if (sessionStorage.pasada !== '${PASADA}') { localStorage.clear(); sessionStorage.pasada = '${PASADA}'; }
  for (const [k, v] of Object.entries(a)) localStorage.setItem(k, v);
} catch {} }`;

/** La aplicación de escritorio, ya abierta: su ventana, tal como esté. */
async function app(puerto) {
  const n = await edge(puerto, null);
  return { ...n, ir: async () => {}, cerrar: async () => {} };
}

async function edge(puerto, almacen) {
  const nav = await chromium.connectOverCDP(`http://127.0.0.1:${puerto}`);
  const ctx = nav.contexts()[0];
  const page = almacen ? await ctx.newPage() : ctx.pages()[0];
  if (almacen) await page.setViewportSize({ width: 1440, height: 810 });
  if (almacen) await page.addInitScript(`(${PREPARAR})(${JSON.stringify(almacen)})`);
  const errores = [];
  page.on('pageerror', e => errores.push(e.message));
  page.on('console', m => m.type() === 'error' && errores.push(m.text()));
  return {
    page, errores, version: nav.version(),
    ir: (url) => page.goto(url, { timeout: 120000 }),
    evaluar: (fn, arg) => page.evaluate(fn, arg),
    punto: (x, y) => page.mouse.click(x, y),
    foto: (f) => page.screenshot({ path: f }),
    cerrar: async () => { await page.close(); await nav.close(); }
  };
}

async function firefox(puerto, almacen) {
  const ws = new WebSocket(`ws://127.0.0.1:${puerto}/session`);
  await new Promise((r, m) => { ws.onopen = r; ws.onerror = () => m(new Error('no contesta')); });
  let n = 0;
  const esperan = new Map(), errores = [];
  ws.onmessage = ({ data }) => {
    const m = JSON.parse(data);
    if (m.method === 'log.entryAdded' && m.params.level === 'error') errores.push(m.params.text);
    const e = esperan.get(m.id);
    if (!e) return;
    esperan.delete(m.id);
    if (m.type === 'error') e[1](new Error(`${m.error}: ${m.message}`)); else e[0](m.result);
  };
  const manda = (method, params, ms = 120000) => new Promise((r, m) => {
    esperan.set(++n, [r, m]);
    ws.send(JSON.stringify({ id: n, method, params }));
    setTimeout(m, ms, new Error(`${method} no contesta`)).unref();
  });
  const { capabilities } = await manda('session.new', { capabilities: {} });
  // Solo admite una sesión: si el guion revienta sin cerrarla, ya no se puede volver a entrar
  process.on('uncaughtException', async (e) => { console.error(e.message); await manda('session.end', {}, 3000).catch(() => {}); process.exit(1); });
  await manda('session.subscribe', { events: ['log.entryAdded'] });
  const { contexts: [{ context }] } = await manda('browsingContext.getTree', {});   // la pestaña con que se abrió
  await manda('browsingContext.setViewport', { context, viewport: { width: 1440, height: 810 } }, 5000).catch(e => console.log(' ', e.message));
  await manda('script.addPreloadScript', { functionDeclaration: `() => (${PREPARAR})(${JSON.stringify(almacen)})` });
  return {
    errores, version: `${capabilities.browserName} ${capabilities.browserVersion}`,
    ir: (url) => manda('browsingContext.navigate', { context, url, wait: 'none' }),
    async evaluar(fn, arg) {
      const r = await manda('script.callFunction', {
        functionDeclaration: `async () => JSON.stringify(await (${fn})(${JSON.stringify(arg)}) ?? null)`, target: { context }, awaitPromise: true
      });
      if (r.type === 'exception') throw new Error(r.exceptionDetails.text);
      return JSON.parse(r.result.value);
    },
    punto: (x, y) => manda('input.performActions', { context, actions: [{ type: 'pointer', id: 'raton', parameters: { pointerType: 'mouse' },
      actions: [{ type: 'pointerMove', x: Math.round(x), y: Math.round(y) }, { type: 'pointerDown', button: 0 }, { type: 'pause', duration: 40 }, { type: 'pointerUp', button: 0 }] }] }),
    foto: async (f) => writeFileSync(f, Buffer.from((await manda('browsingContext.captureScreenshot', { context })).data, 'base64')),
    cerrar: async () => { await manda('session.end', {}).catch(() => {}); ws.close(); }
  };
}

/** @param {'edge'|'firefox'|'app'} cual */
export async function manejar(cual, puerto, almacen = {}) {
  const n = await ({ edge, firefox, app })[cual](puerto, { ...ALMACEN, ...almacen });
  const hasta = async (fn, arg, ms = 60000) => {
    for (const t = Date.now(); Date.now() - t < ms; await espera(150)) { const v = await n.evaluar(fn, arg).catch(() => null); if (v) return v; }
    throw new Error(`no llega: ${String(fn).slice(0, 120)}`);
  };
  /** Pulsa el primer elemento visible que cumpla el selector y, si se da, tenga justo ese texto. */
  const clic = async (selector, texto = null, ms = 20000) => {
    const [x, y] = await hasta(([s, t]) => {
      const e = [...document.querySelectorAll(s)].find(b => !b.disabled && b.getClientRects().length && (t === null || b.textContent.trim() === t));
      if (!e) return null;
      e.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      const r = e.getBoundingClientRect(), p = [r.x + r.width / 2, r.y + r.height / 2], arriba = document.elementFromPoint(...p);
      // Quieto desde la última vez que se miró: la tarjeta de los tutoriales crece, y el clic caería al lado
      const quieto = String(p) === window.__iba;
      window.__iba = String(p);
      return quieto && arriba && (e === arriba || e.contains(arriba)) ? p : null;
    }, [selector, texto], ms).catch(() => { throw new Error(`no se puede pulsar ${selector} «${texto ?? ''}»`); });
    await n.punto(x, y);
  };
  return { ...n, hasta, clic, espera };
}
