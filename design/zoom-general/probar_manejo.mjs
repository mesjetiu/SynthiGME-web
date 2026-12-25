#!/usr/bin/env node
// Modo zoom (ESTUDIO.md): comprueba en Chromium que, en la vista general
// ampliada, una perilla del armario y otra del pupitre giran al arrastrarlas,
// que el doble clic en el fondo de un panel acerca o aleja (y no abre PiP) y
// que un clic simple no despliega nada. No es un test; sirve src/.
// Uso:  node design/zoom-general/probar_manejo.mjs
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const WEB = path.join(RAIZ, 'src');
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
const ctx = await navegador.newContext({ viewport: { width: 1600, height: 1000 }, serviceWorkers: 'block' });
await ctx.addInitScript(() => {
  localStorage.clear();
  localStorage.setItem('synthigme-telemetry-enabled', 'false'); localStorage.setItem('synthigme-encender-al-abrir', 'true'); localStorage.setItem('synthigme-invitacion-vista', 'true');
  localStorage.setItem('synthigme-language', 'es');
  localStorage.setItem('synthigme-modo-trabajo', 'zoom');
});
const page = await ctx.newPage();
const errores = [];
page.on('pageerror', e => errores.push(e.message));
await page.goto(`http://127.0.0.1:${srv.address().port}/index.html`);
await page.waitForFunction(() => document.querySelectorAll('.panel').length >= 7, null, { timeout: 30000 });
await page.waitForTimeout(4000);
await page.evaluate(() => document.querySelectorAll('.toast, .orientation-hint, .splash, #splash').forEach(e => e.remove()));
let fallos = 0;
const ok = (cond, txt) => { console.log(`${cond ? 'bien' : 'MAL '}  ${txt}`); if (!cond) fallos++; };
const pips = () => page.evaluate(() => document.querySelectorAll('.pip-container').length);
const escala = () => page.evaluate(() => window.__synthNavState.scale);

async function girar(panel) {
  await page.evaluate((p) => window.__synthAnimateToPanel(p, 200), panel);
  await page.waitForTimeout(1200);
  const sel = `#${panel} .knob`;
  const antes = await page.evaluate((s) => document.querySelector(s).querySelector('.knob-inner')?.style.transform || '', sel);
  const b = await page.evaluate((s) => { const r = document.querySelector(s).getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; }, sel);
  await page.mouse.move(b.x, b.y);
  await page.mouse.down();
  for (let i = 1; i <= 10; i++) await page.mouse.move(b.x, b.y - i * 8);
  await page.mouse.up();
  await page.waitForTimeout(200);
  const despues = await page.evaluate((s) => document.querySelector(s).querySelector('.knob-inner')?.style.transform || '', sel);
  ok(antes !== despues, `${panel}: la primera perilla gira al arrastrarla (${antes || '—'} → ${despues || '—'})`);
}

ok(await page.evaluate(() => document.body.classList.contains('modo-zoom')), 'body con la clase modo-zoom');
await girar('panel-1');
await girar('panel-output');
ok(await pips() === 0, 'arrastrar perillas no abre ninguna PiP');

// Doble clic en el fondo del panel 3: vista general → acercar; otra vez → alejar
await page.evaluate(() => window.__synthAnimateToPanel(null, 200));
await page.waitForTimeout(1200);
const general = await escala();
const fondo = await page.evaluate(() => {
  // Un punto del panel sin mandos (los selectores de viewportNavigation, INTERACTIVE_SELECTORS)
  const NO = 'button,input,select,a,.knob,.slider,.switch,.toggle,.fader,.synth-toggle,.pin-btn,.matrix-cell,'
    + '.joystick-pad,.panel7-joystick-pad,[role="button"],[role="slider"],[data-prevent-pan="true"]';
  const panel = document.getElementById('panel-3');
  const b = panel.getBoundingClientRect();
  for (let fy = 0.02; fy < 0.98; fy += 0.01) for (let fx = 0.02; fx < 0.98; fx += 0.01) {
    const x = b.x + b.width * fx, y = b.y + b.height * fy;
    const el = document.elementFromPoint(x, y);
    if (el && panel.contains(el) && !el.closest(NO)) return { x, y };
  }
  return null;
});
ok(!!fondo, 'hay fondo libre en el panel 3 donde hacer doble clic');
if (fondo) {
  await page.mouse.click(fondo.x, fondo.y);
  await page.waitForTimeout(700);
  ok(await pips() === 0, 'un clic simple no despliega nada');
  await page.mouse.dblclick(fondo.x, fondo.y);
  await page.waitForTimeout(1200);
  const cerca = await escala();
  ok(cerca > general * 1.5 && await pips() === 0, `doble clic acerca el panel sin abrir PiP (${general.toFixed(2)} → ${cerca.toFixed(2)})`);
  const c = await page.evaluate(() => { const b = document.getElementById('panel-3').getBoundingClientRect(); return { x: b.x + 6, y: b.y + 6 }; });
  await page.mouse.dblclick(c.x, c.y);
  await page.waitForTimeout(1200);
  ok(Math.abs(await escala() - general) < 0.01, 'otro doble clic vuelve a la vista general');
}

// Volver al modo PiP desde el estado: se bloquea y vuelve a la vista general
await page.evaluate(async () => {
  const m = await import('./assets/js/utils/muebleState.js');
  m.setModoTrabajo('pip');
});
await page.waitForTimeout(800);
const vuelta = await page.evaluate(() => ({ ...window.__synthNavLocks, zoom: document.body.classList.contains('modo-zoom') }));
ok(vuelta.zoomLocked && vuelta.panLocked && !vuelta.zoom, 'al pasar al modo PiP, la vista general queda bloqueada');
ok(errores.length === 0, `sin errores en la página${errores.length ? ': ' + errores.join(' | ') : ''}`);
await navegador.close();
srv.close();
process.exit(fallos ? 1 : 0);
