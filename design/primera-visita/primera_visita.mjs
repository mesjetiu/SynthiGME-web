// Abre la aplicación como quien llega por primera vez y cuenta lo que pasa: consola, red, permisos,
// tiempos, diálogos, textos, y capturas. Emula aparatos; NO es Safari ni un móvil de verdad.
//   node design/primera-visita/primera_visita.mjs <url|carpeta> <salida> [caso…]
import { createRequire } from 'node:module';
import fs from 'node:fs/promises';
import path from 'node:path';
import { servir } from './servidor.mjs';

// PW=<otro playwright>, WEBKIT=<…/pw_run.sh>: si el del repo no tiene bajado su WebKit
const { chromium, firefox, webkit, devices } = createRequire(import.meta.url)(process.env.PW || 'playwright');
const [origen = 'docs', salida = 'test-results/primera-visita', ...pedidos] = process.argv.slice(2);
await fs.mkdir(salida, { recursive: true });
const servidor = /^https?:/.test(origen) ? null : await servir(origen);
const URL_ = servidor?.url ?? origen;
const escritorio = { viewport: { width: 1366, height: 768 } };
const CASOS = {
  'chrome-es': [chromium, { ...escritorio, locale: 'es-ES' }],
  'chrome-en': [chromium, { ...escritorio, locale: 'en-US' }],
  'chrome-ja': [chromium, { ...escritorio, locale: 'ja-JP' }],
  'chrome-cs-fhd': [chromium, { viewport: { width: 1920, height: 1080 }, locale: 'cs-CZ' }],
  'firefox-en': [firefox, { ...escritorio, locale: 'en-US' }],
  'webkit-en': [webkit, { ...escritorio, locale: 'en-US' }],
  'iphone-v': [webkit, { ...devices['iPhone 13'], locale: 'es-ES' }],
  'iphone-h': [webkit, { ...devices['iPhone 13 landscape'], locale: 'es-ES' }],
  'iphone-se-h': [webkit, { ...devices['iPhone SE landscape'], locale: 'en-US' }],
  'ipad-v': [webkit, { ...devices['iPad (gen 7)'], locale: 'en-US' }],
  'ipad-h': [webkit, { ...devices['iPad (gen 7) landscape'], locale: 'en-US' }],
  'android-v': [chromium, { ...devices['Pixel 7'], locale: 'es-ES' }],
  'android-h': [chromium, { ...devices['Pixel 7 landscape'], locale: 'en-US' }],
};
const espia = () => {
  window.__pide = [];
  const t0 = performance.now();
  const envolver = (obj, n, et) => {
    const f = obj?.[n]; if (typeof f !== 'function') return;
    obj[n] = function (...a) { window.__pide.push([et, Math.round(performance.now() - t0)]); return f.apply(this, a); };
  };
  envolver(navigator.mediaDevices, 'getUserMedia', 'micrófono');
  envolver(navigator, 'requestMIDIAccess', 'midi');
  envolver(window.Notification, 'requestPermission', 'notificaciones');
  envolver(navigator.storage, 'persist', 'almacenamiento');
  envolver(navigator.wakeLock, 'request', 'pantalla encendida');
  new MutationObserver(() => {
    const s = document.getElementById('splash');
    if (window.__splashVisto && !s && !window.__sinSplash) window.__sinSplash = Math.round(performance.now());
    if (s) window.__splashVisto = true;
  }).observe(document, { childList: true, subtree: true });
};
for (const nombre of pedidos.length ? pedidos : Object.keys(CASOS)) {
  const [motor, opciones] = CASOS[nombre];
  const navegador = await motor.launch(motor === webkit && process.env.WEBKIT ? { executablePath: process.env.WEBKIT } : {});
  try {
    const ctx = await navegador.newContext(opciones);
    await ctx.addInitScript(espia);
    const pag = await ctx.newPage();
    const r = { caso: nombre, consola: [], fallos: [], peticiones: 0 };
    pag.on('console', m => ['error', 'warning'].includes(m.type()) && r.consola.push(`${m.type()}: ${m.text().slice(0, 250)}`));
    pag.on('pageerror', e => r.consola.push('EXCEPCIÓN: ' + String(e).slice(0, 300)));
    pag.on('requestfailed', q => r.fallos.push(q.url() + ' ' + q.failure()?.errorText));
    pag.on('response', s => { r.peticiones++; if (s.status() >= 400) r.fallos.push(s.status() + ' ' + s.url()); });
    const foto = n => pag.screenshot({ path: path.join(salida, `${nombre}-${n}.png`) });
    await pag.goto(URL_, { waitUntil: 'commit' });
    await pag.waitForTimeout(900); await foto('1-splash');
    await pag.waitForFunction(() => window.__sinSplash, null, { timeout: 60000 }).catch(() => r.consola.push('SPLASH COLGADO'));
    await pag.waitForTimeout(700); await foto('2-sin-splash');
    await pag.waitForTimeout(3500); await foto('3-asentada');
    Object.assign(r, await pag.evaluate(() => ({
      titulo: document.title, idioma: document.documentElement.lang, splashFuera: window.__sinSplash, pide: window.__pide,
      audio: window._synthApp?.engine?.audioCtx?.state,
      dialogo: [...document.querySelectorAll('[role=dialog],[role=alertdialog],.confirm-dialog')].filter(e => e.offsetParent || getComputedStyle(e).position === 'fixed')
        .filter(e => getComputedStyle(e).visibility !== 'hidden' && getComputedStyle(e).opacity !== '0' && e.getBoundingClientRect().width).map(e => e.innerText.slice(0, 400)),
      kB: Math.round(performance.getEntriesByType('resource').reduce((s, e) => s + (e.transferSize || 0), 0) / 1024),
      pcp: Math.round(performance.getEntriesByName('first-contentful-paint')[0]?.startTime || 0)
    })));
    console.log(JSON.stringify(r, null, 1));
  } catch (e) { console.log(nombre, 'ERROR', String(e).slice(0, 400)); }
  await navegador.close();
}
await servidor?.cerrar();
