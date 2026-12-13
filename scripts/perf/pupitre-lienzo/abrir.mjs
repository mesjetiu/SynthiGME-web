// Abre la web (src/) en la vista de mueble con Chromium headless (o Firefox, con NAV=firefox).
// Uso: import { abrir } from './abrir.mjs'. Q='?perf=1' añade la consulta (para window.__synthPerf).
// Scripts de investigación del pupitre en lienzo (module_research/mueble/pupitre-foto.md, «Medido con el lienzo»).
import { chromium, firefox } from 'playwright';
import { existsSync, readdirSync } from 'node:fs';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
const SRC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../src');
function findChromium() {
  if (process.env.PW_EXE) return process.env.PW_EXE;
  const cache = path.join(os.homedir(), '.cache/ms-playwright');
  if (!existsSync(cache)) return undefined;
  for (const d of readdirSync(cache).filter(d => d.startsWith('chromium_headless_shell-')).sort().reverse()) {
    const exe = path.join(cache, d, 'chrome-headless-shell-linux64/chrome-headless-shell');
    if (existsSync(exe)) return exe;
  }
  return undefined;
}
const MIME = { '.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp','.json':'application/json','.woff2':'font/woff2','.webmanifest':'application/manifest+json','.wasm':'application/wasm' };
export async function abrir({ vista = 'mueble', ancho = 1600, alto = 1000, exe = findChromium() } = {}) {
  const server = createServer(async (req, res) => {
    const url = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    const file = path.join(SRC, url === '/' ? 'index.html' : url);
    try { const b = await readFile(file); res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream' }); res.end(b); }
    catch { res.writeHead(404).end(); }
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const browser = process.env.NAV === 'firefox' ? await firefox.launch() : await chromium.launch({ executablePath: exe });
  const page = await browser.newPage({ viewport: { width: ancho, height: alto }, deviceScaleFactor: 1 });
  page.on('pageerror', e => console.error('pageerror', e.message));
  page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') console.error('console', m.type(), m.text()); });
  await page.addInitScript((vista) => {
    let seed = 12345;
    Math.random = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
    try { localStorage.clear(); localStorage.setItem('synthigme-telemetry-enabled', 'false'); localStorage.setItem('synthigme-language', 'es');
      localStorage.setItem('synthigme-vista-general', vista); localStorage.setItem('synthigme-inclinacion-pupitre', '40'); } catch {}
  }, vista);
  await page.goto(`http://127.0.0.1:${server.address().port}/index.html${process.env.Q || ""}`);
  await page.waitForFunction(() => document.querySelectorAll('.panel').length >= 7, null, { timeout: 30000 });
  await page.waitForTimeout(3000);
  return { page, browser, cerrar: async () => { await browser.close(); server.close(); } };
}
