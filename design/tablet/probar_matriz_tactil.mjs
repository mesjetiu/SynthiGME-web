// Las matrices al toque en una tablet (Chrome con táctil emulado): abre la PiP
// del panel 5 o 6 y toca pines usables con un dedo de tamaño real (radio 10 px,
// como el de un dedo; con él Chrome ajusta el toque al botón más cercano),
// cayendo al azar dentro de la celda. Cada pin se toca una vez y, si no
// conectó, una segunda en el mismo sitio (el primer toque sobre un pin enseña
// su tooltip). Cuenta los aciertos, los fallos y los pines equivocados.
//
// Uso: node design/tablet/probar_matriz_tactil.mjs carpeta [mueble|plana] [panel-5|panel-6] [n] [web] [temblor]
//   web: la carpeta servida (por defecto src/; sirve para comparar con otra versión).
//   temblor: px que se mueve el dedo mientras está puesto, y que se desvía el
//   segundo toque del primero (un dedo de verdad nunca cae dos veces igual).
//   Variables: RADIO (px del dedo, 10 por defecto) y PATCH (pines ya puestos al
//   azar antes de empezar, como en un patch de verdad; 0 por defecto) y ZOOM
//   (escala de la PiP, que ocupa entonces toda la ventana; sin ella, la PiP
//   se abre a su tamaño).
import { chromium, devices } from 'playwright';
import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
const [salida, vista = 'mueble', panel = 'panel-5', nStr = '20', webDir = 'src', temblorStr = '0'] = process.argv.slice(2);
const TEMBLOR = Number(temblorStr);
const RADIO = Number(process.env.RADIO ?? 10);
const PATCH = Number(process.env.PATCH ?? 0);
const WEB = path.resolve(webDir);
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.json': 'application/json', '.jpg': 'image/jpeg', '.png': 'image/png', '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf', '.otf': 'font/otf', '.wasm': 'application/wasm', '.webp': 'image/webp' };
const srv = createServer(async (q, r) => { const u = decodeURIComponent(new URL(q.url, 'http://x').pathname); const f = path.join(WEB, u === '/' ? 'index.html' : u); try { const b = await readFile(f); r.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream' }); r.end(b); } catch { r.writeHead(404).end(); } });
await new Promise(ok => srv.listen(0, '127.0.0.1', ok));
const N = Number(nStr);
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
const ZOOM = process.env.ZOOM ? Number(process.env.ZOOM) : null;
await p.evaluate(async ({ id, ZOOM }) => {
  const m = await import('./assets/js/ui/pipManager.js');
  m.openPip(id, ZOOM ? { x: 0, y: 0, width: innerWidth, height: innerHeight, scale: ZOOM } : null);
}, { id: panel, ZOOM });
await p.waitForTimeout(2000);
const cdp = await ctx.newCDPSession(p);
const toque = async ({ x, y }) => {
  const punto = (dx = 0, dy = 0) => [{ x: x + dx, y: y + dy, radiusX: RADIO, radiusY: RADIO, force: 1, id: 1 }];
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: punto() });
  await p.waitForTimeout(40);
  if (TEMBLOR) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: punto(TEMBLOR * 0.6, TEMBLOR * 0.8) });
    await p.waitForTimeout(30);
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await p.waitForTimeout(450);
};
// Pines usables al azar (semilla fija) y un punto al azar dentro de su celda
const pines = await p.evaluate(({ id, N, PATCH }) => {
  const m = id === 'panel-5' ? window._synthApp.largeMatrixAudio : window._synthApp.largeMatrixControl;
  // La matriz de antes de d38c4c1b no tenía getPinElement: cada pin era un botón en la tabla
  m.getPinElement ??= (fi, co) => m.table.querySelector(`button.pin-btn[data-row="${fi}"][data-col="${co}"]`);
  const centro = (fi, co) => { const r = m.getPinElement(fi, co).getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; };
  const usable = (fi, co) => { const btn = m.getPinElement(fi, co); return btn && !btn.disabled && !btn.classList.contains('is-hidden-pin'); };
  let s = 7; const azar = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let k = 0, intentos = 0; k < PATCH && intentos < 5000; intentos++) {
    const fi = Math.floor(azar() * m.rows), co = Math.floor(azar() * m.cols);
    if (usable(fi, co) && !m.getPinElement(fi, co).classList.contains('active')) { m.getPinElement(fi, co).click(); k++; }
  }
  const lista = [];
  for (let intentos = 0; lista.length < N && intentos < 5000; intentos++) {
    const fi = 1 + Math.floor(azar() * (m.rows - 2)), co = 1 + Math.floor(azar() * (m.cols - 2));
    if (!usable(fi, co) || m.getPinElement(fi, co).classList.contains('active')) continue;
    const c = centro(fi, co);
    // Con zoom, solo los pines que se ven y no bajo la barra de la PiP
    if (c.x < 40 || c.y < 60 || c.x > innerWidth - 40 || c.y > innerHeight - 40) continue;
    const encima = document.elementFromPoint(c.x, c.y);
    if (!encima?.closest?.('.matrix-pines')) continue;
    const pasoX = centro(fi, co + 1).x - c.x, pasoY = centro(fi + 1, co).y - c.y;
    lista.push({ fi, co, x: c.x + (azar() - 0.5) * 0.9 * pasoX, y: c.y + (azar() - 0.5) * 0.9 * pasoY, pasoX, pasoY });
  }
  return lista;
}, { id: panel, N, PATCH });
console.log(`${vista} ${panel} (${webDir}, temblor ${TEMBLOR}, radio ${RADIO}, patch ${PATCH}): celda de ${pines[0].pasoX.toFixed(1)} × ${pines[0].pasoY.toFixed(1)} px en pantalla`);
const estado = () => p.evaluate((id) => {
  const m = id === 'panel-5' ? window._synthApp.largeMatrixAudio : window._synthApp.largeMatrixControl;
  return m.serialize().connections.map(c => `${c[0]},${c[1]}`);
}, panel);
const deshacer = (lista) => p.evaluate(({ id, lista }) => {
  const m = id === 'panel-5' ? window._synthApp.largeMatrixAudio : window._synthApp.largeMatrixControl;
  m.getPinElement ??= (fi, co) => m.table.querySelector(`button.pin-btn[data-row="${fi}"][data-col="${co}"]`);
  for (const k of lista) { const [fi, co] = k.split(',').map(Number); m.getPinElement(fi, co).click(); }
}, { id: panel, lista });
// Lo que llega a la página en cada toque, para los fallos
await p.evaluate(() => {
  window.__ev = [];
  const nombre = (t) => t?.classList ? [...t.classList].filter(c => /pin|matrix/.test(c)).join('.') + (t.dataset?.row ? `[${t.dataset.row},${t.dataset.col}]` : '') : String(t);
  for (const ty of ['pointerdown', 'pointerup', 'pointercancel', 'touchstart', 'touchend', 'click']) {
    window.addEventListener(ty, ev => window.__ev.push(`${ty}→${nombre(ev.target)}`), true);
  }
  const pd = Event.prototype.preventDefault;
  Event.prototype.preventDefault = function () {
    if (/touch|click/.test(this.type)) window.__ev.push(`preventDefault(${this.type}) en ${(new Error().stack.split('\n')[2] || '').trim().replace(/^at /, '').replace(/\(?http:[^ )]*\/js\//, '(')}`);
    return pd.call(this);
  };
});
const cuenta = { aLaPrimera: 0, aLaSegunda: 0, nunca: 0, otroPin: 0 };
const fallos = [];
for (const pin of pines) {
  const antes = new Set(await estado());
  const cambios = async () => (await estado()).filter(k => !antes.has(k));
  await p.evaluate(() => { window.__ev = []; });
  await toque(pin);
  let nuevos = await cambios();
  let veces = 1;
  if (!nuevos.length) { await toque({ x: pin.x - TEMBLOR * 0.8, y: pin.y + TEMBLOR * 0.6 }); nuevos = await cambios(); veces = 2; }
  const objetivo = `${pin.fi},${pin.co}`;
  if (nuevos.length === 1 && nuevos[0] === objetivo) cuenta[veces === 1 ? 'aLaPrimera' : 'aLaSegunda']++;
  else if (nuevos.length) { cuenta.otroPin++; fallos.push(`${objetivo} → ${nuevos.join(' ')}`); }
  else { cuenta.nunca++; fallos.push(`${objetivo} → nada\n    ${await p.evaluate(() => window.__ev.join('\n    '))}`); }
  if (nuevos.length) await deshacer(nuevos);
  await p.waitForTimeout(5200); // que se apague el tooltip
}
console.log(JSON.stringify(cuenta));
if (fallos.length) console.log('  ' + fallos.slice(0, 4).join('\n  '));
await p.screenshot({ path: `${salida}/fin-${vista}-${panel}.png` });
if (avisos.length) console.log(avisos.slice(0, 5));
await b.close(); srv.close();
