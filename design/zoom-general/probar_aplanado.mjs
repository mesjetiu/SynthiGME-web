#!/usr/bin/env node
// Modo zoom, 2.ª fase (ESTUDIO.md): el mueble se aplana al ampliar y vuelve a la
// perspectiva al alejar; el punto bajo el puntero no salta mientras se aplana;
// en perspectiva los mandos no responden y planos sí. Saca capturas a
// design/zoom-general/capturas/aplanado-*.jpg. No es un test; sirve src/.
// Uso:  node design/zoom-general/probar_aplanado.mjs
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
const NAV = process.argv[2] === "firefox" ? (await import("playwright")).firefox : chromium;
const navegador = await NAV.launch();
const ctx = await navegador.newContext({ viewport: { width: 1600, height: 1000 }, serviceWorkers: 'block' });
await ctx.addInitScript(() => {
  localStorage.clear();
  localStorage.setItem('synthigme-telemetry-enabled', 'false');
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

const estado = () => page.evaluate(() => ({
  escala: window.__synthNavState.scale,
  encaje: window.__synthNavState.getMinScale(),
  incl: getComputedStyle(document.body).getPropertyValue('--inclinacion-pupitre').trim(),
  perspectiva: document.body.classList.contains('mueble-en-perspectiva'),
  plano: getComputedStyle(document.querySelector('.mueble-armario-plano')).opacity
}));
const foto = (n) => page.screenshot({ path: path.join(RAIZ, `design/zoom-general/capturas/aplanado-${n}.jpg`), quality: 70 });

let e = await estado();
ok(e.perspectiva && e.incl === '40deg', `con todo a la vista, en perspectiva (${e.incl}, armario plano ${e.plano})`);
await foto('0-alejado');

// Un punto de la matriz 5 (pupitre): dónde está en pantalla y que no salte al ampliar sobre él
// Una marca de 4 px dentro del panel 5 (lleva su misma transformación), donde está el puntero
const id = await page.evaluate(() => {
  const m = document.createElement('div');
  m.dataset.sigue = '1';
  m.style.cssText = 'position:absolute;left:302px;top:378px;width:4px;height:4px;pointer-events:none;';
  document.getElementById('panel-5').appendChild(m);
  const r = m.getBoundingClientRect();
  return { cx: r.x + r.width / 2, cy: r.y + r.height / 2, tag: 'marca' };
});
const sitio = () => page.evaluate(() => {
  const r = document.querySelector('[data-sigue]').getBoundingClientRect();
  return { cx: r.x + r.width / 2, cy: r.y + r.height / 2 };
});
const p0 = { x: id.cx, y: id.cy };
await page.mouse.move(p0.x, p0.y);
const derivas = [];
const pasos = [];
for (let i = 0; i < 12; i++) {
  await page.keyboard.down('Control'); await page.mouse.wheel(0, -60); await page.keyboard.up('Control');
  await page.waitForTimeout(120);
  pasos.push(await estado());
  if (id) {
    // Lo que se separa del puntero, en px de pantalla, frente a lo que se separaba al empezar
    // (sin aplanado, ampliar sobre un punto lo deja quieto: la deriva solo puede venir del aplanado)
    const s0 = await sitio();
    derivas.push(Math.hypot(s0.cx - p0.x, s0.cy - p0.y) / (pasos.at(-1).escala / pasos[0].escala));
  }
}
console.log(pasos.map(s => `${(s.escala / s.encaje).toFixed(2)}×:${s.incl}`).join('  '));
e = await estado();
ok(!e.perspectiva && e.incl === '0deg' && e.plano === '1', `ampliado, plano (${(e.escala / e.encaje).toFixed(2)}×, ${e.incl})`);
await page.waitForTimeout(600);
await foto('1-ampliado-sobre-matriz5');
ok(!!id, `bajo el puntero, ${id?.tag}`);
const d0 = Math.hypot(id.cx - p0.x, id.cy - p0.y);
console.log(`   distancia al puntero, reducida a la escala de partida: ${d0.toFixed(1)} → ${derivas.map(d => d.toFixed(1)).join(' ')}`);
ok(Math.max(...derivas.map(d => Math.abs(d - d0))) < 5, 'el punto bajo el puntero no salta mientras se aplana (menos de 5 px a la escala de partida)');
const bajo = await page.evaluate(({ x, y }) => !!document.elementsFromPoint(x, y).find(el => el.closest('#panel-5')), p0);
ok(bajo, 'y después de aplanar sigue bajo el puntero la matriz 5');

// Alejar del todo: vuelve la perspectiva
await page.evaluate(() => window.__synthAnimateToPanel(null, 600));
await page.waitForTimeout(1200);
e = await estado();
ok(e.perspectiva && e.incl === '40deg', `alejado otra vez, la perspectiva vuelve (${e.incl})`);

// Doble clic en la matriz 6 en perspectiva: acerca y la deja plana a pantalla
const c6 = await page.evaluate(() => { const r = document.querySelector('#panel-6').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
await page.mouse.dblclick(c6.x, c6.y);
await page.waitForTimeout(1400);
e = await estado();
const r6 = await page.evaluate(() => { const r = document.querySelector('#panel-6').getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; });
ok(!e.perspectiva && Math.abs(r6.x + r6.w / 2 - 800) < 40 && Math.abs(r6.y + r6.h / 2 - 500) < 40, `doble clic en la matriz 6: plana y centrada (${Math.round(r6.x)},${Math.round(r6.y)} ${Math.round(r6.w)}×${Math.round(r6.h)})`);
await foto('2-matriz6');
ok(await pips() === 0, 'ninguna PiP abierta');

// Un mando del panel 7, plano, gira
await girar('panel-output');
// En perspectiva, no
await page.evaluate(() => window.__synthAnimateToPanel(null, 300));
await page.waitForTimeout(900);
const sel = '#panel-2 .knob';
const antes = await page.evaluate((s) => document.querySelector(s).querySelector('.knob-inner')?.style.transform || '', sel);
const b = await page.evaluate((s) => { const r = document.querySelector(s).getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; }, sel);
await page.mouse.move(b.x, b.y); await page.mouse.down();
for (let i = 1; i <= 10; i++) await page.mouse.move(b.x, b.y - i * 8);
await page.mouse.up();
const despues = await page.evaluate((s) => document.querySelector(s).querySelector('.knob-inner')?.style.transform || '', sel);
ok(antes === despues, 'en perspectiva, una perilla del panel 2 no gira');

ok(errores.length === 0, `sin errores en la página${errores.length ? ': ' + errores.join(' | ') : ''}`);
await navegador.close();
srv.close();
process.exit(fallos ? 1 : 0);
