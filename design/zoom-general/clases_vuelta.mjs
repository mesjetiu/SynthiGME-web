#!/usr/bin/env node
// Quién cambia las clases de #viewportInner (solo-lienzo, piezas-fuera) en la vuelta con doble toque,
// con la pila de cada cambio: en un Chromium de aquí, como su móvil apaisado (764×268, ×3, táctil),
// sirviendo src/ sin compilar para que la pila se lea. Lo que pinte la tarjeta no se ve aquí; la
// lógica de las clases es la misma. Doble toque en un panel, espera, doble toque para volver.
// Uso:  node design/zoom-general/clases_vuelta.mjs [panel=panel-2]    (WEB=otra/src  ESPERA=1500 ms acercado  FRENO=1)
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const WEB = path.resolve(RAIZ, process.env.WEB || 'src');
const PANEL = process.argv[2] || 'panel-2';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png',
  '.jpg': 'image/jpeg', '.webp': 'image/webp', '.json': 'application/json', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' };
const srv = createServer(async (req, res) => {
  const url = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  const fich = path.join(WEB, url === '/' ? 'index.html' : url);
  try { const c = await readFile(fich); res.writeHead(200, { 'Content-Type': MIME[path.extname(fich)] || 'application/octet-stream' }).end(c); }
  catch { res.writeHead(404).end(); }
});
await new Promise(r => srv.listen(0, '127.0.0.1', r));
const navegador = await chromium.launch();
const ctx = await navegador.newContext({ viewport: { width: 764, height: 268 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true, serviceWorkers: 'block' });
await ctx.addInitScript(() => {
  localStorage.setItem('synthigme-telemetry-enabled', 'false'); localStorage.setItem('synthigme-encender-al-abrir', 'true'); localStorage.setItem('synthigme-invitacion-vista', 'true');
  localStorage.setItem('synthigme-language', 'es');
  localStorage.setItem('synthigme-modo-trabajo', 'zoom');
});
const page = await ctx.newPage();
page.on('pageerror', e => console.log('error:', e.message));
try {
  await page.goto(`http://127.0.0.1:${srv.address().port}/index.html?contador=1`);
  await page.waitForFunction(() => window.__synthContador && document.querySelectorAll('.panel').length >= 7, null, { timeout: 60000 });
  await page.evaluate(() => document.querySelectorAll('.toast, .orientation-hint, .splash, #splash').forEach(e => e.remove()));
  await page.waitForFunction(() => { const e = window.__synthVistaHibrida?.estado(); return e?.fondosListos && e.alDia === 11 && !e.borradores; }, null, { timeout: 90000 });
  await page.evaluate(() => document.querySelectorAll('.confirm-dialog-overlay--visible').forEach(o => { o.classList.remove('confirm-dialog-overlay--visible'); o.inert = true; }));
  if (Number(process.env.FRENO || 1) > 1) await (await ctx.newCDPSession(page)).send('Emulation.setCPUThrottlingRate', { rate: Number(process.env.FRENO) });
  await page.waitForTimeout(2000);
  // Cada cambio de las clases que importan, con su pila
  await page.evaluate(() => {
    const inner = document.getElementById('viewportInner');
    const cl = inner.classList;
    window.__cambios = [];
    const t0 = { v: performance.now() };
    window.__t0 = t0;
    const ver = () => ['solo-lienzo', 'piezas-fuera'].map(c => (cl.contains(c) ? c : '-' + c)).join(' ');
    for (const m of ['add', 'remove', 'toggle']) {
      const orig = cl[m].bind(cl);
      cl[m] = (...a) => {
        const antes = ver(); const r = orig(...a); const despues = ver();
        if (antes !== despues) {
          const n = window.__synthNavState;
          window.__cambios.push({ t: Math.round(performance.now() - t0.v), x: +(n.scale / n.escalaDeEncaje()).toFixed(2), despues,
            pila: new Error().stack.split('\n').slice(2, 9).map(l => l.trim().replace(/https?:\/\/[^/]+\/assets\/js\//, '')).join(' ← ') });
        }
        return r;
      };
    }
  });
  const veces = () => page.evaluate(() => window.__synthNavState.scale / window.__synthNavState.escalaDeEncaje());
  const punto = async () => page.evaluate((id) => {
    const p = document.getElementById(id), r = p.getBoundingClientRect();
    const fuera = 'button, input, select, a, .knob, .knob-inner, .knob-cap, .knob-wrap, .slider, .switch, .toggle, .fader, .output-fader, .output-channel__slider, .output-channel__switch, .synth-toggle, .pin-btn, .matrix-cell, .joystick-pad, .joystick-handle, .panel7-joystick-pad, .panel7-seq-switch, .panel7-seq-button, .panel-zoom-btn, [role="button"], [role="slider"], [draggable="true"], [data-prevent-pan="true"], .rotary-switch, .output-channel__slider-wrap';
    for (let fy = 0.05; fy < 0.95; fy += 0.04) for (let fx = 0.05; fx < 0.95; fx += 0.04) {
      const x = r.left + r.width * fx, y = r.top + r.height * fy;
      if (x < 20 || y < 20 || x > innerWidth - 20 || y > innerHeight - 20) continue;
      const el = document.elementFromPoint(x, y);
      if (el && p.contains(el) && !el.closest(fuera)) return { x, y };
    }
    return null;
  }, PANEL);
  const dobleToque = async ({ x, y }) => { await page.touchscreen.tap(x, y); await page.waitForTimeout(90); await page.touchscreen.tap(x, y); };
  const marca = (que) => page.evaluate((q) => { window.__cambios.push({ t: Math.round(performance.now() - window.__t0.v), marca: q }); }, que);
  const cdpT = await ctx.newCDPSession(page);
  const trozos = [];
  let acabada; const traza = new Promise(r => { acabada = r; });
  cdpT.on('Tracing.dataCollected', (p) => trozos.push(...p.value));
  cdpT.on('Tracing.tracingComplete', () => acabada());
  await cdpT.send('Tracing.start', { transferMode: 'ReportEvents', traceConfig: { includedCategories: ['blink.user_timing', 'cc', 'disabled-by-default-cc.debug'] } });
  await cdpT.send('DOM.enable'); await cdpT.send('DOM.getDocument', { depth: -1 });
  await cdpT.send('LayerTree.enable');
  const capas = new Map();
  cdpT.on('LayerTree.layerTreeDidChange', (p) => { for (const c of p.layers || []) if (!capas.has(c.layerId)) capas.set(c.layerId, c); });
  await marca('ida');
  await page.evaluate(() => performance.mark('ida'));
  const desde = await veces();
  for (let i = 0; i < 3 && await veces() < desde * 1.5; i++) { await dobleToque(await punto()); await page.waitForTimeout(800); }
  await page.waitForTimeout(Number(process.env.ESPERA || 1500));
  await marca(`vuelta desde ×${(await veces()).toFixed(2)}`);
  const cerca = await veces();
  await page.evaluate(() => performance.mark('vuelta'));
  for (let i = 0; i < 3; i++) { await dobleToque(await punto()); await page.waitForTimeout(250); if (await veces() < cerca - 0.05) break; }
  await page.waitForTimeout(2500);
  await marca(`fin ×${(await veces()).toFixed(2)}`);
  await cdpT.send('Tracing.end');
  await traza;
  const mv = trozos.find(e => e.name === 'vuelta')?.ts, mi = trozos.find(e => e.name === 'ida')?.ts;
  const tareas = trozos.filter(e => e.name === 'RasterTask' && e.args?.tileData);
  for (const [nombre, lo, hi] of [['ida → vuelta', mi, mv], ['vuelta + 2,5 s', mv, mv + 2.5e6]]) {
    const por = new Map();
    for (const t of tareas) if (t.ts >= lo && t.ts < hi) { const id = String(t.args.tileData.layerId); por.set(id, (por.get(id) || 0) + 1); }
    console.log(`teselas ${nombre}: ${[...por.values()].reduce((a, b) => a + b, 0)}`);
    for (const [id, n] of [...por].sort((a, b) => b[1] - a[1]).slice(0, 6)) {
      const c = capas.get(id);
      let q = '';
      if (c?.backendNodeId) { const d = (await cdpT.send('DOM.describeNode', { backendNodeId: c.backendNodeId }).catch(() => null))?.node;
        if (d) { const at = {}; for (let i = 0; i < (d.attributes || []).length; i += 2) at[d.attributes[i]] = d.attributes[i + 1]; q = `<${d.localName}${at.id ? '#' + at.id : ''}${at.class ? '.' + at.class.split(/\s+/).slice(0, 2).join('.') : ''}>`; } }
      console.log(`  ${String(n).padStart(4)} · capa ${id} ${c ? `${c.width}×${c.height}` : ''} ${q}`);
    }
  }
  for (const c of await page.evaluate(() => window.__cambios)) {
    console.log(c.marca ? `--- ${c.t} ms: ${c.marca}` : `${String(c.t).padStart(6)} ms ×${c.x.toFixed(2)} · ${c.despues}\n          ${c.pila}`);
  }
} finally {
  await navegador.close();
  srv.close();
}
