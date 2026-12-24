// Red mala, sin red y cambio de versión, con el service worker de verdad (Chromium y, con WEBKIT, WebKit).
//   node design/primera-visita/red.mjs <carpeta> [prueba…]
import { createRequire } from 'node:module';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { servir } from './servidor.mjs';
const { chromium } = createRequire(import.meta.url)(process.env.PW || 'playwright');
const carpeta = process.argv[2] || 'docs'; const pedidas = process.argv.slice(3);
const toca = n => !pedidas.length || pedidas.includes(n);
const ver = p => p.evaluate(() => ({ t: Math.round(performance.now()), splash: !!document.getElementById('splash'), app: !!window._synthApp, worklets: window._synthApp?.engine?.workletReady,
  version: window.__synthBuildVersion, arranque: document.getElementById('avisoArranque')?.textContent || undefined, aviso: [...document.querySelectorAll('.toast, [class*=toast]')].map(e => e.textContent.trim()).filter(Boolean)[0] || null,
  dialogo: document.querySelector('.confirm-dialog-overlay--visible h2')?.textContent || null, controla: !!navigator.serviceWorker?.controller })).catch(e => 'no responde: ' + String(e).slice(0, 120));
const nueva = async (op = {}) => { const nav = await chromium.launch(); const ctx = await nav.newContext({ locale: 'es-ES', viewport: { width: 1366, height: 768 }, ...op }); return { nav, ctx, p: await ctx.newPage() }; };
const cargas = p => { const c = { n: 0 }; p.on('load', () => c.n++); return c; };

if (toca('lenta')) for (const [n, kbps, lat] of [['3G rápido (1,6 Mb/s)', 1600, 150], ['3G lento (400 kb/s)', 400, 400]]) {
  const s = await servir(carpeta); const { nav, ctx, p } = await nueva(); const c = cargas(p); const t0 = Date.now();
  const cdp = await ctx.newCDPSession(p); await cdp.send('Network.enable');
  await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: lat, downloadThroughput: kbps * 125, uploadThroughput: kbps * 125 });
  await p.goto(s.url, { waitUntil: 'commit', timeout: 60000 }); await p.waitForSelector('.splash__title', { timeout: 60000 }); const pinta = Date.now() - t0;
  await p.waitForFunction(() => window._synthApp, null, { timeout: 90000 }).catch(() => {}); const app = Date.now() - t0;
  await p.waitForFunction(() => window._synthApp?.engine?.workletReady, null, { timeout: 90000 }).catch(() => {}); 
  console.log(n, JSON.stringify({ pinta, app, sonido: Date.now() - t0, cargas: c.n, peticiones: s.peticiones.length })); await nav.close(); await s.cerrar();
}
if (toca('sinred')) {
  const s = await servir(carpeta); const { nav, p } = await nueva(); await p.goto(s.url); await p.waitForTimeout(12000);
  console.log('guardado en la caché:', await p.evaluate(async () => { const r = []; for (const k of await caches.keys()) r.push(k + ' ' + (await (await caches.open(k)).keys()).length); return r; }));
  const antes = s.peticiones.length; s.cortada = true; const fallos = new Set(); p.on('requestfailed', q => fallos.add(new URL(q.url()).pathname));
  await p.reload(); await p.waitForTimeout(6000); console.log('sin red tras UNA visita', JSON.stringify(await ver(p)), 'pedidas sin estar guardadas:', [...new Set(s.peticiones.slice(antes))].length, [...new Set(s.peticiones.slice(antes))].slice(0, 12));
  await nav.close(); await s.cerrar();
}
if (toca('cortes')) for (const [n, re] of [['app.js no llega', /app\.js$/], ['main.css no llega', /main\.css$/], ['un worklet no llega', /outputChannel/]]) for (const modo of ['falla', 'colgada']) {
  const s = await servir(carpeta); s[modo] = re; const { nav, p } = await nueva(); await p.goto(s.url, { waitUntil: 'commit' }); await p.waitForTimeout(9000);
  console.log(n, modo, JSON.stringify(await ver(p))); await nav.close(); await s.cerrar();
}
if (toca('version')) for (const mala of [false, true]) {
  const dos = await fs.mkdtemp(path.join(os.tmpdir(), 'v2-')); await fs.cp(carpeta, dos, { recursive: true });
  for (const f of ['sw.js', 'assets/js/app.js']) { const r = path.join(dos, f); await fs.writeFile(r, (await fs.readFile(r, 'utf8')).replace(/0\.9\.0-\d+\.\d+/g, '0.9.1-prueba')); }
  const s = await servir(carpeta); const { nav, ctx, p } = await nueva(); await p.goto(s.url); await p.waitForTimeout(6500); if ((await ver(p)).dialogo) await p.click('.confirm-dialog__btn--cancel');
  const otra = await ctx.newPage(); await otra.goto(s.url); await otra.waitForTimeout(4000);
  s.carpeta = dos; if (mala) s.falla = /app\.js$/; const c = cargas(otra); await p.reload(); await p.waitForTimeout(6000); console.log(mala ? 'VERSIÓN NUEVA CON app.js QUE FALLA' : 'VERSIÓN NUEVA', JSON.stringify(await ver(p)));
  if ((await ver(p)).dialogo) { await p.click('.confirm-dialog__btn--confirm'); s.falla && setTimeout(() => { s.cortada = true; }, 1500); await p.waitForTimeout(6000); console.log('  tras instalar', JSON.stringify(await ver(p))); }
  console.log('  la otra pestaña se recargó sola', c.n, 'veces', JSON.stringify(await ver(otra)));
  await nav.close(); await s.cerrar(); await fs.rm(dos, { recursive: true });
}
