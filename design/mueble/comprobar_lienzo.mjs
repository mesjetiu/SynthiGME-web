// Comprueba que el pupitre se pinta desde el lienzo: paneles con `en-lienzo`,
// errores de consola, y que al abrir y cerrar un panel vuelve al lienzo.
// Uso: node design/mueble/comprobar_lienzo.mjs [chromium|firefox]
import { chromium, firefox } from 'playwright';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
const WEB = path.resolve(process.env.WEB === 'docs' ? 'docs' : 'src');
const MIME = { '.html':'text/html','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp','.json':'application/json','.woff2':'font/woff2','.ttf':'font/ttf','.otf':'font/otf','.webmanifest':'application/manifest+json'};
const srv = createServer(async (q, r) => { const u = decodeURIComponent(new URL(q.url,'http://x').pathname); const f = path.join(WEB, u==='/'?'index.html':u); try { const b = await readFile(f); r.writeHead(200,{'Content-Type':MIME[path.extname(f)]||'application/octet-stream'}); r.end(b);} catch { r.writeHead(404).end(); } });
await new Promise(r => srv.listen(0,'127.0.0.1',r));
const nav = process.argv[2] || 'chromium';
const b = await (nav === 'firefox' ? firefox.launch() : chromium.launch({ executablePath: '/usr/bin/chromium' }));
const ctx = await b.newContext({ viewport: { width: 1600, height: 1000 } });
await ctx.addInitScript(() => { try { localStorage.clear(); localStorage.setItem('synthigme-telemetry-enabled', 'false'); localStorage.setItem('synthigme-encender-al-abrir', 'true'); localStorage.setItem('synthigme-invitacion-vista', 'true'); localStorage.setItem('synthigme-language', 'es'); } catch {} });
const p = await ctx.newPage();
const errores = [];
p.on('console', m => { if (m.type() === 'error') errores.push(m.text()); });
p.on('pageerror', e => errores.push(String(e)));
p.on('requestfailed', r => errores.push('FALLO ' + r.url() + ' ' + r.failure()?.errorText));
await p.goto(`http://127.0.0.1:${srv.address().port}/`);
await p.waitForFunction(() => document.querySelectorAll('.panel').length >= 7, null, { timeout: 30000 });
await p.waitForTimeout(4000);
await p.evaluate(() => document.querySelectorAll('.toast, .orientation-hint, .splash, #splash').forEach(e => e.remove()));
const estado = () => p.evaluate(() => ['panel-5', 'panel-6', 'panel-output'].map(id => `${id}:${document.getElementById(id).classList.contains('en-lienzo') ? 'lienzo' : 'vivo'}`).join(' '));
console.log(nav, 'al cargar:', await estado());
// Abrir y cerrar el panel 5 tocándolo
const caja = await p.evaluate(() => { const r = document.getElementById('panel-5').getBoundingClientRect(); return { x: r.left, y: r.top, width: r.width, height: r.height }; });
await p.mouse.click(caja.x + caja.width / 2, caja.y + caja.height / 4);
await p.waitForTimeout(1500);
console.log(nav, 'panel 5 fuera:', await estado());
await p.waitForTimeout(500);
await p.mouse.click(caja.x + caja.width / 2, caja.y + caja.height * 0.9);
await p.waitForTimeout(400);
console.log(nav, 'recién guardado:', await estado());
await p.waitForTimeout(1500);
console.log(nav, 'guardado:', await estado());
console.log(nav, 'errores:', errores.length ? errores : 'ninguno');
await b.close(); srv.close();
