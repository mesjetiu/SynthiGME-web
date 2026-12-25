#!/usr/bin/env node
// Un arrastre de varios segundos sin soltar el dedo, de un lado a otro (ESTUDIO.md, «Séptima
// vuelta»): saca los saltos que se repiten durante todo el gesto, que uno de 700 ms no enseña.
// Dice lo mismo que pega «Copiar» y, aparte, qué tareas largas hubo en el hilo principal.
// Uso:  node design/zoom-general/medir_arrastre_largo.mjs [frenado=4] [segundos=5]
//       REDUCIR=8  en vez de arrastrar, alejar con dos dedos hasta dividir el zoom por 8 (SEGUNDOS, lo que dura)
//       CALIDAD=1 | RAIZ_WEB=… | TARJETA=1 | MANDO=1 PAUSA=1300 (girar antes una perilla, y cuánto se espera) | PANEL=panel-3 | VECES=8.5 | CSS='…'
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const { CALIDAD, TARJETA, MANDO, CSS, PAUSA = 1300, REDUCIR, PANEL = 'panel-3', VECES = '8.5', RAIZ_WEB = path.join(RAIZ, 'src') } = process.env;
const [FRENO = 4, SEGUNDOS = 5] = process.argv.slice(2).map(Number);
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.json': 'application/json', '.woff2': 'font/woff2', '.wasm': 'application/wasm' };
const srv = createServer(async (req, res) => {
  const url = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  const fich = path.join(RAIZ_WEB, url === '/' ? 'index.html' : url);
  try {
    const cuerpo = await readFile(fich);
    res.writeHead(200, { 'Content-Type': MIME[path.extname(fich)] || 'application/octet-stream' });
    res.end(cuerpo);
  } catch { res.writeHead(404).end(); }
});
await new Promise(r => srv.listen(0, '127.0.0.1', r));
const navegador = await chromium.launch(TARJETA ? { args: ['--ignore-gpu-blocklist', '--enable-gpu-rasterization',
  '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-software-compositing-fallback'] } : {});
const ctx = await navegador.newContext({ viewport: { width: 764, height: 324 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true, serviceWorkers: 'block' });
await ctx.addInitScript((modo) => {
  localStorage.setItem('synthigme-efectos-forzados', modo);
  localStorage.setItem('synthigme-telemetry-enabled', 'false'); localStorage.setItem('synthigme-encender-al-abrir', 'true'); localStorage.setItem('synthigme-invitacion-vista', 'true');
  localStorage.setItem('synthigme-language', 'es');
  localStorage.setItem('synthigme-modo-trabajo', 'zoom');
  for (const t of ['pointerover', 'pointerenter', 'pointermove', 'mouseover', 'mouseenter', 'mousemove']) {
    window.addEventListener(t, e => { if (e.pointerType !== 'touch' && !e.clientX && !e.clientY) e.stopImmediatePropagation(); }, true);
  }
  // El lienzo WebGL, pequeño: sin tarjeta lo pinta la CPU y taparía lo demás
  Object.defineProperty(window, 'devicePixelRatio', { get: () => 0.5, configurable: true });
}, CALIDAD ? 'quality' : 'performance');
const page = await ctx.newPage();
await page.goto(`http://127.0.0.1:${srv.address().port}/index.html?contador=1`);
const espera = (ms) => new Promise(r => setTimeout(r, ms));
const parada = () => page.waitForFunction(() => {
  const e = window.__synthVistaHibrida?.estado();
  return e?.fondosListos && e.alDia === 11 && !e.borradores && !e.moviendo && !e.enseñando;
}, null, { timeout: 60000 });
await parada();
await page.evaluate(() => document.querySelectorAll('.toast, .orientation-hint, .splash, #splash').forEach(e => e.remove()));
if (CSS) await page.addStyleTag({ content: CSS });
const cdp = await ctx.newCDPSession(page);
const dedos = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map((p, id) => ({ ...p, id })) });
await page.evaluate((p) => window.__synthAnimateToPanel(p, 200), PANEL);
await espera(900);
await parada();
for (let k = 0; k < 4; k++) {
  const d = 90 * Number(VECES) / await page.evaluate(() => window.__synthNavState.scale / window.__synthNavState.escalaDeAjuste());
  if (d < 99) break;
  await dedos('touchStart', [{ x: 355, y: 190 }, { x: 445, y: 190 }]);
  for (let i = 1; i <= 25; i++) { const m = 45 + (d / 2 - 45) * i / 25; await dedos('touchMove', [{ x: 400 - m, y: 190 }, { x: 400 + m, y: 190 }]); await espera(12); }
  await dedos('touchEnd', []);
  await espera(600);
  await parada();
}
await espera(2500);
await cdp.send('Emulation.setCPUThrottlingRate', { rate: FRENO });
if (MANDO) {
  const p = await page.evaluate(() => [...document.querySelectorAll('#viewportInner .knob:has(> .knob-inner)')]
    .map(e => ({ e, r: e.getBoundingClientRect() })).map(({ e, r }) => ({ e, x: r.left + r.width / 2, y: r.top + r.height / 2 }))
    .filter(q => q.y > 60 && q.y < 250 && q.x > 60 && q.x < 700 && q.e.contains(document.elementFromPoint(q.x, q.y))).map(({ x, y }) => ({ x, y }))[0]);
  if (!p) throw new Error('no hay ninguna perilla a la vista');
  await dedos('touchStart', [p]); await espera(60); await dedos('touchEnd', []); await espera(350);
  await dedos('touchStart', [p]);
  for (let i = 1; i <= 20; i++) { await dedos('touchMove', [{ x: p.x, y: p.y - 2 * i }]); await espera(16); }
  await dedos('touchEnd', []);
  await espera(Number(PAUSA));
}
const trozos = [];
cdp.on('Tracing.dataCollected', ({ value }) => trozos.push(...value));
await cdp.send('Tracing.start', { transferMode: 'ReportEvents', traceConfig: { recordMode: 'recordAsMuchAsPossible',
  includedCategories: ['__metadata', 'toplevel', 'devtools.timeline', 'blink.user_timing', 'v8', 'disabled-by-default-v8.gc', 'blink_gc', 'disabled-by-default-blink_gc', 'cc', 'gpu', 'blink'] } });
await page.evaluate(() => performance.mark('tramo'));
const t0 = Date.now();
if (REDUCIR) {
  const dos = (t) => { const m = 330 * Number(REDUCIR) ** -Math.min(1, t / SEGUNDOS); return [{ x: 382 - m, y: 170 }, { x: 382 + m, y: 170 }]; };
  dedos('touchStart', dos(0));
  for (let i = 1; Date.now() - t0 < SEGUNDOS * 1000; i++) {
    dedos('touchMove', dos((Date.now() - t0) / 1000));
    await espera(Math.max(1, t0 + i * 16.7 - Date.now()));
  }
} else dedos('touchStart', [{ x: 400, y: 190 }]);
for (let i = 1; !REDUCIR && Date.now() - t0 < SEGUNDOS * 1000; i++) {
  const t = (Date.now() - t0) / 1000;
  dedos('touchMove', [{ x: 400 + 300 * Math.sin(t * 2.4), y: 190 + 60 * Math.sin(t * 1.7) }]);
  await espera(Math.max(1, t0 + i * 16.7 - Date.now()));
}
await dedos('touchEnd', []);
await page.evaluate(() => performance.mark('tramo-fin'));
await espera(800);
console.log(await page.evaluate(() => window.__synthContador.texto()));
await cdp.send('Tracing.end');
await new Promise(r => cdp.once('Tracing.tracingComplete', r));
await navegador.close();
srv.close();

const marca = trozos.find(e => e.name === 'tramo');
const fin = trozos.find(e => e.name === 'tramo-fin');
if (!marca || !fin) throw new Error('la traza ha perdido las marcas del gesto: máquina muy cargada');
const suyo = trozos.filter(e => e.ph === 'X' && e.dur && e.pid === marca.pid && e.tid === marca.tid && e.ts >= marca.ts && e.ts < fin.ts);
const pintados = trozos.filter(e => e.ph === 'X' && e.name === 'RasterTask' && e.ts >= marca.ts && e.ts < fin.ts);
console.log(`\nTrozos del HTML pintados durante el gesto, con la vista en el lienzo (tendrían que ser 0): ${pintados.length}, ${pintados.reduce((t, e) => t + (e.dur || 0) / 1000, 0).toFixed(0)} ms`);
const tarjeta = trozos.filter(e => e.name === 'thread_name' && e.args?.name === 'CrGpuMain').map(e => `${e.pid} ${e.tid}`);
console.log(`Hilo de la tarjeta: ${trozos.filter(e => e.ph === 'X' && e.name === 'ThreadControllerImpl::RunTask' && tarjeta.includes(`${e.pid} ${e.tid}`) && e.ts >= marca.ts && e.ts < fin.ts).reduce((t, e) => t + (e.dur || 0) / 1000, 0).toFixed(0)} ms de ${((fin.ts - marca.ts) / 1000).toFixed(0)}`);
// Un parón «sin script» suele ser esto: la tarjeta, con una tarea que no se puede cortar
const hilos = Object.fromEntries(trozos.filter(e => e.name === 'thread_name').map(e => [`${e.pid} ${e.tid}`, e.args?.name]));
const lentas = trozos.filter(e => e.ph === 'X' && e.name === 'ThreadControllerImpl::RunTask' && e.dur > 40000 && /Gpu|Viz|Compositor/.test(hilos[`${e.pid} ${e.tid}`] || '') && e.ts + e.dur > marca.ts && e.ts < fin.ts);
console.log(`Tareas de más de 40 ms en la tarjeta y el compositor: ${lentas.length}`);
for (const t of lentas.slice(0, 12)) {
  const de = trozos.filter(e => e.ph === 'X' && e !== t && e.pid === t.pid && e.tid === t.tid && e.ts >= t.ts && e.ts + e.dur <= t.ts + t.dur && e.dur > t.dur / 4).slice(0, 6);
  console.log(`   a los ${((t.ts - marca.ts) / 1000).toFixed(0)}: ${(t.dur / 1000).toFixed(0)} · ${hilos[`${t.pid} ${t.tid}`]} · ${de.map(e => `${e.name} ${(e.dur / 1000).toFixed(0)}`).join(' > ')}`);
}
const total = {};
for (const e of suyo) if (!/RunTask|SequenceManager|WaitFor/.test(e.name)) (total[e.name] ??= [0, 0, 0], total[e.name][0] += e.dur / 1000, total[e.name][1]++, total[e.name][2] = Math.max(total[e.name][2], e.dur / 1000));
console.log('\nHilo principal durante el gesto (ms en total, veces, la mayor):');
for (const [n, [ms, v, m]] of Object.entries(total).sort((a, b) => b[1][0] - a[1][0]).slice(0, 14)) console.log(`   ${n.padEnd(46)} ${ms.toFixed(0).padStart(6)} ${String(v).padStart(6)} ${m.toFixed(0).padStart(5)}`);
const largas = suyo.filter(e => e.name === 'ThreadControllerImpl::RunTask' && e.dur > 40000);
console.log(`\nTareas de más de 40 ms: ${largas.length}`);
for (const t of largas.slice(0, 12)) {
  const de = suyo.filter(e => e !== t && e.ts >= t.ts && e.ts + e.dur <= t.ts + t.dur && e.dur > t.dur / 5).slice(0, 8);
  console.log(`   a los ${((t.ts - marca.ts) / 1000).toFixed(0)}: ${(t.dur / 1000).toFixed(0)} · ${de.map(e => `${e.name}${e.args?.data?.functionName ? `(${e.args.data.functionName})` : ''} ${(e.dur / 1000).toFixed(0)}`).join(' > ')}`);
}

const gordas = trozos.filter(e => e.ph === 'X' && e.pid === marca.pid && e.tid === marca.tid && e.name === 'MajorGC' && e.ts >= marca.ts && e.ts < fin.ts);
console.log(`\nRecogidas de memoria completas (MajorGC): ${gordas.length}, ${gordas.reduce((t, e) => t + e.dur / 1000, 0).toFixed(0)} ms`);
for (const g of gordas) {
  const args = Object.assign({}, ...suyo.filter(e => e.ts >= g.ts - 50 && e.ts <= g.ts + g.dur && /GC|gc/.test(e.name)).map(e => e.args));
  console.log(`   a los ${((g.ts - marca.ts) / 1000).toFixed(0)}: ${(g.dur / 1000).toFixed(0)} · ${JSON.stringify({ ...g.args, ...args }).slice(0, 400)}`);
}
