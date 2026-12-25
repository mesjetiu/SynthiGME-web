// La etiqueta de velocidad de las perillas («1.1x») que se queda fija en la
// tablet: arrastra con el dedo una perilla del panel 3 en su PiP, un poco a la
// derecha (velocidad algo mayor que 1x), y suelta el dedo enseguida, en el
// mismo fotograma que el último movimiento, como pasa en táctil (Chrome junta
// los pointermove por fotograma y, al levantar el dedo, entrega el pendiente y
// el pointerup seguidos). El CDP espera a cada evento, así que ese último
// movimiento y el soltar se lanzan dentro de la página, en la misma tarea, con
// el pointerId del dedo. Luego mira si queda alguna etiqueta encendida.
// Uso: node design/tablet/probar_indicador_perilla.mjs carpeta [mueble|plana] [veces] [web]
import { chromium, devices } from 'playwright';
import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
const [salida, vista = 'mueble', vecesStr = '10', webDir = 'src'] = process.argv.slice(2);
const WEB = path.resolve(webDir);
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.json': 'application/json', '.jpg': 'image/jpeg', '.png': 'image/png', '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf', '.otf': 'font/otf', '.wasm': 'application/wasm', '.webp': 'image/webp' };
const srv = createServer(async (q, r) => { const u = decodeURIComponent(new URL(q.url, 'http://x').pathname); const f = path.join(WEB, u === '/' ? 'index.html' : u); try { const b = await readFile(f); r.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream' }); r.end(b); } catch { r.writeHead(404).end(); } });
await new Promise(ok => srv.listen(0, '127.0.0.1', ok));
await mkdir(salida, { recursive: true });
const b = await chromium.launch();
const ctx = await b.newContext({ ...devices['Galaxy Tab S4 landscape'] });
const p = await ctx.newPage();
const avisos = [];
p.on('pageerror', e => avisos.push('ERROR ' + e.message));
await p.addInitScript(v => { localStorage.setItem('synthigme-vista-general', v); localStorage.setItem('synthigme-telemetry-enabled', 'false'); localStorage.setItem('synthigme-encender-al-abrir', 'true'); localStorage.setItem('synthigme-invitacion-vista', 'true'); }, vista);
await p.goto(`http://127.0.0.1:${srv.address().port}/`);
await p.waitForFunction(() => window._synthApp?.largeMatrixAudio && document.querySelectorAll('.panel').length >= 7, null, { timeout: 60000 });
await p.waitForTimeout(4000);
await p.evaluate(() => document.querySelectorAll('.toast, .orientation-hint, .splash, #splash').forEach(e => e.remove()));
await p.evaluate(async () => { const m = await import('./assets/js/ui/pipManager.js'); m.openPip('panel-3'); });
await p.waitForTimeout(2000);
const cdp = await ctx.newCDPSession(p);
const encendidas = () => p.evaluate(() => [...document.querySelectorAll('.knob-mod-badge.is-active')].map(e => e.textContent));
const perillas = await p.evaluate(() => [...document.querySelectorAll('.pip-container[data-panel-id="panel-3"] .knob')].slice(0, 40).map(k => {
  const r = k.getBoundingClientRect();
  return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
}).filter(q => q.x > 0 && q.y > 0 && q.x < innerWidth && q.y < innerHeight));
// Lo que llega a la perilla y lo que enseña la etiqueta durante el gesto
await p.evaluate(() => {
  window.__ev = [];
  for (const t of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel', 'lostpointercapture']) {
    document.addEventListener(t, e => { if (e.target.closest?.('.knob')) { window.__ev.push(t); if (t === 'pointerdown') window.__dedo = { id: e.pointerId, el: e.target.closest('.knob') }; } }, true);
  }
  new MutationObserver(() => {
    for (const b of document.querySelectorAll('.knob-mod-badge.is-active')) window.__ev.push(`etiqueta ${b.textContent}`);
  }).observe(document.body, { subtree: true, attributes: true, childList: true, characterData: true, attributeFilter: ['class'] });
});
let quedan = 0;
const veces = Number(vecesStr);
for (let i = 0; i < veces; i++) {
  const { x, y } = perillas[(i * 7) % perillas.length];
  const pt = (dx, dy) => [{ x: x + dx, y: y + dy, radiusX: 8, radiusY: 8, force: 1, id: 1 }];
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pt(0, 0) });
  for (let k = 1; k <= 6; k++) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: pt(k * 1.5, -k * 6) });
    await p.waitForTimeout(20);
  }
  // Último movimiento y soltar en la misma tarea, antes del siguiente fotograma
  await p.evaluate(({ x, y }) => {
    const { id, el } = window.__dedo;
    const ev = (tipo, dx, dy) => new PointerEvent(tipo, { pointerId: id, pointerType: 'touch', isPrimary: true, bubbles: true, cancelable: true, clientX: x + dx, clientY: y + dy, buttons: tipo === 'pointerup' ? 0 : 1 });
    el.dispatchEvent(ev('pointermove', 10, -42));
    el.dispatchEvent(ev('pointerup', 10, -42));
  }, { x, y });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await p.waitForTimeout(2500);  // el «1x» de salida dura 1 s
  if (i === 0) console.log('  primer arrastre: ' + (await p.evaluate(() => window.__ev.filter((e, k, a) => e !== a[k - 1]).join(' → '))));
  const e = await encendidas();
  if (e.length) quedan++;
  if (e.length) console.log(`  arrastre ${i + 1}: siguen encendidas ${e.join(', ')}`);
  await p.evaluate(() => document.querySelectorAll('.knob-mod-badge.is-active').forEach(b => b.classList.remove('is-active')));
}
console.log(`${vista} (${webDir}): la etiqueta se queda encendida en ${quedan} de ${veces} arrastres`);
await p.screenshot({ path: `${salida}/indicador-${vista}.png` });
if (avisos.length) console.log(avisos.slice(0, 5));
await b.close(); srv.close();
