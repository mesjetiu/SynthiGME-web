#!/usr/bin/env node
// Los mandos al tacto en la vista general del modo zoom (utils/mandosAlTacto.js;
// ESTUDIO.md, «Encender antes de mover»), en un Chromium como el móvil apaisado y con
// dedos de verdad. Para una perilla, un deslizador y un joystick:
//   - arrastrar desde él, apagado, mueve la vista y no su valor (ni ensucia su panel);
//   - un toque lo enciende y no cambia su valor; a los 5 s se apaga;
//   - encendido, arrastrar desde él lo mueve, y la vista no;
//   - encendido uno, arrastrar desde otro mueve la vista y lo apaga.
// Pines, interruptores y botones: un toque, lo de siempre; arrastrar, la vista.
// El candado: sin desplazar ni ampliar, al primer toque, y dos mandos a la vez.
// Y lo que no cambia: el ratón, una ventana flotante y el modo Ventanas.
// No es un test; sirve src/ (WEB=docs, lo compilado).
// Uso:  node design/zoom-general/probar_mandos.mjs
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const WEB = path.join(RAIZ, process.env.WEB || 'src');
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
let fallos = 0;
const ok = (cond, msg) => { console.log(`${cond ? 'bien' : 'MAL '}  ${msg}`); if (!cond) fallos++; };
const espera = (ms) => new Promise(r => setTimeout(r, ms));

async function abrir(modo) {
  const ctx = await navegador.newContext({
    viewport: { width: 764, height: 324 }, deviceScaleFactor: 1, hasTouch: true, isMobile: true, serviceWorkers: 'block'
  });
  await ctx.addInitScript((m) => {
    localStorage.clear();
    localStorage.setItem('synthigme-telemetry-enabled', 'false'); localStorage.setItem('synthigme-encender-al-abrir', 'true'); localStorage.setItem('synthigme-invitacion-vista', 'true');
    localStorage.setItem('synthigme-language', 'es');
    localStorage.setItem('synthigme-modo-trabajo', m);
  }, modo);
  const page = await ctx.newPage();
  const errores = [];
  page.on('pageerror', e => errores.push(e.message));
  await page.goto(`http://127.0.0.1:${srv.address().port}/index.html`);
  await page.waitForFunction(() => document.querySelectorAll('.panel').length >= 7, null, { timeout: 30000 });
  await page.evaluate(() => document.querySelectorAll('.toast, .orientation-hint, .splash, #splash').forEach(e => e.remove()));
  const cdp = await ctx.newCDPSession(page);
  return { ctx, page, errores, cdp };
}
const { ctx, page, errores, cdp } = await abrir('zoom');
const lista = () => page.waitForFunction(() => {
  const e = window.__synthVistaHibrida?.estado();
  return e && !e.moviendo && !e.enseñando && e.fondosListos && e.alDia === 11 && !e.borradores;
}, null, { timeout: 60000 });
await lista();
await espera(1200);

const dedos = (tipo, pts) => cdp.send('Input.dispatchTouchEvent', { type: tipo, touchPoints: pts.map((p, id) => ({ ...p, id })) });
async function tocar(p, ms = 60) { await dedos('touchStart', [p]); await espera(ms); await dedos('touchEnd', []); await espera(80); }
async function arrastrar(pts, dx, dy, { pasos = 12, mirar = null } = {}) {
  await dedos('touchStart', pts);
  await espera(30);
  for (let i = 1; i <= pasos; i++) { await dedos('touchMove', pts.map(p => ({ x: p.x + dx * i / pasos, y: p.y + dy * i / pasos }))); await espera(16); }
  const visto = mirar ? await mirar() : null;
  await dedos('touchEnd', []);
  await espera(150);
  return visto;
}
const vista = () => page.evaluate(() => { const v = window.__synthViewTransform; return { x: Math.round(v.offsetX), y: Math.round(v.offsetY), s: +v.scale.toFixed(4) }; });
const movida = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y) > 5 || a.s !== b.s;
const reposo = async () => { await espera(500); await page.waitForFunction(() => { const e = window.__synthVistaHibrida.estado(); return !e.moviendo && !e.enseñando; }, null, { timeout: 20000 }); await espera(200); };
async function irA(panel) { await page.evaluate((p) => window.__synthAnimateToPanel(p, 200), panel); await espera(300); await reposo(); }
const centro = (sel, n = 0) => page.evaluate(([s, i]) => {
  const r = [...document.querySelectorAll(s)].filter(e => { const q = e.getBoundingClientRect(); const x = q.x + q.width / 2, y = q.y + q.height / 2; return q.width > 0 && !!e.closest('#viewportInner') && x > 90 && y > 70 && x < innerWidth - 90 && y < innerHeight - 45; })[i]?.getBoundingClientRect();
  return r && { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height };
}, [sel, n]);
const deDonde = (sel, n = 0) => page.evaluate(([s, i]) => { window.__mando = [...document.querySelectorAll(s)].filter(e => { const q = e.getBoundingClientRect(); const x = q.x + q.width / 2, y = q.y + q.height / 2; return q.width > 0 && !!e.closest('#viewportInner') && x > 90 && y > 70 && x < innerWidth - 90 && y < innerHeight - 45; })[i]; }, [sel, n]);
const CLASES = { perilla: ['panel-3', '.knob:has(> .knob-inner)'], deslizador: ['panel-output', '.output-channel__slider'], joystick: ['panel-output', '.panel7-joystick-pad'] };
const valor = () => page.evaluate(() => {
  const m = window.__mando;
  return m.matches('input') ? m.value : m.matches('.knob') ? m.querySelector('.knob-inner').style.transform : m.querySelector('.joystick-handle').getAttribute('style');
});
const encendido = () => page.evaluate(() => {
  const m = window.__mando;
  const con = m.matches('input') ? m.closest('.is-tooltip-active') : m.matches('.is-tooltip-active');
  return !!con && !!document.querySelector('.knob-tooltip.is-visible');
});

for (const [que, [panel, sel]] of Object.entries(CLASES)) {
  console.log(`— ${que}`);
  await irA(panel);
  await lista();
  await deDonde(sel);
  let p = await centro(sel);
  if (!p) { ok(false, `no hay ${que} a la vista`); continue; }
  let v0 = await valor();
  let a = await vista();
  const sucios = () => page.evaluate(() => window.__synthVistaHibrida.estado().alDia);
  await arrastrar([p], 70, 30);
  let b = await vista();
  ok(movida(a, b) && v0 === await valor(), `apagado, arrastrar desde él mueve la vista (${b.x - a.x}, ${b.y - a.y}) y no su valor`);
  ok(!await encendido(), 'y no se queda encendido');
  await reposo();
  ok(await sucios() === 11, 'ni ensucia su panel');
  p = await page.evaluate(() => { const r = window.__mando.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
  a = await vista();
  await tocar(p);
  ok(await encendido() && v0 === await valor() && !movida(a, await vista()), 'un toque lo enciende, sin cambiar su valor');
  await espera(4300);
  const aun = await encendido();
  await espera(1100);
  ok(aun && !await encendido(), 'sigue encendido a los 4,5 s y se apaga a los 5');
  await tocar(p);
  // Fuera del asa a propósito: arriba del todo del deslizador, en un lado del joystick
  const caja = await page.evaluate(() => { const r = window.__mando.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; });
  const desde = que === 'perilla' ? p : { x: caja.x + caja.w * (que === 'joystick' ? 0.2 : 0.5), y: caja.y + caja.h * 0.7 };
  // Hacia donde tenga recorrido: los VERNIER salen al máximo
  await arrastrar([desde], 4, v0.includes('450deg') ? 40 : -40);
  const v1 = await valor();
  ok(v1 !== v0 && !movida(a, await vista()), `encendido, arrastrar desde él lo mueve, y la vista no (${v0} → ${v1})`);
  ok(await encendido(), 'y sigue encendido al soltarlo');
  // Con uno encendido, otro sitio
  a = await vista();
  const fuera = await page.evaluate(() => { const r = window.__mando.getBoundingClientRect(); return [...document.querySelectorAll('.knob')].map(e => e.getBoundingClientRect()).filter(q => q.width && q.left > 60 && q.right < innerWidth - 60 && q.top > 40 && q.bottom < innerHeight - 40 && Math.hypot(q.x - r.x, q.y - r.y) > 30).map(q => ({ x: q.x + q.width / 2, y: q.y + q.height / 2 }))[0]; });
  await arrastrar([fuera], -60, -20);
  ok(movida(a, await vista()) && await valor() === v1 && !await encendido(), 'encendido, arrastrar desde otro mando mueve la vista y lo apaga');
  await page.evaluate(() => window.__synthVistaHibrida.estado());
  // Un pellizco que empieza en él, encendido: amplía y no lo mueve
  await irA(panel);
  await deDonde(sel);
  p = await centro(sel);
  v0 = await valor();
  await tocar(p);
  a = await vista();
  await dedos('touchStart', [p]);
  await dedos('touchStart', [p, { x: p.x + 90, y: p.y }]);
  for (let i = 1; i <= 12; i++) { await dedos('touchMove', [{ x: p.x - i * 4, y: p.y }, { x: p.x + 90 + i * 4, y: p.y }]); await espera(16); }
  await dedos('touchEnd', []);
  ok((await vista()).s > a.s && await valor() === v0, 'un pellizco que empieza en él amplía y no lo mueve');
  await reposo();
}

console.log('— pines, interruptores y botones');
await irA('panel-5');
{
  const puestos = () => page.evaluate(() => document.querySelectorAll('#panel-5 .pin-btn.active').length);
  // Un punto de la matriz con su conexión: no todos los pines la tienen
  const marcado = () => page.evaluate(() => !!document.querySelector('.pin-btn.is-tooltip-target'));
  let pin = null;
  for (let i = 0; i < 12 && !pin; i++) {
    const q = await page.evaluate((k) => { const c = document.querySelector('#panel-5 .matrix-pines').getBoundingClientRect(); return { x: c.x + c.width * (0.15 + 0.05 * k), y: c.y + c.height * (0.15 + 0.06 * k) }; }, i);
    await tocar(q);
    if (await marcado()) pin = q;
  }
  ok(!!pin, 'un toque selecciona un pin');
  await tocar({ x: 60, y: 160 });
  const n0 = await puestos();
  let a = await vista();
  await arrastrar([pin], 60, 25);
  ok(movida(a, await vista()) && await puestos() === n0, 'arrastrar desde un pin mueve la vista y no pone nada');
  await irA('panel-5');
  await tocar(pin);
  const sel = await marcado();
  const n1 = await puestos();
  await espera(350);
  await tocar(pin);
  await espera(200);
  ok(sel && n1 === n0 && await puestos() === n0 + 1, `el primer toque lo selecciona y el segundo lo pone (${n0} → ${n1} → ${await puestos()}; marcado: ${sel})`);
  await irA('panel-output');
  const sw = '.output-channel-module .output-channel__switch';
  await deDonde(sw);
  const s = await centro(sw);
  const pulsado = () => page.evaluate(() => window.__mando.getAttribute('aria-pressed') ?? window.__mando.className);
  const e0 = await pulsado();
  a = await vista();
  await arrastrar([s], -60, 25);
  ok(movida(a, await vista()) && await pulsado() === e0, 'arrastrar desde un interruptor mueve la vista y no lo cambia');
  await irA('panel-output');
  await tocar(await centro(sw));
  ok(await pulsado() !== e0, 'un toque lo cambia, como siempre');
  await irA('panel-1');
  const gate = '.envelope-shaper__gate-btn';
  await deDonde(gate);
  const g = await centro(gate);
  const activo = () => page.evaluate(() => window.__mando.classList.contains('envelope-shaper__gate-btn--active'));
  await dedos('touchStart', [g]); await espera(60);
  const puesto = await activo();
  await dedos('touchEnd', []); await espera(60);
  ok(puesto && !await activo(), 'el pulsador de gate suena mientras se toca');
  const durante = await arrastrar([g], 60, 20, { mirar: activo });
  ok(!durante, 'y si el dedo arrastra la vista desde él, se suelta');
}

console.log('— el candado');
{
  const botones = () => page.evaluate(() => [...document.querySelectorAll('#btnLockPan, #btnLockZoom')].map(b => ({ no: b.disabled, si: b.getAttribute('aria-pressed'), que: b.textContent.trim() })));
  const pulsar = (i) => page.evaluate((n) => document.querySelectorAll('#btnLockPan, #btnLockZoom')[n].click(), i);
  console.log('      ', JSON.stringify(await botones()));
  ok((await botones()).every(b => !b.no && b.si === 'false'), 'sin ventana con el foco, los dos botones están encendidos');
  await irA('panel-3');
  await pulsar(0); await pulsar(1);
  console.log('      ', JSON.stringify(await botones()));
  ok((await botones()).every(b => b.si === 'true'), 'echados los dos');
  const a = await vista();
  const ks = await page.evaluate(() => [...document.querySelectorAll('#panel-3 .knob:has(> .knob-inner)')].filter(e => { const r = e.getBoundingClientRect(); return r.width && r.top > 60 && r.bottom < innerHeight - 60 && r.left > 40 && r.right < innerWidth - 40; }).filter((e, i, l) => i === 0 || i === l.length - 1).map((e, i) => { e.dataset.prueba = i; const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; }));
  const vs = () => page.evaluate(() => [0, 1].map(i => document.querySelector(`[data-prueba="${i}"] .knob-inner`).style.transform));
  const antes = await vs();
  await arrastrar([ks[0]], 0, antes[0].includes('450deg') ? 30 : -30);
  const uno = await vs();
  ok(uno[0] !== antes[0] && !movida(a, await vista()), 'un mando obedece al primer toque');
  await arrastrar(ks, 0, -20);
  const dos = await vs();
  ok(dos[0] !== uno[0] && dos[1] !== uno[1] && !movida(a, await vista()), `dos a la vez, cada uno con su dedo (${uno.join(' ')} → ${dos.join(' ')})`);
  await arrastrar([{ x: 200, y: 160 }, { x: 260, y: 160 }], 40, 0);
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Control+0');
  await espera(200);
  ok(!movida(a, await vista()), 'ni dos dedos, ni las flechas, ni Ctrl+0 mueven la vista');
  await pulsar(0); await pulsar(1);
  await arrastrar([ks[0]], 50, 20);
  ok(movida(a, await vista()), 'quitado, la vista vuelve a moverse');
}

console.log('— lo que no cambia');
{
  await irA('panel-3');
  await deDonde('#panel-3 .knob:has(> .knob-inner)');
  const p = await centro('#panel-3 .knob:has(> .knob-inner)');
  const v0 = await valor();
  await page.mouse.move(p.x, p.y); await page.mouse.down();
  for (let i = 1; i <= 8; i++) await page.mouse.move(p.x, p.y + i * (v0.includes('450deg') ? 4 : -4));
  await page.mouse.up();
  ok(await valor() !== v0, 'el ratón mueve un mando sin encenderlo antes');
  ok(!errores.length, `sin errores en la página (${errores.join(' | ') || 'ninguno'})`);
}
await ctx.close();
{
  const o = await abrir('pip');
  await espera(2500);
  const b = await o.page.evaluate(() => [...document.querySelectorAll('#btnLockPan, #btnLockZoom')].map(x => x.disabled));
  ok(b.every(Boolean), 'modo Ventanas: sin ventana con el foco, los botones de bloquear siguen apagados');
  await o.page.evaluate(() => window.__synthToggleRememberedPip('panel-1'));
  await o.page.waitForFunction(() => document.querySelector('.pip-container .knob'), null, { timeout: 10000 });
  await espera(1500);
  const k = await o.page.evaluate(() => { const e = [...document.querySelectorAll('.pip-container .knob:has(> .knob-inner)')].find(x => { const r = x.getBoundingClientRect(); return r.width && document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)?.closest('.knob') === x && r.top > 60; }); window.__mando = e; const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
  const giro = () => o.page.evaluate(() => window.__mando.querySelector('.knob-inner').style.transform);
  const v0 = await giro();
  await o.cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ ...k, id: 0, radiusX: 1, radiusY: 1 }] });
  for (let i = 1; i <= 8; i++) { await o.cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: k.x, y: k.y + i * (v0.includes('450deg') ? 4 : -4), id: 0 }] }); await espera(16); }
  await o.cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await espera(150);
  ok(await giro() !== v0, `en una ventana flotante, un mando obedece al primer toque (${v0} → ${await giro()})`);
  ok(!o.errores.length, `sin errores en la página (${o.errores.join(' | ') || 'ninguno'})`);
  await o.ctx.close();
}
await navegador.close();
srv.close();
console.log(fallos ? `\n${fallos} MAL` : '\ntodo bien');
process.exit(fallos ? 1 : 0);
