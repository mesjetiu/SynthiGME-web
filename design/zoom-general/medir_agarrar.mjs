#!/usr/bin/env node
// Con el panel ya vivo y todo pintado, ¿qué cuesta agarrar un mando, girarlo y soltarlo?
// De cada momento cuenta los azulejos que se vuelven a pintar (es lo que paga la tarjeta de un móvil, y no
// depende de la máquina en la que se mida), lo que suman, y lo que tarda en verse (Event Timing: del suceso
// al fotograma presentado). Es una medida, no una prueba: no falla.
// Sin tarjeta gráfica los ms solo valen para comparar antes y después en la misma máquina.
// TELON=1: con un zoom recién hecho, en cuanto sale el telón de las bandas (ui/vistaHibrida.js); TELON=piezas, con el
// telón aún puesto y el mueble ya en HTML, lo último antes de quitarlo. Al girar, también la mediana entre fotogramas.
// Uso:  [WEB=../../docs] [PANEL=panel-3] [QUE=perilla|vernier|deslizador|joystick] [DPR=3] [FRENO=4] [VECES=3] node design/zoom-general/medir_agarrar.mjs
import { abrir } from '../tutoriales/servir.mjs';

const { WEB = '../../src', PANEL = 'panel-3', QUE = 'perilla', DPR = '3', FRENO = '4', VECES = '3', TELON = '' } = process.env;
const CUAL = { perilla: '.knob:has(> .knob-inner)', vernier: '.knob--vernier', deslizador: '.output-channel__slider', joystick: '.panel7-joystick-pad' }[QUE];
const { page, ctx, errores, espera, parada, cerrar } = await abrir({ web: WEB, tactil: true, ancho: 764, alto: 324, dpr: Number(DPR),
  // Todo por la tarjeta (de mentira), como en un móvil: el HTML y el WebGL hacen cola en el mismo hilo, y los
  // azulejos son del ancho de la ventana y un cuarto de alto
  args: ['--ignore-gpu-blocklist', '--enable-gpu-rasterization', '--use-gl=angle', '--use-angle=swiftshader',
    '--enable-unsafe-swiftshader', '--disable-software-compositing-fallback'] });
if (process.env.CSS) await page.addStyleTag({ content: process.env.CSS });
await page.evaluate(() => document.querySelectorAll('.toast, .orientation-hint').forEach(e => e.remove()));
await page.evaluate((id) => window.__synthAnimateToPanel(id, 300), PANEL);
await espera(3000);
await parada();
await espera(3000);
const q = await page.evaluate(([id, cual]) => {
  const dentro = [...document.querySelectorAll(`#${id} ${cual}`)].map(e => e.getBoundingClientRect())
    .map(r => ({ x: r.left + r.width / 2, y: r.top + r.height / 2 })).filter(p => p.y > 40 && p.y < 300 && p.x > 60 && p.x < 700);
  return dentro[Math.floor(dentro.length / 2)] || null;
}, [PANEL, CUAL]);
if (!q) { console.log(`No hay ${QUE} a la vista en ${PANEL}`); await cerrar(); process.exit(2); }
await page.evaluate(() => {
  window.__sucesos = [];
  new PerformanceObserver(l => { for (const e of l.getEntries()) window.__sucesos.push({ que: e.name, dura: e.duration }); })
    .observe({ type: 'event', durationThreshold: 16 });
});
if (TELON) {
  // El dedo, en cuanto sale el telón de las bandas, tras volver a hacer el zoom desde la vista general
  await page.evaluate(() => window.__synthAnimateToPanel(null, 300));
  await espera(6000);
  await parada();
}
const cdp = await ctx.newCDPSession(page);
const dedos = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map((p, id) => ({ ...p, id })) });
const navegador = page.context().browser();
await cdp.send('Emulation.setCPUThrottlingRate', { rate: Number(FRENO) });

// Un dedo de verdad se levanta aunque la página esté parada: no se espera al acuse para soltar, o deja de ser un toque
/** Hace el gesto por partes, en una sola traza, y dice qué se ha pintado en cada una. */
async function mide(partes) {
  await navegador.startTracing(page, { categories: ['cc', 'benchmark', 'blink.user_timing', 'devtools.timeline', 'disabled-by-default-devtools.timeline'] });
  for (const [que, hacer] of [...partes, ['fin', () => {}]]) { await page.evaluate((m) => { performance.mark(`parte-${m}`); }, que); await hacer(); }
  await espera(100);
  const ev = JSON.parse((await navegador.stopTracing()).toString()).traceEvents;
  const cuando = (que) => ev.find(e => e.name === `parte-${que}`).ts;
  const nombres = [...partes.map(p => p[0]), 'fin'];
  for (let i = 0; i < partes.length; i++) {
    const [lo, hi] = [cuando(nombres[i]), cuando(nombres[i + 1])];
    const de = (nombre) => ev.filter(e => e.ph === 'X' && e.name === nombre && e.ts >= lo && e.ts < hi);
    const suma = (l) => String(Math.round(l.reduce((s, e) => s + (e.dur || 0), 0) / 1000)).padStart(5);
    const pinta = de('RasterTask');
    console.log(`  ${nombres[i].padEnd(11)} azulejos ${String(pinta.length).padStart(4)}   pintarlos ${suma(pinta)} ms   apuntar qué se pinta ${suma(de('Paint'))} ms`);
  }
}
/** Cómo está el mando y su panel. */
const como = () => page.evaluate(([id, q]) => {
  const e = window.__synthVistaHibrida.estado();
  const m = document.elementFromPoint(q.x, q.y)?.closest('[role=slider], .output-channel__slider, .panel7-joystick-pad');
  if (!m) return 'el mando, tapado por ' + (document.elementFromPoint(q.x, q.y)?.outerHTML || '').slice(0, 90);
  return `${e.telon ? 'con telón, ' : ''}${e.vivos.includes(id) ? 'panel vivo' : 'panel en el lienzo'}${e.porPintar.length ? ', por pintar' : ''}, valor ${m.value ?? m.getAttribute('aria-valuenow') ?? m.querySelector('.joystick-handle')?.style.cssText}`;
}, [PANEL, q]);

let enciende = '';
let entre = '';
/** Empieza a apuntar lo que pasa de un fotograma al siguiente, o acaba y lo resume en `entre`. */
const fotogramas = async (empieza) => {
  const l = await page.evaluate((empieza) => {
    if (!empieza) { const l = window.__entre; window.__entre = null; return l; }
    const mio = window.__entre = [];
    let antes = 0;
    requestAnimationFrame(function uno(t) { if (window.__entre !== mio) return; if (antes) mio.push(t - antes); antes = t; requestAnimationFrame(uno); });
    return null;
  }, empieza);
  if (l) entre = `${l.sort((a, b) => a - b)[l.length >> 1]?.toFixed(1)} ms de mediana, ${l[Math.floor(l.length * 0.95)]?.toFixed(1)} el 95 % (${l.length})`;
};
const cuando = [];
const dicho = (que) => page.evaluate((q) => {
  const d = window.__sucesos.filter(x => x.que === q).map(x => x.dura);
  return d.length ? `${Math.max(...d)} ms` : '< 16 ms';
}, que);
for (let v = 1; v <= Number(VECES); v++) {
  console.log(`${PANEL} · ${QUE} · vuelta ${v} (${await como()})`);
  if (TELON) await page.evaluate(([id, piezas]) => new Promise((si) => {
    const t = performance.now();
    window.__synthAnimateToPanel(id, 300);
    const inner = document.getElementById('viewportInner');
    (function mirar() {
      const ya = window.__synthVistaHibrida.estado().telon && (!piezas || !inner.classList.contains('solo-lienzo'));
      if (ya || performance.now() - t > 15000) si(); else requestAnimationFrame(mirar);
    })();
  }), [PANEL, TELON === 'piezas']);
  await mide([
    ['encenderlo', async () => { const baja = dedos('touchStart', [q]); await espera(60); await Promise.all([baja, dedos('touchEnd', [])]); await espera(TELON ? 340 : 800); if (TELON) enciende = await dicho('pointerup'); await page.evaluate(() => { window.__sucesos.length = 0; }); }],
    ['agarrarlo', async () => { if (TELON) cuando.push(await como()); await dedos('touchStart', [q]); await espera(150); }],
    ['girarlo', async () => { await fotogramas(true); for (let i = 1; i <= 20; i++) { await dedos('touchMove', [{ x: q.x, y: q.y - (v % 2 ? 1 : -1) * (18 + 2 * i) }]); await espera(33); } await fotogramas(false); await espera(200); }],
    ['soltarlo', async () => { await dedos('touchEnd', []); await espera(1000); }],
    ['apagarse', () => espera(6000)]
  ]);
  console.log(`  se ve: ${enciende ? `al encenderlo, ${enciende}; ` : ''}al agarrarlo, ${await dicho('pointerdown')}; al soltarlo, ${await dicho('pointerup')} (${await como()})`);
  console.log(`  entre fotogramas, al girarlo: ${entre}`);
  if (TELON) { console.log(`  al agarrarlo estaba: ${cuando.pop()}`); break; }
}
if (process.env.FOTO) await page.screenshot({ path: process.env.FOTO });
if (errores.length) console.log('Errores:', errores.slice(0, 4));
await cerrar();
