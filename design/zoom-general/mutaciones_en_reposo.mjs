#!/usr/bin/env node
// Qué cambia solo en los paneles, sin que nadie toque nada, con el audio en marcha:
// cada cambio de esos ensuciaría la textura de su panel (ESTUDIO.md, «Estudio de la
// híbrida»). Cuenta las mutaciones por panel y por clase durante 6 s.
// Uso:  node design/zoom-general/mutaciones_en_reposo.mjs
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const WEB = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../src');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.json': 'application/json', '.woff2': 'font/woff2', '.wasm': 'application/wasm' };
const srv = createServer(async (req, res) => {
  const url = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  const fich = path.join(WEB, url === '/' ? 'index.html' : url);
  let cuerpo;
  try { cuerpo = await readFile(fich); } catch { res.writeHead(404).end(); return; }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(fich)] || 'application/octet-stream' });
  res.end(cuerpo);
});
await new Promise(r => srv.listen(0, '127.0.0.1', r));
const navegador = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const ctx = await navegador.newContext({ viewport: { width: 1280, height: 800 }, serviceWorkers: 'block' });
await ctx.addInitScript(() => {
  localStorage.clear();
  localStorage.setItem('synthigme-telemetry-enabled', 'false'); localStorage.setItem('synthigme-encender-al-abrir', 'true'); localStorage.setItem('synthigme-invitacion-vista', 'true');
  localStorage.setItem('synthigme-language', 'es');
});
const page = await ctx.newPage();
await page.goto(`http://127.0.0.1:${srv.address().port}/index.html`);
await page.waitForFunction(() => document.querySelectorAll('.panel').length >= 7, null, { timeout: 30000 });
await page.waitForTimeout(4000);
await page.mouse.click(5, 5);
await page.waitForTimeout(6000);
const r = await page.evaluate(async () => {
  const cuenta = {};
  const o = new MutationObserver((ms) => {
    for (const m of ms) {
      const el = m.target.nodeType === 1 ? m.target : m.target.parentElement;
      const panel = el?.closest('.panel')?.id;
      if (!panel || el.id === panel) continue;
      const quien = (el.getAttribute('class') || el.localName).split(/\s+/).slice(0, 2).join('.');
      const k = `${panel} · ${m.type} ${m.attributeName || ''} · ${quien}`;
      cuenta[k] = (cuenta[k] || 0) + 1;
    }
  });
  o.observe(document.getElementById('viewportInner'), { subtree: true, childList: true, attributes: true, characterData: true });
  await new Promise(res => setTimeout(res, 6000));
  return { cuenta, lienzos: [...document.querySelectorAll('#viewportInner .panel canvas')].map(c => `${c.closest('.panel').id} ${c.className || c.id} ${c.width}×${c.height}`) };
});
console.log('mutaciones en 6 s:', r.cuenta);
console.log('lienzos dentro de paneles:', r.lienzos);
await navegador.close();
srv.close();
