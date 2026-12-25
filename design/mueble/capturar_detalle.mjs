// Recorte del pupitre a alta densidad (para ver el lienzo a su resolución completa).
// Uso: node design/mueble/capturar_detalle.mjs salida.png [dpr] [chromium|firefox]
//   CLIP=x,y,ancho,alto para otro recorte (px css de una ventana de 1600×1000)
import { chromium, firefox } from 'playwright';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
const WEB = path.resolve(process.env.WEB === 'docs' ? 'docs' : 'src');
const MIME = { '.html':'text/html','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp','.json':'application/json','.woff2':'font/woff2','.ttf':'font/ttf','.otf':'font/otf','.webmanifest':'application/manifest+json'};
const srv = createServer(async (q, r) => { const u = decodeURIComponent(new URL(q.url,'http://x').pathname); const f = path.join(WEB, u==='/'?'index.html':u); try { const b = await readFile(f); r.writeHead(200,{'Content-Type':MIME[path.extname(f)]||'application/octet-stream'}); r.end(b);} catch { r.writeHead(404).end(); } });
await new Promise(r => srv.listen(0,'127.0.0.1',r));
const [salida, dpr = '2.5', nav = 'chromium'] = process.argv.slice(2);
const b = await (nav === 'firefox' ? firefox.launch() : chromium.launch({ executablePath: '/usr/bin/chromium' }));
const ctx = await b.newContext({ viewport: { width: 1600, height: 1000 }, deviceScaleFactor: Number(dpr) });
await ctx.addInitScript(() => { try { localStorage.clear(); localStorage.setItem('synthigme-telemetry-enabled', 'false'); localStorage.setItem('synthigme-encender-al-abrir', 'true'); localStorage.setItem('synthigme-invitacion-vista', 'true'); } catch {} });
const p = await ctx.newPage();
await p.goto(`http://127.0.0.1:${srv.address().port}/`);
await p.waitForFunction(() => document.querySelectorAll('.panel').length >= 7, null, { timeout: 30000 });
await p.waitForTimeout(5000);
await p.evaluate(() => document.querySelectorAll('.toast, .orientation-hint, .splash, #splash').forEach(e => e.remove()));
await p.screenshot({ path: salida, clip: (([x, y, width, height]) => ({ x, y, width, height }))((process.env.CLIP || '60,550,420,160').split(',').map(Number)) });
console.log(await p.evaluate(() => { const c = document.querySelector('canvas.mueble-pupitre'); return `lienzo ${c.width}x${c.height}, en pantalla ${Math.round(c.getBoundingClientRect().width)} px css`; }));
await b.close(); srv.close();
