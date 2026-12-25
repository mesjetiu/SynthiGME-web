#!/usr/bin/env node
// Gestos de dedos seguidos, como a mano: cada pellizco empieza a los pocos cientos de
// milisegundos de soltar el anterior, cuando aún se está enseñando lo vivo o rehaciendo
// una textura. La prueba automática del contador espera al reposo y eso no lo ve.
// Chromium como el móvil apaisado, pero a dpr 1: sin tarjeta gráfica el WebGL lo pinta la
// CPU, y así estorba lo menos posible. Por gesto: los fotogramas y las tareas largas del
// hilo principal, con lo que llevan dentro (sin el commit, que aquí espera al WebGL).
// Uso:  node design/zoom-general/medir_gestos_seguidos.mjs [frenado=4]
//       PAUSAS=150,400,900  …   lo que se espera entre gesto y gesto (ms)
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const WEB = path.join(RAIZ, process.env.WEB || 'src');
const FRENO = Number(process.argv[2] || 4);
const PAUSAS = (process.env.PAUSAS || '150,400,900').split(',').map(Number);
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.json': 'application/json', '.woff2': 'font/woff2',
  '.ttf': 'font/ttf', '.otf': 'font/otf', '.webmanifest': 'application/manifest+json', '.wasm': 'application/wasm' };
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
const ctx = await navegador.newContext({
  viewport: { width: 764, height: 324 }, deviceScaleFactor: 1, hasTouch: true, isMobile: true, serviceWorkers: 'block'
});
await ctx.addInitScript(() => {
  localStorage.setItem('synthigme-telemetry-enabled', 'false'); localStorage.setItem('synthigme-encender-al-abrir', 'true'); localStorage.setItem('synthigme-invitacion-vista', 'true');
  localStorage.setItem('synthigme-language', 'es');
  localStorage.setItem('synthigme-modo-trabajo', 'zoom');
});
const page = await ctx.newPage();
await page.goto(`http://127.0.0.1:${srv.address().port}/index.html?contador=1`);
await page.waitForFunction(() => { const e = window.__synthVistaHibrida?.estado(); return e?.fondosListos && e.alDia === 11 && !e.borradores; }, null, { timeout: 60000 });
await page.evaluate(() => document.querySelectorAll('.toast, .orientation-hint, .splash, #splash').forEach(e => e.remove()));
const cdp = await ctx.newCDPSession(page);
await cdp.send('Emulation.setCPUThrottlingRate', { rate: FRENO });
await page.waitForTimeout(3000);

const trozos = [];
cdp.on('Tracing.dataCollected', ({ value }) => trozos.push(...value));
await cdp.send('Tracing.start', { transferMode: 'ReportEvents', traceConfig: { includedCategories: [
  'devtools.timeline', 'blink.user_timing', 'disabled-by-default-devtools.timeline', 'disabled-by-default-v8.cpu_profiler'] } });
const marca = (n) => page.evaluate((m) => performance.mark(`tramo:${m}`), n);
const veces = () => page.evaluate(() => window.__synthNavState.scale / window.__synthNavState.escalaDeAjuste());
const X = 400, Y = 190;
async function pellizco(factor, ms = 600) {
  const d0 = factor > 1 ? 90 : 90 / factor;
  const dedos = (d) => [{ x: X - d / 2, y: Y, id: 0 }, { x: X + d / 2, y: Y, id: 1 }];
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: dedos(d0) });
  const n = Math.round(ms / 16.7);
  const t0 = Date.now();
  for (let i = 1; i <= n; i++) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: dedos(d0 * Math.pow(factor, i / n)) });
    const falta = t0 + i * 16.7 - Date.now();
    if (falta > 0) await new Promise(r => setTimeout(r, falta));
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}
const gestos = [];
for (const pausa of PAUSAS) {
  for (const f of [2.2, 1.6, 0.6, 1.6, 0.35]) {
    const n = `${gestos.length + 1} (tras ${pausa} ms) ×${f}`;
    const de = await veces();
    await marca(n);
    await pellizco(f);
    await marca('reposo');
    gestos.push({ n, de, a: await veces() });
    await page.waitForTimeout(pausa);
  }
  await page.waitForTimeout(4000);
}
await cdp.send('Tracing.end');
await new Promise(r => cdp.once('Tracing.tracingComplete', r));
await navegador.close();
srv.close();

const marcas = trozos.filter(e => e.cat?.includes('blink.user_timing') && e.name?.startsWith('tramo:')).sort((a, b) => a.ts - b.ts);
const { pid, tid } = marcas[0];
const tramoDe = (ts) => { let n = 'antes'; for (const m of marcas) { if (m.ts <= ts) n = m.name.slice(6); else break; } return n; };
const hilo = trozos.filter(e => e.ph === 'X' && e.pid === pid && e.tid === tid).sort((a, b) => a.ts - b.ts);

// El perfil de JS: cada muestra, con su pila, para saber de qué función es el tiempo
const nodos = new Map();
const muestras = [];
let reloj = 0;
for (const e of trozos.filter(x => x.pid === pid && (x.name === 'Profile' || x.name === 'ProfileChunk')).sort((a, b) => a.ts - b.ts)) {
  const d = e.args.data;
  if (d.startTime) reloj = d.startTime;
  for (const n of d.cpuProfile?.nodes || []) nodos.set(n.id, n);
  (d.cpuProfile?.samples || []).forEach((id, i) => { reloj += d.timeDeltas[i]; muestras.push({ t: reloj, id, dt: d.timeDeltas[i] }); });
}
const pila = (id) => {
  const p = [];
  for (let n = nodos.get(id); n; n = nodos.get(n.parent)) {
    const f = n.callFrame;
    if (f.url?.includes('/assets/js/')) p.push(`${f.functionName || '(anónima)'}@${f.url.split('/').pop()}:${f.lineNumber + 1}`);
  }
  return p.slice(0, 3).join(' < ');
};
for (const g of gestos) {
  console.log(`\n${g.n}: ×${g.de.toFixed(2)} → ×${g.a.toFixed(2)}`);
  const tareas = hilo.filter(e => e.name === 'RunTask' && tramoDe(e.ts) === g.n);
  for (const t of tareas) {
    const dentro = hilo.filter(e => e !== t && e.ts >= t.ts && e.ts + (e.dur || 0) <= t.ts + t.dur);
    const commit = dentro.filter(e => e.name === 'Commit').reduce((s, e) => s + e.dur, 0);
    const ms = (t.dur - commit) / 1000;
    if (ms < 25) continue;
    const por = {};
    for (const e of dentro) if (e.dur > 4000 && !['Commit', 'RunTask'].includes(e.name)) por[e.args?.data?.type ? `${e.name}:${e.args.data.type}` : e.name] = (por[e.args?.data?.type ? `${e.name}:${e.args.data.type}` : e.name] || 0) + e.dur / 1000;
    const js = {};
    for (const m of muestras) if (m.t >= t.ts && m.t <= t.ts + t.dur) { const p = pila(m.id); if (p) js[p] = (js[p] || 0) + m.dt / 1000; }
    const desde = (t.ts - marcas.find(m => m.name === `tramo:${g.n}`).ts) / 1000;
    console.log(`   +${desde.toFixed(0)} ms: ${ms.toFixed(0)} ms · ${Object.entries(por).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([k, v]) => `${k} ${v.toFixed(0)}`).join(' · ')}`);
    for (const [p, v] of Object.entries(js).sort((a, b) => b[1] - a[1]).slice(0, 2)) if (v > 10) console.log(`        JS ${v.toFixed(0)} ms: ${p}`);
  }
}
