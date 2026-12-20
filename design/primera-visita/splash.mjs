// Qué hay pintado detrás cuando se quita el splash, y cuándo deja de cambiar la pantalla.
// Foto cada 250 ms; «quieta» = ya no difiere de la última. node design/primera-visita/splash.mjs <carpeta> [salida]
import { createRequire } from 'node:module';
import fs from 'node:fs/promises';
import { servir } from './servidor.mjs';
const { chromium, devices } = createRequire(import.meta.url)(process.env.PW || 'playwright');
const s = await servir(process.argv[2] || 'docs'); const salida = process.argv[3];
if (salida) await fs.mkdir(salida, { recursive: true });
for (const [n, freno, op] of [['pc', 1, { viewport: { width: 1366, height: 768 } }], ['pc lento', 4, { viewport: { width: 1366, height: 768 } }], ['móvil lento', 6, { ...devices['Pixel 7 landscape'] }]]) {
  const nav = await chromium.launch(); const ctx = await nav.newContext({ ...op, locale: 'es-ES' }); const p = await ctx.newPage();
  await p.addInitScript(() => { window.__h = {}; const a = (k) => { window.__h[k] ??= Math.round(performance.now()); };
    setInterval(() => { const x = document.getElementById('splash'); if (window._synthApp) a('app'); if (window._synthApp?.engine?.workletReady) a('worklets'); if (x?.classList.contains('splash--hidden')) a('empieza a irse'); if (window._synthApp && !x) a('splash fuera'); const c = window.__synthVistaHibrida?.carga?.(); if (c) { a('cargado ' + c.hechas + '/' + c.total); if (c.entera) a('entera'); } if (window.synthEscenaLista) a('señal: ' + window.synthEscenaLista); }, 20); });
  const cdp = await ctx.newCDPSession(p); await cdp.send('Emulation.setCPUThrottlingRate', { rate: freno });
  const tiras = []; cdp.on('Page.screencastFrame', f => { tiras.push([f.metadata.timestamp * 1000, f.data]); cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId }).catch(() => {}); });
  await p.goto(s.url, { waitUntil: 'commit' }); const origen = await p.evaluate(() => performance.timeOrigin);
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 60, maxWidth: 683 }); await p.waitForFunction(() => window.synthEscenaLista || !document.querySelector('.splash__barra'), null, { timeout: 90000, polling: 200 }); await p.waitForTimeout(freno > 1 ? 15000 : 7000); await cdp.send('Page.stopScreencast');
  const h = await p.evaluate(() => window.__h); const t = tiras.map(([a, d]) => [Math.round(a - origen), d]);
  const dif = await p.evaluate(async ims => { const px = async d => { const b = await createImageBitmap(await (await fetch('data:image/jpeg;base64,' + d)).blob()); const c = new OffscreenCanvas(171, 96).getContext('2d'); c.drawImage(b, 0, 0, 171, 96); return c.getImageData(0, 0, 171, 96).data; }; const fin = await px(ims.at(-1)); const r = []; for (const i of ims) { const a = await px(i); let k = 0; for (let j = 0; j < a.length; j += 4) if (Math.abs(a[j] - fin[j]) + Math.abs(a[j + 1] - fin[j + 1]) + Math.abs(a[j + 2] - fin[j + 2]) > 36) k++; r.push(+(400 * k / a.length).toFixed(1)); } return r; }, t.map(x => x[1]));
  const ult = dif.reduce((u, d, i) => d > 0.5 ? i : u, -1);
  console.log(n, JSON.stringify(h), 'quieta a los', t[Math.min(ult + 1, t.length - 1)]?.[0], '| % distinto del final:', t.map((x, i) => [x[0], dif[i]]).filter((x, i, a) => x[0] >= (h['empieza a irse'] ?? 0) && (i === 0 || a[i - 1][1] !== x[1])).slice(0, 24).map(x => x.join(':')).join(' '));
  if (salida) for (const [i, x] of t.entries()) if (x[0] >= (h['empieza a irse'] ?? 0) + 300 && (i === 0 || dif[i - 1] !== dif[i])) await fs.writeFile(`${salida}/${n.replace(' ', '-')}-${String(x[0]).padStart(6, '0')}.jpg`, Buffer.from(x[1], 'base64'));
  await nav.close();
}
await s.cerrar();
