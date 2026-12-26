#!/usr/bin/env node
// El tirón al empezar a arrastrar la vista con un dedo (ESTUDIO.md, «El tirón del
// arranque»): de cerca y parada, con sus paneles vivos, se arrastra; y se mira en qué
// fotograma del gesto cae el peor (lo que dice el contador) y qué trabajo hay en él,
// hilo por hilo: el principal, el que compone, los que pintan los trozos y la tarjeta.
// Sin tarjeta gráfica aquí, el WebGL lo pinta la CPU, y leerlo de vuelta taparía lo
// demás: a la página se le dice que la densidad es 0,5 para que su lienzo sea pequeño,
// mientras el HTML se pinta a la de verdad. Los fotogramas por segundo no valen; sirve
// para saber qué trabajo hay y comparar dos maneras de hacerlo en la misma máquina.
// Uso:  node design/zoom-general/medir_arrastre.mjs [frenado=4] [vueltas=2]
//       PAUSAS=300,450,700,1100,2500  …  lo que se espera tras soltar, gesto a gesto (ms)
//       WEB=docs  …                 lo compilado
//       RAIZ_WEB=/otra/src  …       otra copia de la web, para comparar dos versiones
//       DPR=3  VECES=2  …           densidad de la pantalla y cuánto se amplía
//       DESDE=.knob  …             empezar cada arrastre en uno de estos, si hay a la vista
//       PELLIZCO=1.6  …            en vez de arrastrar, ampliar con dos dedos ×1,6 y reducir otro tanto
//       CALIDAD=1  …                en modo calidad, como un móvil con tarjeta
//       MANDO=toca | mueve  …       antes de cada arrastre, con todo en reposo, encender una perilla
//                                   de un toque (y girarla); la pausa cuenta desde que se suelta
//       PANEL=panel-3  …            sobre qué panel se amplía (sin esto, donde caiga)
//       CSS='…'  …                  reglas de más, para probar una idea sin tocar el código
//       MINIMAPA=siempre|movimiento|no  …   la opción del minimapa
//       DETALLE=1  …                tarea por tarea
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const WEB = process.env.RAIZ_WEB || path.join(RAIZ, process.env.WEB || 'src');
const FRENO = Number(process.argv[2] || 4);
const PAUSAS = (process.env.PAUSAS || '300,450,700,1100,2500').split(',').map(Number);
const GESTOS = PAUSAS.length * Number(process.argv[3] || 2);
const DPR = Number(process.env.DPR || 3);
const PELLIZCO = Number(process.env.PELLIZCO || 0);
const VECES = Number(process.env.VECES || 2);
const MANDO = process.env.MANDO || '';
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
// TARJETA=1: todo por la tarjeta (de mentira, SwiftShader), como en un móvil: los trozos del
// HTML y el WebGL hacen cola en el mismo hilo
const TARJETA = process.env.TARJETA === '1';
const navegador = await chromium.launch(TARJETA ? { args: ['--ignore-gpu-blocklist', '--enable-gpu-rasterization',
  '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-software-compositing-fallback'] } : {});
const ctx = await navegador.newContext({
  viewport: { width: 764, height: 324 }, deviceScaleFactor: DPR, hasTouch: true, isMobile: true, serviceWorkers: 'block'
});
// Sin tarjeta gráfica la aplicación se pone en modo rendimiento; un móvil va en calidad
if (process.env.CALIDAD) await ctx.addInitScript(() => localStorage.setItem('synthigme-efectos-forzados', 'quality'));
if (process.env.MINIMAPA) await ctx.addInitScript((v) => localStorage.setItem('synthigme-minimapa', v), process.env.MINIMAPA);
await ctx.addInitScript(() => {
  localStorage.setItem('synthigme-telemetry-enabled', 'false'); localStorage.setItem('synthigme-encender-al-abrir', 'true'); localStorage.setItem('synthigme-invitacion-vista', 'true');
  localStorage.setItem('synthigme-language', 'es');
  localStorage.setItem('synthigme-modo-trabajo', 'zoom');
  // Con la página parada más de medio segundo tras el toque, se abre el menú de la pulsación
  // larga: se cuenta y se quita, para que los gestos siguientes valgan
  window.__menus = 0;
  new MutationObserver((l) => { for (const m of l) for (const n of m.addedNodes) if (n.classList?.contains('pip-context-menu')) { window.__menus++; n.remove(); } })
    .observe(document, { childList: true, subtree: true });
  // Chromium tiene aquí un ratón parado en la esquina: si al mover la vista le pasa un mando por
  // debajo, sale su cartelito y se vuelve a pintar todo. Un móvil no lo tiene
  for (const t of ['pointerover', 'pointerenter', 'pointermove', 'mouseover', 'mouseenter', 'mousemove']) {
    window.addEventListener(t, e => { if (e.pointerType !== 'touch' && !e.clientX && !e.clientY) e.stopImmediatePropagation(); }, true);
  }
  // Cuándo toca el dedo, y en cada fotograma, dónde está la vista
  const R = window.__reg = { toque: 0, primero: 0, fin: 0, t: [], antes: '' };
  window.addEventListener('touchstart', e => { Object.assign(R, { toque: e.timeStamp, movido: 0, primero: 0, fin: 0, t: R.t.slice(-200), antes: window.__synthViewTransform?.offsetX }); }, true);
  window.addEventListener('touchmove', e => { R.movido ||= e.timeStamp; }, true);
  window.addEventListener('touchend', e => { R.fin = e.timeStamp; }, true);
  requestAnimationFrame(function f(t) {
    requestAnimationFrame(f);
    R.t.push(t);
    if (!R.primero && R.movido && window.__synthViewTransform?.offsetX !== R.antes) R.primero = t;
  });
  Object.defineProperty(window, 'devicePixelRatio', { get: () => 0.5, configurable: true });
});
const page = await ctx.newPage();
await page.goto(`http://127.0.0.1:${srv.address().port}/index.html?contador=1${process.env.EXTRA || ''}`);
const parada = () => page.waitForFunction(() => {
  const e = window.__synthVistaHibrida?.estado();
  return e?.fondosListos && e.alDia === 11 && !e.borradores && !e.moviendo && !e.enseñando;
}, null, { timeout: 60000 });
await parada();
await page.evaluate(() => document.querySelectorAll('.toast, .orientation-hint, .splash, #splash').forEach(e => e.remove()));
if (process.env.CSS) await page.addStyleTag({ content: process.env.CSS });
const cdp = await ctx.newCDPSession(page);
const espera = (ms) => new Promise(r => setTimeout(r, ms));
const dedos = (tipo, pts) => cdp.send('Input.dispatchTouchEvent', { type: tipo, touchPoints: pts.map((p, id) => ({ ...p, id })) });
async function mover(desde, hasta, ms) {
  dedos('touchStart', desde);
  const n = Math.round(ms / 16.7);
  const t0 = Date.now();
  for (let i = 1; i <= n; i++) {
    // Sin esperar respuesta: un dedo de verdad no la espera
    dedos('touchMove', desde.map((p, k) => ({ x: p.x + (hasta[k].x - p.x) * i / n, y: p.y + (hasta[k].y - p.y) * i / n })));
    const falta = t0 + i * 16.7 - Date.now();
    if (falta > 0) await espera(falta);
  }
  await dedos('touchEnd', []);
}
const Y = 190;
if (process.env.PANEL) {
  await page.evaluate((p) => window.__synthAnimateToPanel(p, 200), process.env.PANEL);
  await espera(900);
  await parada();
}
for (let k = 0; k < 4; k++) {
  const ya = await page.evaluate(() => window.__synthNavState.scale / window.__synthNavState.escalaDeAjuste());
  const d = 90 * VECES / ya;
  if (d < 99) break;
  await mover([{ x: 355, y: Y }, { x: 445, y: Y }], [{ x: 400 - d / 2, y: Y }, { x: 400 + d / 2, y: Y }], 500);
  await espera(600);
  await parada();
}
await espera(2500);
await cdp.send('Emulation.setCPUThrottlingRate', { rate: FRENO });
await espera(1500);

const trozos = [];
cdp.on('Tracing.dataCollected', ({ value }) => trozos.push(...value));
await cdp.send('Tracing.start', { transferMode: 'ReportEvents', traceConfig: { recordMode: 'recordAsMuchAsPossible', includedCategories: [
  '__metadata', 'toplevel', 'devtools.timeline', 'blink.user_timing', 'cc', 'gpu', 'viz', 'disabled-by-default-devtools.timeline'] } });
const vivos = [];
const historia = [];
/** Enciende una perilla de un toque y, si se pide, la gira: los dedos que dio Carlos al hallarlo. */
async function usarMando(i) {
  const p = await page.evaluate(() => {
    const l = [...document.querySelectorAll('#viewportInner .knob:has(> .knob-inner)')].map(e => [e, e.getBoundingClientRect()])
      .map(([e, r]) => ({ e, x: r.left + r.width / 2, y: r.top + r.height / 2 }))
      .filter(q => q.y > 60 && q.y < 250 && q.x > 60 && q.x < 700 && q.e.contains(document.elementFromPoint(q.x, q.y)));
    // La más lejos de donde empieza el arrastre
    l.sort((a, b) => Math.abs(b.x - 400) - Math.abs(a.x - 400));
    return l[0] && { x: l[0].x, y: l[0].y };
  });
  if (!p) throw new Error('no hay ninguna perilla a la vista');
  await dedos('touchStart', [p]);
  await espera(60);
  await dedos('touchEnd', []);
  if (MANDO !== 'mueve') return;
  await espera(350);
  await mover([p], [{ x: p.x, y: p.y + (i % 2 ? 40 : -40) }], 350);
}
let menus = 0;
let x = await page.evaluate(() => window.__synthViewTransform.offsetX);
console.log(await page.evaluate(() => `×${(window.__synthNavState.scale / window.__synthNavState.escalaDeAjuste()).toFixed(2)}, vivos: ${window.__synthVistaHibrida.estado().vivos.join(' ')}`));
for (let i = 0; i < GESTOS; i++) {
  if (MANDO) {
    await espera(2000);
    await parada();
    await usarMando(i);
    await espera(PAUSAS[i % PAUSAS.length]);
  }
  vivos.push(await page.evaluate((m) => {
    performance.mark(`tramo:${m}`);
    return window.__synthVistaHibrida.estado().vivos.length;
  }, i));
  const s = i % 2 ? 1 : -1;
  const de = process.env.DESDE ? await page.evaluate(({ sel, s }) => {
    const l = [...document.querySelectorAll(`#viewportInner ${sel}`)].map(e => [e, e.getBoundingClientRect()])
      .map(([e, r]) => ({ e, x: r.left + r.width / 2, y: r.top + r.height / 2 }))
      .filter(p => p.y > 60 && p.y < 270 && (s > 0 ? p.x > 60 && p.x < 560 : p.x > 200 && p.x < 700) && p.e.contains(document.elementFromPoint(p.x, p.y)));
    const p = l[Math.floor(l.length / 2)];
    return p && { x: p.x, y: p.y };
  }, { sel: process.env.DESDE, s }) : { x: 400 - s * 70, y: Y };
  if (!de) throw new Error(`no hay ningún ${process.env.DESDE} a la vista`);
  if (PELLIZCO) {
    const d = (i % 2 ? PELLIZCO : 1) * 110;
    const h = (i % 2 ? 1 : PELLIZCO) * 110;
    // Descentrado: así el desplazamiento también cambia, que es lo que se mira
    await mover([{ x: 300 - d / 2, y: Y }, { x: 300 + d / 2, y: Y }], [{ x: 300 - h / 2, y: Y }, { x: 300 + h / 2, y: Y }], 600);
  } else await mover([de], [{ x: de.x + s * 140, y: de.y + s * 25 }], 700);
  // El contador da el gesto por acabado a los 140 ms
  await espera(MANDO ? 300 : PAUSAS[(i + 1) % PAUSAS.length]);
  // Si la página está parada, el final del gesto llega tarde
  await page.waitForFunction((x0) => window.__reg.fin && Math.abs(window.__synthViewTransform.offsetX - x0) > 40, x, { timeout: 15000 })
    .catch(async () => {
      const que = await page.evaluate((x0) => ({ x0, x: window.__synthViewTransform.offsetX, fin: window.__reg.fin, menus: window.__menus, v: window.__synthVistaHibrida.estado() }), x);
      throw new Error(`el arrastre ${i + 1} no ha movido la vista: ${JSON.stringify(que)}`);
    });
  const visto = await page.evaluate(() => ({
    h: window.__synthContador.historia, reg: window.__reg, x: window.__synthViewTransform.offsetX, menus: window.__menus
  }));
  menus = visto.menus;
  x = visto.x;
  const { movido, primero, fin, t } = visto.reg;
  // Con el fotograma de antes del toque y el de después de soltar: si el gesto entero cae en un parón, es ese
  const i0 = Math.max(0, t.findLastIndex(v => v <= movido));
  const i1 = t.findIndex(v => v >= fin);
  const enMedio = t.slice(i0, i1 < 0 ? undefined : i1 + 1);
  const huecos = enMedio.slice(1).map((v, k) => v - enMedio[k]);
  historia.push({ reaccion: primero ? primero - movido : NaN, peor: Math.max(...huecos), largos: huecos.filter(v => v > 25).length, n: huecos.length });
}
const copia = await page.evaluate(() => window.__synthContador.texto());
await cdp.send('Tracing.end');
await new Promise(r => cdp.once('Tracing.tracingComplete', r));
await navegador.close();
srv.close();

const marcas = trozos.filter(e => e.cat?.includes('blink.user_timing') && e.name?.startsWith('tramo:')).sort((a, b) => a.ts - b.ts);
const { pid, tid } = marcas[0];
const hilos = new Map(trozos.filter(e => e.name === 'thread_name').map(e => [`${e.pid} ${e.tid}`, e.args.name]));
const deX = trozos.filter(e => e.ph === 'X' && e.dur).sort((a, b) => a.ts - b.ts);
const principal = deX.filter(e => e.pid === pid && e.tid === tid);
const suma = (l) => l.reduce((s, e) => s + e.dur, 0) / 1000;
const ms = (v) => v.toFixed(0).padStart(4);
const media = [];
console.log('\nCada arrastre, en ms. Lo que había a medias al empezar, y el trabajo de los primeros 150 ms.');
console.log('Reacción: del primer movimiento del dedo al primero de la vista.');
console.log(' pausa vivos | reacción  peor  largos | antes: trozos tarjeta | 0-150: principal mayor-tarea trozos tarjeta | 150-650: principal trozos');
for (let i = 0; i < GESTOS; i++) {
  // Con la máquina muy cargada el navegador pierde trozos de la traza: se dice, y no se inventa
  const marca = marcas.find(m => m.name === `tramo:${i}`);
  if (!marca) {
    console.log(`${ms(PAUSAS[i % PAUSAS.length])}       | sin medida: la traza ha perdido este arrastre`);
    process.exitCode = 1;
    continue;
  }
  const ini = marca.ts;
  const g = historia[i];
  const pausa = i || MANDO ? PAUSAS[i % PAUSAS.length] : 0;
  const cero = principal.find(e => e.ts > ini && e.name === 'EventDispatch' && e.args?.data?.type === 'touchmove')?.ts ?? ini;
  const en = (a, b) => (e) => e.ts >= cero + a * 1000 && e.ts < cero + b * 1000;
  const tareas = principal.filter(e => e.name === 'ThreadControllerImpl::RunTask');
  // Leer el WebGL de vuelta no pasa con tarjeta gráfica: fuera de la cuenta
  const lecturas = principal.filter(e => e.name === 'GLES2::ReadPixels');
  const limpio = (t) => t.dur - lecturas.filter(e => e.ts >= t.ts && e.ts < t.ts + t.dur).reduce((s, e) => s + e.dur, 0);
  const trabajo = (a, b) => {
    const r = deX.filter(en(a, b));
    const t = tareas.filter(en(a, b)).map(x => limpio(x) / 1000);
    return {
      principal: t.reduce((s, v) => s + v, 0), mayor: Math.max(0, ...t),
      trozos: suma(r.filter(e => e.name === 'RasterTask')),
      tarjeta: suma(r.filter(e => hilos.get(`${e.pid} ${e.tid}`) === 'CrGpuMain' && e.name === 'ThreadControllerImpl::RunTask'))
    };
  };
  const [a, b, c] = [trabajo(-250, 0), trabajo(-5, 150), trabajo(150, 650)];
  console.log(`${ms(pausa)}${ms(vivos[i])}   |     ${ms(g.reaccion)}  ${ms(g.peor)}  ${ms(g.largos)}/${g.n} | ${ms(a.trozos)}${ms(a.tarjeta)} | ${ms(b.principal)}${ms(b.mayor)}${ms(b.trozos)}${ms(b.tarjeta)} | ${ms(c.principal)}${ms(c.trozos)}`);
  if (process.env.DETALLE) {
    for (const t of tareas.filter(en(-150, 700)).filter(t => limpio(t) > 12000)) {
      const por = {};
      for (const e of principal) {
        if (e === t || e.ts < t.ts || e.ts + e.dur > t.ts + t.dur || e.dur < 2000 || /RunTask|Thread|Sequence|SimpleWatcher|Command|WaitFor|GLES2/.test(e.name)) continue;
        const d = e.args?.data;
        const n = d?.type ? `${e.name}:${d.type}` : d?.functionName ? `${d.functionName}@${d.url?.split('/').pop()}:${d.lineNumber}` : e.name;
        por[n] = (por[n] || 0) + e.dur / 1000;
      }
      console.log(`        +${((t.ts - cero) / 1000).toFixed(0)}: ${(limpio(t) / 1000).toFixed(0)} · ${Object.entries(por).sort((x, y) => y[1] - x[1]).slice(0, 7).map(([k, v]) => `${k} ${v.toFixed(0)}`).join(' · ')}`);
    }
  }
  media.push({ pausa, ...g, antes: a.tarjeta + a.trozos });
}
if (menus) console.log(`\nMenús de pulsación larga abiertos por los parones: ${menus}`);
const mediana = (l) => [...l].sort((a, b) => a - b)[l.length >> 1];
console.log('\nMedianas y máximos, por pausa:');
for (const p of [...new Set(media.map(g => g.pausa))]) {
  const de = media.filter(g => g.pausa === p);
  const dos = (k) => `${ms(mediana(de.map(g => g[k])))} /${ms(Math.max(...de.map(g => g[k])))}`;
  console.log(`   ${String(p).padStart(5)} ms: reacción ${dos('reaccion')} · peor ${dos('peor')} · largos ${dos('largos')}`);
}
if (process.env.TRAZA) await (await import('node:fs/promises')).writeFile(process.env.TRAZA, JSON.stringify({ traceEvents: trozos }));
if (process.env.COPIA) console.log(`\n${copia}`);
