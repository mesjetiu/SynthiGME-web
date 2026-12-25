#!/usr/bin/env node
// Dónde se va el tiempo al ampliar con los dedos, tramo a tramo: desde el encaje
// (todo el Synthi a la vista), cruzando el aplanado, y ya cerca de un panel.
// Chromium como una tablet (1280×800, dpr 2, táctil, puntero grueso) con la CPU
// frenada (×4 por defecto), pellizcos de verdad (Input.synthesizePinchGesture) y
// una traza de Chromium: por tramo, los fotogramas y lo que gasta el hilo
// principal en cada fase del navegador (estilos, layout, pintura, commit) y los
// hilos de raster. No es un test; sirve src/.
//
// Ojo: sin tarjeta gráfica (Chromium sin cabeza pinta por software), el raster y
// la composición no valen como medida de una tablet; el hilo principal, sí.
//
// Uso:  node design/zoom-general/medir_pellizco.mjs [frenado=4]
//       VISTA=plana  …   la rejilla de paneles en plano, sin mueble
//       BUSQUEDA='?hibrida=0'  …   sin la vista híbrida (WebGL), lo de antes
//       TRAZA=fichero.json  …   guarda la traza entera (para chrome://tracing)
//       DETALLE=1  …   qué nodo invalida estilos, layout o pintura, y por qué
//       CSS_EXTRA='regla { … }'  …   prueba una regla de CSS sin tocar el código
//       EXPERIMENTO=imagen  …   el suelo: toda la vista general como UNA imagen
//                               (una captura a la resolución de la pantalla) y el
//                               contenido vivo sin pintar. Lo que costaría el zoom
//                               si la vista general fuera una textura, como en un juego.
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const WEB = path.join(RAIZ, process.env.WEB || 'src');
const FRENO = Number(process.argv[2] || 4);
const VISTA = process.env.VISTA || 'mueble';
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
const ctx = await navegador.newContext({
  viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, serviceWorkers: 'block'
});
await ctx.addInitScript((vista) => {
  localStorage.clear();
  localStorage.setItem('synthigme-telemetry-enabled', 'false'); localStorage.setItem('synthigme-encender-al-abrir', 'true'); localStorage.setItem('synthigme-invitacion-vista', 'true');
  localStorage.setItem('synthigme-language', 'es');
  localStorage.setItem('synthigme-modo-trabajo', 'zoom');
  localStorage.setItem('synthigme-vista-general', vista);
}, VISTA);
const page = await ctx.newPage();
const errores = [];
page.on('pageerror', e => errores.push(e.message));
await page.goto(`http://127.0.0.1:${srv.address().port}/index.html${process.env.BUSQUEDA || ''}`);
await page.waitForFunction(() => document.querySelectorAll('.panel').length >= 7, null, { timeout: 30000 });
await page.waitForTimeout(4000);
await page.evaluate(() => document.querySelectorAll('.toast, .orientation-hint, .splash, #splash').forEach(e => e.remove()));
const cdp = await ctx.newCDPSession(page);
if (process.env.CSS_EXTRA) await page.addStyleTag({ content: process.env.CSS_EXTRA });
if (process.env.EXPERIMENTO === 'imagen') {
  // Captura de lo que se ve (2560×1600 físicos) y, con ella, una imagen que ocupa en la
  // vista justo lo que ocupaba la pantalla; lo vivo deja de pintarse.
  const foto = (await page.screenshot({ type: 'png' })).toString('base64');
  await page.evaluate(async (b64) => {
    const inner = document.getElementById('viewportInner');
    const { scale, offsetX, offsetY } = window.__synthViewTransform;
    const img = new Image();
    img.src = `data:image/png;base64,${b64}`;
    await img.decode();
    Object.assign(img.style, { position: 'absolute', left: `${-offsetX / scale}px`, top: `${-offsetY / scale}px`,
      width: `${innerWidth / scale}px`, height: `${innerHeight / scale}px`, zIndex: 9999, pointerEvents: 'none' });
    for (const hijo of inner.children) hijo.style.contentVisibility = 'hidden';
    for (const pieza of inner.querySelectorAll('.mueble-pieza, .mueble-luz')) pieza.style.display = 'none';
    inner.appendChild(img);
  }, foto);
  await page.waitForTimeout(1000);
}

const pagina = await page.evaluate(() => ({
  nodos: document.querySelectorAll('*').length,
  nodosVista: document.querySelectorAll('#viewportInner *').length,
  grueso: matchMedia('(pointer: coarse)').matches,
  vista: document.body.className,
  lejos: document.getElementById('viewportInner').classList.contains('is-low-zoom'),
  escala: window.__synthNavState.scale,
  encaje: window.__synthNavState.escalaDeAjuste()
}));

// Las capas que maneja el compositor (cuántas y cuánta memoria de textura piden)
await cdp.send('LayerTree.enable');
let capas = [];
cdp.on('LayerTree.layerTreeDidChange', ({ layers }) => { if (layers) capas = layers; });
const resumenCapas = () => {
  const conDibujo = capas.filter(c => c.drawsContent);
  const mpx = conDibujo.reduce((s, c) => s + c.width * c.height, 0) / 1e6;
  return { total: capas.length, conDibujo: conDibujo.length, megapixelesCss: Number(mpx.toFixed(1)) };
};

await cdp.send('Emulation.setCPUThrottlingRate', { rate: FRENO });

// Cada fotograma de la página, con su tramo
await page.evaluate(() => {
  const f = window.__fotogramas = [];
  window.__tramo = 'reposo';
  let antes = performance.now();
  const paso = (ahora) => {
    f.push({ dt: ahora - antes, tramo: window.__tramo, escala: window.__synthNavState.scale });
    antes = ahora;
    if (!window.__pararFotogramas) requestAnimationFrame(paso);
  };
  requestAnimationFrame(paso);
});

const trozos = [];
cdp.on('Tracing.dataCollected', ({ value }) => trozos.push(...value));
await cdp.send('Tracing.start', {
  transferMode: 'ReportEvents',
  traceConfig: { includedCategories: ['devtools.timeline', 'disabled-by-default-devtools.timeline', 'cc', 'blink.user_timing',
    // DETALLE=1: además, qué nodo y por qué invalida estilos, layout o pintura (traza mucho mayor)
    ...(process.env.DETALLE ? ['disabled-by-default-devtools.timeline.invalidationTracking', 'disabled-by-default-devtools.timeline.stack'] : [])] }
});

const marcar = (nombre) => page.evaluate((n) => { window.__tramo = n; performance.mark(`tramo:${n}`); }, nombre);
const escala = () => page.evaluate(() => window.__synthNavState.scale / window.__synthNavState.escalaDeAjuste());
// Dos dedos de verdad (touchStart / touchMove / touchEnd), a 60 por segundo: se separan
// (o se juntan) en horizontal alrededor del punto, de forma que la distancia entre ellos
// se multiplica por `factor` en `ms` milisegundos.
const pellizco = async (x, y, factor, ms = 1200) => {
  const d0 = factor >= 1 ? 240 : 240 / factor > 1100 ? 1100 : 240 / factor;
  const d1 = d0 * factor;
  const dedos = (d) => [{ x: x - d / 2, y, id: 0 }, { x: x + d / 2, y, id: 1 }];
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: dedos(d0) });
  const pasos = Math.round(ms / 16.7);
  const t0 = Date.now();
  for (let i = 1; i <= pasos; i++) {
    const d = d0 * Math.pow(d1 / d0, i / pasos); // exponencial: velocidad de zoom constante
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: dedos(d) });
    const espera = t0 + i * 16.7 - Date.now();
    if (espera > 0) await new Promise(r => setTimeout(r, espera));
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
};

// El punto de los pellizcos: sobre el panel 3 (osciladores, en el armario), que no se
// mueve con el aplanado
const punto = await page.evaluate(() => {
  const r = document.getElementById('panel-3').getBoundingClientRect();
  return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) };
});
punto.x = Math.min(Math.max(punto.x, 560), 720); // que quepan los dos dedos al juntarlos y separarlos
const tramos = [];
const tramo = async (nombre, factor, { x = punto.x, y = punto.y } = {}) => {
  const antes = await escala();
  await marcar(nombre);
  await pellizco(x, y, factor);
  await marcar(`${nombre}:soltado`);
  await page.waitForTimeout(1500); // lo que pase al soltar (modo nítido, vista lejana) va aparte
  await marcar('reposo');
  tramos.push({ nombre, de: antes, a: await escala(), capas: resumenCapas(),
    lejos: await page.evaluate(() => document.getElementById('viewportInner').classList.contains('is-low-zoom')) });
  await page.waitForTimeout(300);
};

await page.waitForTimeout(500);
const capasAlEmpezar = resumenCapas();
await tramo('1-desde-el-encaje', 1.25);     // todo a la vista, aún en perspectiva
await tramo('2-cruza-el-aplanado', 1.5);    // pasa el umbral: el mueble se aplana
await tramo('3-ya-ampliado', 1.6);          // cerca de un panel
await tramo('4-muy-cerca', 1.6);
await tramo('5-alejar-al-encaje', 0.22);    // de vuelta, todo de un gesto

// A qué elemento pertenece cada capa (las de la traza llevan el mismo número)
const nombreCapa = new Map();
const todasLasCapas = [];
await cdp.send('DOM.enable');
for (const c of capas) {
  let nombre = '';
  if (c.backendNodeId) {
    try {
      const { node } = await cdp.send('DOM.describeNode', { backendNodeId: c.backendNodeId });
      const at = node.attributes || [];
      const atr = (n) => { const i = at.indexOf(n); return i >= 0 ? at[i + 1] : ''; };
      nombre = `${node.localName || node.nodeName}${atr('id') ? `#${atr('id')}` : ''}${atr('class') ? `.${atr('class').trim().split(/\s+/).slice(0, 2).join('.')}` : ''}`;
    } catch { /* nodo ya desaparecido */ }
  }
  const id = Number(c.layerId);
  nombreCapa.set(id, `${nombre || '?'}[${c.width}×${c.height}]`);
  todasLasCapas.push({ id, nombre, ancho: c.width, alto: c.height, dibuja: c.drawsContent });
}
await cdp.send('Tracing.end');
await new Promise(r => cdp.once('Tracing.tracingComplete', r));
const fotogramas = await page.evaluate(() => { window.__pararFotogramas = true; return window.__fotogramas; });
await navegador.close();
srv.close();
if (process.env.TRAZA) await writeFile(process.env.TRAZA, JSON.stringify(trozos));

// ── La traza: hilo principal de la página e hilos de raster, por tramo ──
const nombresHilo = new Map();
for (const e of trozos) if (e.ph === 'M' && e.name === 'thread_name') nombresHilo.set(`${e.pid}:${e.tid}`, e.args.name);
const marcas = trozos.filter(e => e.cat?.includes('blink.user_timing') && e.name?.startsWith('tramo:'))
  .sort((a, b) => a.ts - b.ts);
const pidPagina = marcas[0]?.pid;
const tramoDe = (ts) => {
  let n = 'antes';
  for (const m of marcas) { if (m.ts <= ts) n = m.name.slice(6); else break; }
  return n;
};
const FASES = {
  'entrada (eventos)': ['EventDispatch'],
  'JS de fotograma': ['FireAnimationFrame'],
  estilos: ['UpdateLayoutTree', 'RecalculateStyles'],
  layout: ['Layout'],
  'pre-pintura': ['PrePaint', 'UpdateLayerTree'],
  pintura: ['Paint'],
  capas: ['Layerize', 'UpdateLayer', 'CompositeLayers'],
  commit: ['Commit'],
};
const deFase = new Map(Object.entries(FASES).flatMap(([f, ns]) => ns.map(n => [n, f])));
const gasto = {};      // tramo → fase → ms
const cuenta = {};     // tramo → fase → veces
const raster = {};     // tramo → ms en hilos de raster
const rasterPorCapa = {}; // tramo → capa → { n, ms }
const largas = {};     // tramo → tareas de más de 50 ms en el hilo principal
for (const e of trozos) {
  if (e.ph !== 'X' || e.pid !== pidPagina) continue;
  const hilo = nombresHilo.get(`${e.pid}:${e.tid}`) || '';
  const t = tramoDe(e.ts);
  const ms = (e.dur || 0) / 1000;
  if (hilo === 'CrRendererMain') {
    const fase = deFase.get(e.name);
    if (fase) {
      (gasto[t] ??= {})[fase] = (gasto[t][fase] || 0) + ms;
      (cuenta[t] ??= {})[fase] = (cuenta[t][fase] || 0) + 1;
    }
    if (e.name === 'RunTask' && ms > 50) (largas[t] ??= []).push(Math.round(ms));
  }
}
// El raster corre en hilos de trabajo (su nombre cambia con la versión): se cuenta por tarea
const teselas = {};    // tramo → nº de teselas rasterizadas
for (const e of trozos) {
  if (e.ph !== 'X' || e.name !== 'RasterTask') continue;
  const t = tramoDe(e.ts);
  raster[t] = (raster[t] || 0) + (e.dur || 0) / 1000;
  teselas[t] = (teselas[t] || 0) + 1;
  const capa = e.args?.tileData?.layerId;
  if (capa != null) {
    const c = ((rasterPorCapa[t] ??= {})[capa] ??= { n: 0, ms: 0 });
    c.n += 1; c.ms += (e.dur || 0) / 1000;
  }
}

const resumen = (xs) => {
  if (!xs.length) return 'sin fotogramas';
  const o = [...xs].sort((a, b) => a - b);
  const media = xs.reduce((s, x) => s + x, 0) / xs.length;
  const p95 = o[Math.min(o.length - 1, Math.floor(o.length * 0.95))];
  return `${String(xs.length).padStart(3)} fotogramas, media ${media.toFixed(0).padStart(3)} ms (${(1000 / media).toFixed(0).padStart(2)} fps), p95 ${p95.toFixed(0).padStart(3)}, peor ${o.at(-1).toFixed(0).padStart(4)} ms`;
};
console.log(`CPU ×${FRENO}, 1280×800 dpr 2, táctil · vista ${VISTA} · ${pagina.nodos} nodos (${pagina.nodosVista} en la vista) · puntero grueso: ${pagina.grueso} · vista lejana al empezar: ${pagina.lejos}`);
console.log(`escala de encaje ${pagina.encaje.toFixed(3)} · capas al empezar: ${JSON.stringify(capasAlEmpezar)}`);
for (const t of tramos) {
  for (const sufijo of ['', ':soltado']) {
    const n = t.nombre + sufijo;
    const fs = fotogramas.filter(f => f.tramo === n).map(f => f.dt);
    const g = gasto[n] || {};
    const total = Object.values(g).reduce((s, x) => s + x, 0);
    const porFase = Object.keys(FASES).filter(f => g[f] > 0.5)
      .map(f => `${f} ${g[f].toFixed(0)} ms/${cuenta[n][f]}`).join(' · ');
    console.log(`\n${sufijo ? '   al soltar' : `${t.nombre}  (×${t.de.toFixed(2)} → ×${t.a.toFixed(2)} del encaje)`}`);
    console.log(`   ${resumen(fs)}`);
    console.log(`   hilo principal ${total.toFixed(0)} ms: ${porFase || '—'}`);
    const porCapa = Object.entries(rasterPorCapa[n] || {}).sort((x, y) => y[1].ms - x[1].ms).slice(0, 5)
      .map(([c, v]) => `${nombreCapa.get(Number(c)) || `capa ${c}`} ${v.n}/${v.ms.toFixed(0)} ms`).join(' · ');
    console.log(`   raster ${(raster[n] || 0).toFixed(0)} ms en ${teselas[n] || 0} teselas${porCapa ? `: ${porCapa}` : ''}`);
    console.log(`   tareas >50 ms en el hilo principal: ${(largas[n] || []).join(' ') || 'ninguna'}`);
    if (sufijo) console.log(`   capas: ${JSON.stringify(t.capas)} · vista lejana: ${t.lejos}`);
  }
}
if (process.env.DETALLE) {
  // Quién invalida: por tramo, los nodos y motivos más repetidos
  const quien = {};
  for (const e of trozos) {
    if (!/InvalidationTracking$/.test(e.name || '')) continue;
    const d = e.args?.data || {};
    const pila = (d.stackTrace || []).slice(0, 2).map(f => `${f.functionName || '?'}@${(f.url || '').split('/').pop()}:${f.lineNumber}`).join(' < ');
    const k = `${e.name.replace('InvalidationTracking', '')} · ${d.nodeName || '?'} · ${d.reason || d.invalidationSet || d.changedClass || d.changedAttribute || ''} ${pila ? `· ${pila}` : ''}`;
    const t = tramoDe(e.ts);
    (quien[t] ??= {})[k] = (quien[t][k] || 0) + 1;
  }
  for (const [t, ks] of Object.entries(quien)) {
    if (t === 'antes' || t === 'reposo') continue;
    console.log(`\ninvalidaciones en ${t}:`);
    // Lo más repetido de cada clase (el layout de los rótulos SVG lo taparía todo)
    for (const clase of ['StyleRecalc', 'StyleInvalidator', 'Layout', 'Paint', 'ScrollInvalidation']) {
      const suyas = Object.entries(ks).filter(([k]) => k.startsWith(`${clase} ·`)).sort((x, y) => y[1] - x[1]);
      for (const [k, n] of suyas.slice(0, 6)) console.log(`   ${String(n).padStart(5)}  ${k}`);
    }
  }
}
console.log('\ncapas al acabar:');
for (const c of todasLasCapas.filter(c => c.dibuja).sort((x, y) => y.ancho * y.alto - x.ancho * x.alto)) {
  console.log(`   ${String(c.id).padStart(3)}  ${String(c.ancho).padStart(5)}×${String(c.alto).padEnd(5)} ${c.nombre}`);
}
if (errores.length) console.log('\nerrores:', errores);
