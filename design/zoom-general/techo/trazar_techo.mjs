#!/usr/bin/env node
// Qué hace el navegador por dentro mientras corre la prueba automática de una
// página de techo (src/pruebas/techo/): una traza de Chromium con
//   - los fotogramas que el compositor llega a enseñar enteros, los que salen
//     sin lo nuevo de la página y los que pierde, y si alguno sale con huecos
//     sin pintar (PipelineReporter: lo que ve el ojo, no lo que cuenta la página);
//   - cuántas teselas se vuelven a rasterizar y cuánto cuestan (en el HTML es
//     la pregunta: ¿mover imágenes repinta algo?);
//   - lo que gasta el hilo principal de la página, por fases;
//   - las capas del compositor y los megapíxeles que suman.
// Todo, separado en «con el gesto en marcha» y «en reposo» (al afinar): las
// páginas marcan cada gesto con performance.mark.
//
// Vale aquí (Chromium sin tarjeta gráfica: los tiempos de raster no son los de
// un móvil, las cuentas sí) y, con CDP, en el Chrome de un móvil de verdad.
//
// Uso:  node design/zoom-general/techo/trazar_techo.mjs [página …]
//         páginas: html.html  html.html?capas=mundo  webgl.html  webgl.html?aa=0 …
//       URL=https://…/pruebas/techo/ …   las publicadas (por defecto sirve src/)
//       CDP=http://127.0.0.1:9222 …      el Chrome del móvil (adb forward tcp:9222 localabstract:chrome_devtools_remote)
//       TRAZA=carpeta …                  guarda cada traza entera (chrome://tracing)
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const WEB = path.join(RAIZ, process.env.WEB || 'src');
const PAGINAS = process.argv.slice(2).length ? process.argv.slice(2) : ['html.html', 'webgl.html'];
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp' };

let base = process.env.URL;
let srv = null;
if (!base) {
  srv = createServer(async (req, res) => {
    const url = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    let cuerpo;
    try { cuerpo = await readFile(path.join(WEB, url)); } catch { res.writeHead(404).end(); return; }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(url)] || 'application/octet-stream' });
    res.end(cuerpo);
  });
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${srv.address().port}/pruebas/techo/`;
}

const remoto = process.env.CDP;
const navegador = remoto ? await chromium.connectOverCDP(remoto) : await chromium.launch();

const FASES = {
  'entrada': ['EventDispatch'],
  'JS de fotograma': ['FireAnimationFrame'],
  estilos: ['UpdateLayoutTree', 'RecalculateStyles'],
  layout: ['Layout'],
  'pre-pintura': ['PrePaint', 'UpdateLayerTree'],
  pintura: ['Paint'],
  capas: ['Layerize', 'UpdateLayer', 'CompositeLayers'],
  commit: ['Commit']
};
const deFase = new Map(Object.entries(FASES).flatMap(([f, ns]) => ns.map(n => [n, f])));

for (const pagina of PAGINAS) {
  console.log(`\n══ ${pagina} ══`);
  const ctx = remoto ? navegador.contexts()[0] : await navegador.newContext({
    viewport: { width: 800, height: 360 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true, serviceWorkers: 'block'
  });
  const page = await ctx.newPage();
  const errores = [];
  page.on('pageerror', e => errores.push(e.message));
  await page.goto(new URL(pagina, base).href);
  await page.waitForFunction(() => document.body.classList.contains('listo'), null, { timeout: 60000 });
  await page.waitForFunction(() => !window.__techo.ocupado && window.__techo.estado.periodo > 0, null, { timeout: 30000 });
  await page.waitForTimeout(800);
  const cdp = await ctx.newCDPSession(page);

  await cdp.send('LayerTree.enable');
  let capas = [];
  cdp.on('LayerTree.layerTreeDidChange', ({ layers }) => { if (layers) capas = layers; });

  const trozos = [];
  cdp.on('Tracing.dataCollected', ({ value }) => trozos.push(...value));
  await cdp.send('Tracing.start', {
    transferMode: 'ReportEvents',
    traceConfig: { includedCategories: ['devtools.timeline', 'disabled-by-default-devtools.timeline',
      'disabled-by-default-devtools.timeline.frame', 'cc', 'benchmark', 'blink.user_timing'] }
  });
  await page.evaluate(() => performance.mark('techo:empieza'));
  await page.evaluate(() => window.__techo.auto());
  await page.waitForFunction(() => !window.__techo.ocupado, null, { timeout: 60000 });
  await page.evaluate(() => performance.mark('techo:acaba'));
  await page.waitForTimeout(300);
  await cdp.send('Tracing.end');
  await new Promise(r => cdp.once('Tracing.tracingComplete', r));
  const info = await page.evaluate(() => ({ texto: window.__techo.texto(), auto: window.__techo.historia[0] }));
  const capasAlAcabar = capas.filter(c => c.drawsContent);
  await page.close();
  if (!remoto) await ctx.close();
  if (process.env.TRAZA) {
    await writeFile(path.join(process.env.TRAZA, `traza-${pagina.replace(/[^\w.=-]+/g, '_')}.json`), JSON.stringify(trozos));
  }

  // ── La traza: con el gesto en marcha (entre techo:gesto y techo:reposo) y lo demás (al afinar) ──
  const marcas = trozos.filter(e => e.cat?.includes('blink.user_timing') && /^techo:/.test(e.name || '')).sort((a, b) => a.ts - b.ts);
  const m0 = marcas.find(e => e.name === 'techo:empieza');
  const m1 = marcas.find(e => e.name === 'techo:acaba');
  if (!m0 || !m1) { console.log('sin marcas en la traza'); continue; }
  const gestos = [];
  for (const m of marcas) {
    if (m.name === 'techo:gesto') gestos.push([m.ts, Infinity]);
    if (m.name === 'techo:reposo' && gestos.length) gestos.at(-1)[1] = m.ts;
  }
  const parte = (ts) => (ts < m0.ts || ts > m1.ts) ? null : gestos.some(([a, b]) => ts >= a && ts <= b) ? 'gesto' : 'reposo';
  const nombresHilo = new Map();
  for (const e of trozos) if (e.ph === 'M' && e.name === 'thread_name') nombresHilo.set(`${e.pid}:${e.tid}`, e.args.name);
  const vacio = () => ({ gasto: {}, cuenta: {}, largas: [], raster: 0, teselas: 0, descodificar: 0, secuencias: new Map() });
  const partes = { gesto: vacio(), reposo: vacio() };
  for (const e of trozos) {
    const p = partes[parte(e.ts)];
    if (!p) continue;
    if (e.ph === 'X') {
      const ms = (e.dur || 0) / 1000;
      if (e.pid === m0.pid && nombresHilo.get(`${e.pid}:${e.tid}`) === 'CrRendererMain') {
        const fase = deFase.get(e.name);
        if (fase) {
          p.gasto[fase] = (p.gasto[fase] || 0) + ms;
          p.cuenta[fase] = (p.cuenta[fase] || 0) + 1;
        }
        if (e.name === 'RunTask' && ms > 50) p.largas.push(Math.round(ms));
      }
      if (e.name === 'RasterTask') { p.raster += ms; p.teselas += 1; }
      if (e.name === 'ImageDecodeTask' || e.name === 'Decode Image') p.descodificar += ms;
    }
    // Los fotogramas del compositor: cada uno (frame_sequence) acaba enseñado entero, enseñado
    // sin lo nuevo de la página (parcial: para un zoom que mueve la página, un tirón) o perdido
    if (e.name === 'PipelineReporter' && e.ph === 'b' && e.pid === m0.pid) {
      const r = e.args?.frame_reporter;
      if (!r) continue;
      const f = p.secuencias.get(r.frame_sequence) || { estados: new Set(), cuenta: false, falta: false };
      f.estados.add(r.state);
      if (r.affects_smoothness) f.cuenta = true;
      if (r.has_missing_content || r.checkerboarded_needs_raster || r.checkerboarded_needs_record) f.falta = true;
      p.secuencias.set(r.frame_sequence, f);
    }
  }
  const segGesto = gestos.reduce((s, [a, b]) => s + (Math.min(b, m1.ts) - a), 0) / 1e6;
  const seg = { gesto: segGesto, reposo: (m1.ts - m0.ts) / 1e6 - segGesto };

  console.log(info.texto.split('\n').filter(l => !l.startsWith('Mozilla')).join('\n'));
  for (const [nombre, p] of Object.entries(partes)) {
    let enteros = 0, parciales = 0, perdidos = 0, sinCambio = 0, conHuecos = 0;
    for (const f of p.secuencias.values()) {
      if (f.falta) conHuecos += 1;
      if (f.estados.has('STATE_PRESENTED_ALL')) enteros += 1;
      else if (f.estados.has('STATE_PRESENTED_PARTIAL')) parciales += 1;
      else if (f.estados.has('STATE_DROPPED') && f.cuenta) perdidos += 1;
      else sinCambio += 1;
    }
    console.log(`\n${nombre === 'gesto' ? 'con el gesto en marcha' : 'en reposo (al afinar y en las pausas)'}: ${seg[nombre].toFixed(1)} s`);
    console.log(`   compositor: ${enteros} fotogramas enteros (${(enteros / seg[nombre]).toFixed(0)} por segundo) · ${parciales} parciales · ${perdidos} perdidos`
      + ` · ${sinCambio} sin cambio · con huecos sin pintar: ${conHuecos}`);
    console.log(`   raster: ${p.teselas} teselas, ${p.raster.toFixed(0)} ms · descodificar imágenes: ${p.descodificar.toFixed(0)} ms`);
    const total = Object.values(p.gasto).reduce((s, x) => s + x, 0);
    console.log(`   hilo principal ${total.toFixed(0)} ms: ${Object.keys(FASES).filter(f => p.gasto[f] > 0.5).map(f => `${f} ${p.gasto[f].toFixed(0)} ms/${p.cuenta[f]}`).join(' · ') || '—'}`);
    console.log(`   tareas de más de 50 ms en el hilo principal: ${p.largas.join(' ') || 'ninguna'}`);
  }
  const mpx = capasAlAcabar.reduce((s, c) => s + c.width * c.height, 0) / 1e6;
  console.log(`\n   capas que pintan: ${capasAlAcabar.length}, ${mpx.toFixed(1)} megapíxeles CSS: ${capasAlAcabar.map(c => `${c.width}×${c.height}`).join(' ')}`);
  if (errores.length) console.log(`   errores: ${errores.join(' | ')}`);
}

await navegador.close();
srv?.close();
