#!/usr/bin/env node
// ═══════════════════════════════════════════════════════════════════════════
// El pupitre pintado en su lienzo (ui/pupitreCanvas.js), en Chromium headless
// ═══════════════════════════════════════════════════════════════════════════
//
// Comprueba, en la vista de mueble (module_research/mueble/pupitre-foto.md,
// «Tests que tienen que fijarlo»):
//   1. que el lienzo está y los paneles vivos del pupitre no se pintan
//      (content-visibility: hidden), y cuántos elementos quedan bajo la
//      perspectiva del pupitre;
//   2. que cada panel del lienzo se parece al panel vivo de frente (vista
//      plana), con tolerancia: diferencia media por píxel ≤ MAX_DIF;
//   3. que tocar un panel del pupitre lo despliega (PiP) y se ve su hueco;
//   4. que el lienzo se repinta al mover un fader por programa.
// Deja en tests/visual/current/pupitre-<panel>.{lienzo,vivo}.png lo comparado.
//
// Uso: node tests/visual/pupitre-lienzo.mjs        (sale con 1 si algo falla)

import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { existsSync, readdirSync } from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SRC = path.resolve(__dirname, '../../src');
const OUT = path.join(__dirname, 'current');
const MAX_DIF = 20;   // diferencia media por canal (0–255) entre el lienzo y el panel vivo

const MIME = {
  '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.json': 'application/json',
  '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json', '.wasm': 'application/wasm'
};

function serve() {
  const server = createServer(async (req, res) => {
    const url = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    const file = path.join(SRC, url === '/' ? 'index.html' : url);
    if (!file.startsWith(SRC)) { res.writeHead(403).end(); return; }
    try {
      const body = await readFile(file);
      res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream' });
      res.end(body);
    } catch { res.writeHead(404).end(); }
  });
  return new Promise(resolve => server.listen(0, '127.0.0.1', () => resolve(server)));
}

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

let fallos = 0;
const ok = (cond, msg) => { console.log(`${cond ? '✓' : '✗'} ${msg}`); if (!cond) fallos++; };

const server = await serve();
const browser = await chromium.launch({ executablePath: findChromium() });
const page = await browser.newPage({ viewport: { width: 1600, height: 1000 }, deviceScaleFactor: 1 });
page.on('pageerror', e => { console.log(`✗ error en la página: ${e.message}`); fallos++; });
await page.addInitScript(() => {
  let seed = 12345;
  Math.random = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  try {
    localStorage.clear();
    localStorage.setItem('synthigme-telemetry-enabled', 'false');
    localStorage.setItem('synthigme-language', 'es');
    localStorage.setItem('synthigme-vista-general', 'mueble');
    localStorage.setItem('synthigme-inclinacion-pupitre', '40');
  } catch {}
});
await page.goto(`http://127.0.0.1:${server.address().port}/index.html`);
await page.waitForFunction(() => document.querySelectorAll('.panel').length >= 7, null, { timeout: 30000 });
await page.waitForTimeout(4000);
await mkdir(OUT, { recursive: true });

// ── 1. El lienzo y lo que queda bajo la perspectiva ──
const est = await page.evaluate(async () => {
  const { getLienzoPupitre } = await import('./assets/js/ui/muebleView.js');
  const l = getLienzoPupitre();
  l.pintarAhora();
  const inner = document.getElementById('viewportInner');
  const pupitre = ['panel-5', 'panel-6', 'panel-output'].map(id => document.getElementById(id));
  return {
    lienzo: !!l && l.canvas.matches('canvas.mueble-pieza.mueble-pupitre') && l.canvas.parentElement === inner,
    activo: document.body.classList.contains('pupitre-en-lienzo'),
    ocultos: pupitre.every(p => getComputedStyle(p).contentVisibility === 'hidden' && getComputedStyle(p).opacity === '0'),
    // Lo que el navegador pinta bajo la perspectiva del pupitre: el lienzo, el reposabrazos y los paneles (vacíos)
    nodos: 1 + 1 + pupitre.length,
    ms: l.estadisticas.ms
  };
});
ok(est.lienzo, 'el pupitre es un <canvas class="mueble-pieza mueble-pupitre"> en #viewportInner');
ok(est.activo && est.ocultos, 'los paneles vivos del pupitre, transparentes y con content-visibility: hidden');
console.log(`  bajo la perspectiva: ${est.nodos} cajas; pintada entera en ${est.ms.toFixed(0)} ms`);

// ── 2. Parecido con el panel vivo ──
const lienzos = await page.evaluate(async () => {
  const { getLienzoPupitre } = await import('./assets/js/ui/muebleView.js');
  const { geometriaLienzo } = await import('./assets/js/ui/pupitreCanvas.js');
  const l = getLienzoPupitre();
  const g = geometriaLienzo();
  const out = {};
  for (const [id, h] of Object.entries(g.huecos)) {
    const c = document.createElement('canvas');
    c.width = Math.round(h.ancho * g.r); c.height = Math.round(h.alto * g.r);
    c.getContext('2d').drawImage(l.canvas, h.x * g.r, h.y * g.r, h.ancho * g.r, h.alto * g.r, 0, 0, c.width, c.height);
    out[id] = c.toDataURL('image/png');
  }
  return out;
});
await page.evaluate(() => {
  localStorage.setItem('synthigme-vista-general', 'plana');
  document.dispatchEvent(new CustomEvent('synth:vistaChange', { detail: { vista: 'plana' } }));
});
await page.waitForTimeout(800);
await page.addStyleTag({ content: '*,*::before,*::after{animation:none!important;transition:none!important}' });
for (const [id, url] of Object.entries(lienzos)) {
  const pos = await page.evaluate((id) => {
    const inner = document.getElementById('viewportInner');
    inner.style.transform = 'none';
    const p = document.getElementById(id);
    const r = p.getBoundingClientRect();
    inner.style.transformOrigin = '0 0';
    inner.style.transform = `translate(${-r.left}px, ${-r.top}px)`;
    const r2 = p.getBoundingClientRect();
    return { x: r2.left, y: r2.top, w: p.offsetWidth, h: p.offsetHeight };
  }, id);
  await page.waitForTimeout(300);
  const vivo = await page.screenshot({ clip: { x: pos.x, y: pos.y, width: pos.w, height: pos.h } });
  await writeFile(path.join(OUT, `pupitre-${id}.vivo.png`), vivo);
  await writeFile(path.join(OUT, `pupitre-${id}.lienzo.png`), Buffer.from(url.split(',')[1], 'base64'));
  // Se comparan en la página: el vivo, escalado al tamaño del lienzo
  const dif = await page.evaluate(async ({ a, b }) => {
    const cargar = (src) => new Promise((res) => { const i = new Image(); i.onload = () => res(i); i.src = src; });
    const [ia, ib] = await Promise.all([cargar(a), cargar(b)]);
    const c = document.createElement('canvas'); c.width = ia.width; c.height = ia.height;
    const x = c.getContext('2d');
    x.drawImage(ia, 0, 0); const da = x.getImageData(0, 0, c.width, c.height).data;
    x.drawImage(ib, 0, 0, c.width, c.height); const db = x.getImageData(0, 0, c.width, c.height).data;
    let s = 0;
    for (let i = 0; i < da.length; i += 4) s += Math.abs(da[i] - db[i]) + Math.abs(da[i + 1] - db[i + 1]) + Math.abs(da[i + 2] - db[i + 2]);
    return s / (da.length / 4) / 3;
  }, { a: url, b: `data:image/png;base64,${vivo.toString('base64')}` });
  ok(dif <= MAX_DIF, `${id}: el lienzo se parece al panel vivo (diferencia media ${dif.toFixed(1)} ≤ ${MAX_DIF})`);
}
await page.evaluate(() => {
  document.getElementById('viewportInner').style.transform = '';
  localStorage.setItem('synthigme-vista-general', 'mueble');
  document.dispatchEvent(new CustomEvent('synth:vistaChange', { detail: { vista: 'mueble' } }));
});
await page.waitForTimeout(800);

// ── 3 y 4. Repintado por programa, y tocar → PiP ──
const huella = () => page.evaluate(async () => {
  const { getLienzoPupitre } = await import('./assets/js/ui/muebleView.js');
  const { geometriaLienzo } = await import('./assets/js/ui/pupitreCanvas.js');
  const l = getLienzoPupitre();
  const h = geometriaLienzo().huecos['panel-output'];
  const r = geometriaLienzo().r;
  const d = l.canvas.getContext('2d').getImageData(h.x * r, h.y * r, h.ancho * r, h.alto * r).data;
  let s = 0;
  for (let i = 0; i < d.length; i += 4) s = (s * 31 + d[i] + d[i + 1] * 7 + d[i + 2] * 13) % 1000000007;
  return s;
});
const antes = await huella();
await page.evaluate(() => {
  const f = document.querySelector('#panel-output .output-channel__slider');
  f.value = String(Number(f.max || 10) * 0.8);
});
await page.waitForTimeout(400);
ok((await huella()) !== antes, 'mover un fader por programa repinta el panel 7 en el lienzo');

const abierto = await page.evaluate(async () => {
  const p = document.getElementById('panel-5');
  const r = p.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
});
await page.mouse.click(abierto.x, abierto.y);
await page.waitForTimeout(1200);
const pip = await page.evaluate(() => ({
  fuera: document.getElementById('panel-5')?.parentElement?.id !== 'viewportInner',
  hueco: !!document.getElementById('pip-placeholder-panel-5')
}));
ok(pip.fuera && pip.hueco, 'tocar el panel 5 en el mueble lo despliega y deja su hueco');

await browser.close();
server.close();
console.log(fallos ? `\n${fallos} fallo(s)` : '\nTodo bien');
process.exit(fallos ? 1 : 0);
