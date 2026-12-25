#!/usr/bin/env node
// Modo zoom, 2.ª fase (ESTUDIO.md): el mueble se aplana al ampliar y vuelve a la
// perspectiva al alejar, con una animación que nunca se queda a medias (también
// si se da la vuelta mientras dura); el punto bajo el puntero no salta mientras
// se aplana; en perspectiva los mandos no responden y planos sí. Saca capturas a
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
const INCLINACION = JSON.parse(await readFile(path.join(RAIZ, 'design/mueble/proporciones.json'), 'utf8')).inclinacion.porDefecto;
const navegador = await NAV.launch();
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

const estado = () => page.evaluate(() => ({
  escala: window.__synthNavState.scale,
  encaje: window.__synthNavState.escalaDeAjuste(),
  incl: document.body.dataset.inclinacionPupitre,
  perspectiva: document.body.classList.contains('mueble-en-perspectiva'),
  plano: getComputedStyle(document.querySelector('.mueble-armario-plano')).opacity
}));
const foto = (n) => page.screenshot({ path: path.join(RAIZ, `design/zoom-general/capturas/aplanado-${n}.jpg`), quality: 70 });

let e = await estado();
ok(e.perspectiva && e.incl === String(INCLINACION), `con todo a la vista, en perspectiva (${e.incl}, armario plano ${e.plano})`);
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
console.log(pasos.map(s => `${(s.escala / s.encaje).toFixed(2)}×:${s.incl}°`).join('  '));
e = await estado();
ok(!e.perspectiva && e.incl === '0' && e.plano === '1', `ampliado, plano (${(e.escala / e.encaje).toFixed(2)}×, ${e.incl})`);
await page.waitForTimeout(600);
await foto('1-ampliado-sobre-matriz5');
ok(!!id, `bajo el puntero, ${id?.tag}`);
const d0 = Math.hypot(id.cx - p0.x, id.cy - p0.y);
console.log(`   distancia al puntero, reducida a la escala de partida: ${d0.toFixed(1)} → ${derivas.map(d => d.toFixed(1)).join(' ')}`);
ok(Math.max(...derivas.map(d => Math.abs(d - d0))) < 5, 'el punto bajo el puntero no salta mientras se aplana (menos de 5 px a la escala de partida)');
const bajo = await page.evaluate(({ x, y }) => !!document.elementsFromPoint(x, y).find(el => el.closest('#panel-5')), p0);
ok(bajo, 'y después de aplanar sigue bajo el puntero la matriz 5');

// Nunca a medias: quieto, el aplanado es 0 o 1
const aplanado = () => page.evaluate(async () => {
  const est = await import('/assets/js/utils/muebleState.js');
  return { a: est.getAplanado(), enTransicion: est.isAplanadoEnTransicion() };
});
let q = await aplanado();
ok(q.a === 1 && !q.enTransicion, `ampliado y quieto, del todo plano (aplanado ${q.a})`);

// Histéresis: alejando, sigue plano por debajo del umbral de aplanar (×1,3) hasta bajar del
// de volver (×1,12)
const relativa = async () => { const e2 = await estado(); return e2.escala / e2.encaje; };
const marca = await sitio();
await page.mouse.move(marca.cx, marca.cy);
await page.keyboard.down('Control');
while (await relativa() > 1.2) { await page.mouse.wheel(0, 40); await page.waitForTimeout(80); }
await page.keyboard.up('Control');
await page.waitForTimeout(500);
q = await aplanado();
ok(q.a === 1 && !q.enTransicion, `alejando, a ×${(await relativa()).toFixed(2)} (entre los dos umbrales) sigue plano`);

// Desde aquí, cada fotograma queda apuntado en la página (aplanado, transición, la marca)
await page.evaluate(async () => {
  const est = await import('/assets/js/utils/muebleState.js');
  const m = document.querySelector('[data-sigue]');
  window.__registro = [];
  // Se apunta al acabar los callbacks del fotograma (los de la navegación incluidos), con
  // la animación en el tiempo de ese mismo fotograma
  const apuntar = () => {
    const r = m.getBoundingClientRect();
    window.__registro.push({ x: r.x + r.width / 2, y: r.y + r.height / 2, a: est.getAplanado(), tr: est.isAplanadoEnTransicion() });
  };
  const paso = () => {
    setTimeout(apuntar, 0);
    requestAnimationFrame(paso);
  };
  requestAnimationFrame(paso);
});
const registro = () => page.evaluate(() => window.__registro.splice(0));

// El punto bajo el puntero, fotograma a fotograma mientras la animación vuelve a la
// perspectiva (la navegación lo corrige con las mismas claves que corren en el compositor)
const pos0 = await sitio();
await page.mouse.move(pos0.cx, pos0.cy);
await registro();
await page.keyboard.down('Control');
while (await relativa() > 1.12) { await page.mouse.wheel(0, 40); await page.waitForTimeout(16); }
await page.keyboard.up('Control');
await page.waitForTimeout(800);
const ida = await registro();
if (process.env.DETALLE) console.log(ida.filter(f => f.tr).map(f => `${f.x.toFixed(1)},${f.y.toFixed(1)} a=${f.a.toFixed(3)}`).join("\n"));
const enMedio = ida.filter(f => f.tr);
const desvio = Math.max(...ida.map(f => Math.hypot(f.x - ida[0].x, f.y - ida[0].y)));
console.log(`   a perspectiva: ${enMedio.length} fotogramas en transición, aplanado ${enMedio.map(f => f.a.toFixed(2)).join(' ')}`);
ok(enMedio.length >= 3, 'al bajar del umbral, la vuelta a la perspectiva es una animación (varios fotogramas)');
ok(ida.at(-1).a === 0 && !ida.at(-1).tr, 'y acaba del todo en perspectiva');
ok(desvio < 3, `mientras se anima, la marca bajo el puntero se mueve menos de 3 px (${desvio.toFixed(1)} px)`);

// Dar la vuelta a medias: ampliar pasado el umbral y, dos fotogramas después de que empiece
// la animación, alejar otra vez (desde la propia página, sin esperar a Playwright)
await page.evaluate(async ({ x, y }) => {
  const est = await import('/assets/js/utils/muebleState.js');
  const outer = document.getElementById('viewportOuter');
  const fotograma = () => new Promise(r => requestAnimationFrame(r));
  const rueda = (dy) => outer.dispatchEvent(new WheelEvent('wheel', { deltaY: dy, ctrlKey: true, clientX: x, clientY: y, bubbles: true, cancelable: true }));
  const rel = () => window.__synthNavState.scale / window.__synthNavState.escalaDeAjuste();
  for (let i = 0; i < 40 && !est.isAplanadoEnTransicion(); i++) { rueda(-40); await fotograma(); }
  await fotograma(); await fotograma();
  for (let i = 0; i < 40 && rel() > 1.1; i++) { rueda(300); await fotograma(); }
}, { x: pos0.cx, y: pos0.cy });
await page.waitForTimeout(900);
const vuelta = await registro();
const maximo = Math.max(...vuelta.map(f => f.a));
const quietosAMedias = vuelta.filter(f => !f.tr && f.a > 0 && f.a < 1).length;
console.log(`   a medias: llega a ${maximo.toFixed(3)} y vuelve; al final ${vuelta.at(-1).a}`);
if (maximo >= 0.9) console.log(`AVISO no se ha podido probar la vuelta a medias: la animación llegó a ${maximo.toFixed(2)} antes de alejar (fotogramas lentos)`);
else ok(maximo > 0, 'al pasar del umbral empieza a aplanarse y, al volver a bajar, da la vuelta antes de llegar');
ok(quietosAMedias === 0, 'ningún fotograma quieto a medias (fuera de la animación, solo 0 o 1)');
ok(vuelta.at(-1).a === 0 && !vuelta.at(-1).tr, `dada la vuelta, acaba del todo en perspectiva (aplanado ${vuelta.at(-1).a})`);
q = await aplanado();

// Alejar del todo: vuelve la perspectiva
await page.evaluate(() => window.__synthAnimateToPanel(null, 600));
await page.waitForTimeout(1200);
e = await estado();
ok(e.perspectiva && e.incl === String(INCLINACION), `alejado otra vez, la perspectiva vuelve (${e.incl})`);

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
