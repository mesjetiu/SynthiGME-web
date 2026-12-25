#!/usr/bin/env node
// Lo que cuesta el aplanado del mueble en el modo zoom, frente a ampliar ya plano.
// Chromium como una tablet (1280×800, dpr 2) con la CPU frenada (×4 por defecto):
// se amplía con Ctrl+rueda desde el encaje hasta ×3 y se vuelve a alejar, y se
// apunta cada fotograma con el aplanado del momento. Separa los fotogramas en
// perspectiva, los del aplanado (a medias o en transición) y los ya planos.
// No es un test; sirve src/.
// Uso:  node design/zoom-general/medir_aplanado.mjs [frenado=4]
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const WEB = path.join(RAIZ, 'src');
const FRENO = Number(process.argv[2] || 4);
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.json': 'application/json', '.woff2': 'font/woff2',
  '.ttf': 'font/ttf', '.otf': 'font/otf', '.webmanifest': 'application/manifest+json' };
const srv = createServer(async (req, res) => {
  const url = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  const fich = path.join(WEB, url === '/' ? 'index.html' : url);
  let cuerpo;
  try { cuerpo = await readFile(fich); } catch { res.writeHead(404).end(); return; }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(fich)] || 'application/octet-stream' });
  res.end(cuerpo);
});
await new Promise(r => srv.listen(0, '127.0.0.1', r));
const navegador = await chromium.launch();
const ctx = await navegador.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2, serviceWorkers: 'block' });
await ctx.addInitScript(() => {
  localStorage.clear();
  localStorage.setItem('synthigme-telemetry-enabled', 'false'); localStorage.setItem('synthigme-encender-al-abrir', 'true'); localStorage.setItem('synthigme-invitacion-vista', 'true');
  localStorage.setItem('synthigme-language', 'es');
  localStorage.setItem('synthigme-modo-trabajo', 'zoom');
});
const page = await ctx.newPage();
const errores = [];
page.on('pageerror', e => errores.push(e.message));
await page.goto(`http://127.0.0.1:${srv.address().port}/index.html`);
await page.waitForFunction(() => document.querySelectorAll('.panel').length >= 7, null, { timeout: 30000 });
await page.waitForTimeout(4000);
await page.evaluate(() => document.querySelectorAll('.toast, .orientation-hint, .splash, #splash').forEach(e => e.remove()));
const cdp = await ctx.newCDPSession(page);
await cdp.send('Emulation.setCPUThrottlingRate', { rate: FRENO });

// Cada fotograma: su duración y el aplanado (y si hay transición, si el estado lo dice)
await page.evaluate(async () => {
  const est = await import('/assets/js/utils/muebleState.js');
  const f = window.__fotogramas = [];
  let antes = performance.now();
  const paso = (ahora) => {
    const a = est.getAplanado();
    const enTransicion = typeof est.isAplanadoEnTransicion === 'function' && est.isAplanadoEnTransicion();
    f.push({ dt: ahora - antes, a, enTransicion });
    antes = ahora;
    if (!window.__pararFotogramas) requestAnimationFrame(paso);
  };
  requestAnimationFrame(paso);
});

const centro = { x: 640, y: 560 }; // sobre el pupitre
await page.mouse.move(centro.x, centro.y);
const escala = () => page.evaluate(() => window.__synthNavState.scale / window.__synthNavState.escalaDeAjuste());
await page.keyboard.down('Control');
for (let i = 0; i < 60 && await escala() < 3; i++) { await page.mouse.wheel(0, -25); await page.waitForTimeout(30); }
await page.waitForTimeout(600);
for (let i = 0; i < 80 && await escala() > 1.01; i++) { await page.mouse.wheel(0, 25); await page.waitForTimeout(30); }
await page.keyboard.up('Control');
await page.waitForTimeout(800);
const fotogramas = await page.evaluate(() => { window.__pararFotogramas = true; return window.__fotogramas; });
await navegador.close();
srv.close();

// Cada fotograma, a su grupo: en perspectiva (quieto a 0), aplanándose (a medias o en
// transición) o plano (quieto a 1)
const grupos = { perspectiva: [], aplanado: [], plano: [] };
for (let i = 1; i < fotogramas.length; i++) {
  const p = fotogramas[i - 1];
  const f = fotogramas[i];
  const medio = (x) => x.a > 0 && x.a < 1;
  const g = medio(p) || medio(f) || p.a !== f.a || f.enTransicion || p.enTransicion ? 'aplanado' : (f.a >= 1 ? 'plano' : 'perspectiva');
  grupos[g].push(f.dt);
}
const resumen = (xs) => {
  if (!xs.length) return 'sin fotogramas';
  const o = [...xs].sort((a, b) => a - b);
  const media = xs.reduce((s, x) => s + x, 0) / xs.length;
  const p95 = o[Math.min(o.length - 1, Math.floor(o.length * 0.95))];
  return `${String(xs.length).padStart(4)} fotogramas, media ${media.toFixed(1).padStart(5)} ms (${(1000 / media).toFixed(0).padStart(2)} fps), p95 ${p95.toFixed(0).padStart(3)} ms, peor ${o.at(-1).toFixed(0).padStart(3)} ms, >50 ms: ${xs.filter(x => x > 50).length}`;
};
console.log(`CPU ×${FRENO}, 1280×800 dpr 2`);
for (const [g, xs] of Object.entries(grupos)) console.log(`${g.padEnd(12)} ${resumen(xs)}`);
if (process.env.DETALLE) console.log("aplanado, uno a uno (ms):", grupos.aplanado.map(x => x.toFixed(0)).join(" "));
if (errores.length) console.log('errores:', errores);
