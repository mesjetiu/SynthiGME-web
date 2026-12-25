#!/usr/bin/env node
// El paso 1 de la opción A (ESTUDIO.md): con todo a la vista, el mueble como
// imágenes y lo vivo sin pintar. Comprueba en Chromium, como una tablet
// (1280×800, dpr 2, táctil), que:
//   - en reposo con todo a la vista: body.mueble-en-imagen, los siete paneles
//     `en-lienzo` (sin pintar) y el SVG del armario tapado por su lienzo;
//   - al ampliar pasado el umbral: todo vivo (ni en-lienzo ni imagen);
//   - al volver a alejar: otra vez imágenes, sin rehacer las que siguen al día;
//   - un cambio en un panel mientras está vivo (un mando del panel 3) hace que
//     su instantánea se rehaga al volver, y solo la suya;
//   - en el modo Ventanas (PiP) el armario va vivo, como siempre.
// Guarda en capturas/ la vista general en imagen, al arrancar y al volver.
// No es un test; sirve src/.  Uso: node design/zoom-general/probar_imagen.mjs
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const WEB = path.join(RAIZ, process.env.WEB || 'src');
const CAPTURAS = path.join(RAIZ, 'design/zoom-general/capturas');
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
let fallos = 0;
const ok = (cond, msg) => { console.log(`${cond ? 'bien' : 'MAL '}  ${msg}`); if (!cond) fallos++; };

async function abrir(modo) {
  const ctx = await navegador.newContext({
    viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, serviceWorkers: 'block'
  });
  await ctx.addInitScript((m) => {
    localStorage.clear();
    localStorage.setItem('synthigme-telemetry-enabled', 'false'); localStorage.setItem('synthigme-encender-al-abrir', 'true'); localStorage.setItem('synthigme-invitacion-vista', 'true');
    localStorage.setItem('synthigme-language', 'es');
    localStorage.setItem('synthigme-modo-trabajo', m);
    localStorage.setItem('synthigme-vista-general', 'mueble');
  }, modo);
  const page = await ctx.newPage();
  const errores = [];
  page.on('pageerror', e => errores.push(e.message));
  await page.goto(`http://127.0.0.1:${srv.address().port}/index.html`);
  await page.waitForFunction(() => document.querySelectorAll('.panel').length >= 7, null, { timeout: 30000 });
  await page.evaluate(() => document.querySelectorAll('.toast, .orientation-hint, .splash, #splash').forEach(e => e.remove()));
  return { ctx, page, errores };
}

const estado = (page) => page.evaluate(() => {
  const ids = ['panel-1', 'panel-2', 'panel-3', 'panel-4', 'panel-5', 'panel-6', 'panel-output'];
  const lienzo = document.querySelector('canvas.mueble-armario-lienzo:not(.mueble-halo)');
  const pupitre = document.querySelector('canvas.mueble-pupitre:not(.mueble-halo)');
  return {
    imagen: document.body.classList.contains('mueble-en-imagen'),
    enLienzo: ids.filter(id => document.getElementById(id).classList.contains('en-lienzo')),
    tapado: document.querySelector('img.mueble-armario:not(.mueble-armario-plano)').classList.contains('tapado'),
    armario: lienzo ? { w: lienzo.width, h: lienzo.height, se_ve: getComputedStyle(lienzo).display !== 'none' } : null,
    pupitre: pupitre ? { w: pupitre.width, h: pupitre.height, se_ve: getComputedStyle(pupitre).display !== 'none' } : null,
    escala: window.__synthNavState.scale / window.__synthNavState.escalaDeAjuste()
  };
});

// Cuántas instantáneas se hacen: se cuenta cada vez que se serializa un panel para ella
const contarFotos = (page) => page.evaluate(() => {
  window.__fotos = [];
  const orig = XMLSerializer.prototype.serializeToString;
  XMLSerializer.prototype.serializeToString = function (n) {
    const p = n.querySelector?.('.panel');
    if (p) window.__fotos.push(p.id);
    return orig.call(this, n);
  };
});

const rueda = async (page, pasos, delta) => {
  const vp = page.viewportSize();
  await page.mouse.move(vp.width / 2, vp.height * 0.35);
  for (let i = 0; i < pasos; i++) {
    await page.keyboard.down('Control');
    await page.mouse.wheel(0, delta);
    await page.keyboard.up('Control');
    await page.waitForTimeout(60);
  }
  await page.waitForTimeout(900);
};

// ── Modo zoom ──
{
  const { ctx, page, errores } = await abrir('zoom');
  await contarFotos(page);
  await page.waitForFunction(() => document.querySelectorAll('#viewportInner > .panel.en-lienzo').length === 7, null, { timeout: 20000 })
    .catch(() => {});
  // Hasta que no quede ninguna por hacer (al arrancar llegan cambios a los paneles)
  for (let n = -1, i = 0; i < 20; i++) {
    const m = await page.evaluate(() => window.__fotos.length);
    if (m === n) break;
    n = m;
    await page.waitForTimeout(1500);
  }
  let e = await estado(page);
  ok(e.imagen, 'con todo a la vista: mueble-en-imagen');
  ok(e.enLienzo.length === 7, `los siete paneles sin pintar (${e.enLienzo.join(' ')})`);
  ok(e.tapado, 'el SVG del armario, tapado por su lienzo');
  ok(e.armario?.se_ve && e.armario.w > 1, `el lienzo del armario se ve (${e.armario?.w}×${e.armario?.h})`);
  ok(e.pupitre?.se_ve && e.pupitre.w > 1, `el lienzo del pupitre se ve (${e.pupitre?.w}×${e.pupitre?.h})`);
  const fotosAlArrancar = (await page.evaluate(() => window.__fotos.length));
  await page.screenshot({ path: path.join(CAPTURAS, 'imagen-1-en-imagen.jpg'), type: 'jpeg', quality: 85 });

  // Ampliar pasado el umbral: todo vivo
  await rueda(page, 6, -100);
  e = await estado(page);
  ok(!e.imagen && e.enLienzo.length === 0 && !e.tapado, `ampliado (×${e.escala.toFixed(2)}): todo vivo`);
  ok(!e.armario?.se_ve && !e.pupitre?.se_ve, 'ampliado: los lienzos no se ven');
  ok(e.armario?.w === 1, 'ampliado: el lienzo del armario suelta su memoria');

  // Un cambio en un panel del armario mientras va vivo
  await page.evaluate(() => {
    const p = document.getElementById('panel-3');
    const el = p.querySelector('.knob, [class*="knob"], input') || p.firstElementChild;
    el.setAttribute('data-prueba', String(Date.now()));
  });
  await page.evaluate(() => { window.__fotos.length = 0; });

  // Alejar: otra vez imágenes
  await rueda(page, 10, 100);
  await page.waitForTimeout(1500);
  e = await estado(page);
  const rehechas = await page.evaluate(() => window.__fotos);
  ok(e.imagen && e.enLienzo.length === 7 && e.tapado, `alejado (×${e.escala.toFixed(2)}): otra vez imágenes`);
  ok(rehechas.length === 1 && rehechas[0] === 'panel-3', `al volver solo se rehace la que cambió (${rehechas.join(' ') || 'ninguna'}; al arrancar, ${fotosAlArrancar})`);

  await page.screenshot({ path: path.join(CAPTURAS, 'imagen-2-en-imagen-tras-volver.jpg'), type: 'jpeg', quality: 85 });
  ok(!errores.length, `modo zoom sin errores${errores.length ? `: ${errores.join(' | ')}` : ''}`);
  await ctx.close();
}

// ── Modo Ventanas: el armario vivo, el pupitre en su lienzo, como siempre ──
{
  const { ctx, page, errores } = await abrir('pip');
  await page.waitForTimeout(4000);
  const e = await estado(page);
  ok(!e.imagen, 'Ventanas: sin mueble-en-imagen');
  ok(e.enLienzo.every(id => ['panel-5', 'panel-6', 'panel-output'].includes(id)) && e.enLienzo.length === 3,
    `Ventanas: solo el pupitre en su lienzo (${e.enLienzo.join(' ')})`);
  ok(!e.tapado && !e.armario?.se_ve, 'Ventanas: el armario, su SVG y sus paneles vivos');
  ok(!errores.length, `Ventanas sin errores${errores.length ? `: ${errores.join(' | ')}` : ''}`);
  await ctx.close();
}

await navegador.close();
srv.close();
console.log(fallos ? `\n${fallos} comprobaciones mal` : '\ntodo bien');
process.exit(fallos ? 1 : 0);
