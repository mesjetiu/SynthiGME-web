#!/usr/bin/env node
// Genera lo que necesitan las dos páginas de prueba de techo (src/pruebas/techo/,
// ESTUDIO.md, «Decidido: las dos pruebas de techo»): el mueble de verdad como
// mapas de bits, una sola vez y fuera del navegador del móvil.
//
//   1. Abre la aplicación (src/) en Chromium, en la vista plana, y fotografía
//      cada uno de los once paneles de frente, con su aspecto real (fondo,
//      mandos, pines), a 2048 px de lado.
//   2. Pasa a píxeles las tres piezas del mueble (armario, pupitre desplegado y
//      reposabrazos) desde sus SVG, a 4096 px de ancho.
//   3. convertir.py las reduce a sus niveles de detalle, pone a la cara del
//      armario la luz de Ajustes (el velo, ya pintado) y las guarda en WebP.
//   4. Escribe escena.json: dónde va cada pieza (utils/muebleGeometry.js, la
//      misma cuenta que la aplicación, con la inclinación por defecto) y qué
//      imágenes tiene.
//
// Los PNG intermedios van a una carpeta de trabajo fuera del repo y se borran.
// Uso:  node design/zoom-general/techo/generar.mjs
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { execFileSync } from 'node:child_process';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { IDS_DE_PANEL, panelDe } from '../../../src/assets/js/utils/paneles.js';
import { describirEscena, NIVELES_PANEL, NIVELES_MUEBLE } from './escena.mjs';

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const RAIZ = path.resolve(AQUI, '../../..');
const WEB = path.join(RAIZ, 'src');
const DESTINO = path.join(WEB, 'pruebas/techo');
const TRABAJO = process.env.TRABAJO || path.join(os.homedir(), 'trabajo/SynthiGME-web/techo');
const LADO_PANEL = Math.max(...NIVELES_PANEL);
const ANCHO_MUEBLE = Math.max(...NIVELES_MUEBLE);
const PANELES = IDS_DE_PANEL;
const PIEZAS = { armario: 'mueble_armario.svg', pupitre: 'mueble_pupitre.svg', reposabrazos: 'mueble_reposabrazos.svg' };

const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.json': 'application/json', '.woff2': 'font/woff2',
  '.ttf': 'font/ttf', '.otf': 'font/otf', '.webmanifest': 'application/manifest+json', '.webp': 'image/webp' };
const srv = createServer(async (req, res) => {
  const url = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  const fich = path.join(WEB, url === '/' ? 'index.html' : url);
  let cuerpo;
  try { cuerpo = await readFile(fich); } catch { res.writeHead(404).end(); return; }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(fich)] || 'application/octet-stream' });
  res.end(cuerpo);
});
await new Promise(r => srv.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${srv.address().port}`;

await rm(TRABAJO, { recursive: true, force: true });
await mkdir(TRABAJO, { recursive: true });
await mkdir(path.join(DESTINO, 'img'), { recursive: true });

const navegador = await chromium.launch();
try {
  // ── Los paneles, de frente ──
  {
    const ctx = await navegador.newContext({
      viewport: { width: 1800, height: 1000 }, deviceScaleFactor: LADO_PANEL / 760, serviceWorkers: 'block'
    });
    await ctx.addInitScript(() => {
      localStorage.clear();
      localStorage.setItem('synthigme-telemetry-enabled', 'false'); localStorage.setItem('synthigme-encender-al-abrir', 'true'); localStorage.setItem('synthigme-invitacion-vista', 'true');
      localStorage.setItem('synthigme-language', 'es');
      localStorage.setItem('synthigme-modo-trabajo', 'zoom');
      localStorage.setItem('synthigme-vista-general', 'plana');
      // Con el aspecto de un aparato con tarjeta gráfica (aquí no la hay y saldría el modo ligero)
      localStorage.setItem('synthigme-efectos-forzados', 'quality');
    });
    const page = await ctx.newPage();
    const errores = [];
    page.on('pageerror', e => errores.push(e.message));
    await page.goto(`${base}/index.html`);
    await page.waitForFunction(() => document.querySelectorAll('.panel').length >= 11, null, { timeout: 30000 });
    await page.waitForTimeout(5000);
    await page.evaluate(() => document.querySelectorAll('.toast, .splash, #splash').forEach(e => e.remove()));
    if (await page.evaluate(() => document.body.classList.contains('render-performance'))) throw new Error('la página está en el modo ligero');
    // Como en el mueble: sin esquinas redondas ni sombra, a escala 1 y sin la vista lejana
    await page.addStyleTag({ content: `
      #viewportInner { transform: none !important; }
      #viewportInner > .panel { border-radius: 0 !important; box-shadow: none !important; }
    ` });
    await page.evaluate(() => document.body.classList.remove('is-low-zoom'));
    await page.waitForTimeout(1500);
    for (const id of PANELES) {
      // La página no se desplaza: cada panel se lleva a la esquina
      await page.evaluate((pid) => {
        const p = document.getElementById(pid);
        document.getElementById('viewportInner').style.setProperty('transform', `translate(${-p.offsetLeft}px, ${-p.offsetTop}px)`, 'important');
      }, id);
      await page.waitForTimeout(300);
      const caja = await page.locator(`#${id}`).boundingBox();
      if (!caja || Math.abs(caja.width - 760) > 1 || Math.abs(caja.height - panelDe(id).alto) > 1) {
        throw new Error(`${id}: se esperaba un panel de 760 × ${panelDe(id).alto} y mide ${caja?.width} × ${caja?.height}`);
      }
      // Nada encima del panel (un aviso, un velo): lo de arriba en su centro tiene que ser suyo
      const limpio = await page.evaluate((pid) => {
        const p = document.getElementById(pid);
        const r = p.getBoundingClientRect();
        return p.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2));
      }, id);
      if (!limpio) throw new Error(`${id}: hay algo encima del panel`);
      await page.locator(`#${id}`).screenshot({ path: path.join(TRABAJO, `${id}.png`), omitBackground: true });
      console.log(`fotografiado ${id}`);
    }
    if (errores.length) throw new Error(`errores de la página: ${errores.join(' | ')}`);
    await ctx.close();
  }

  // ── Las piezas del mueble, desde sus SVG ──
  for (const [nombre, svg] of Object.entries(PIEZAS)) {
    const texto = await readFile(path.join(WEB, 'assets/panels', svg), 'utf8');
    const m = texto.match(/<svg[^>]*\swidth="([\d.]+)"[^>]*\sheight="([\d.]+)"/);
    if (!m) throw new Error(`${svg}: sin tamaño`);
    const [ancho, alto] = [Number(m[1]), Number(m[2])];
    // A escala 1 en la página y con los píxeles del dispositivo dando el tamaño final
    const ctx = await navegador.newContext({
      viewport: { width: Math.ceil(ancho), height: Math.ceil(alto) }, deviceScaleFactor: ANCHO_MUEBLE / ancho
    });
    const page = await ctx.newPage();
    await page.setContent(`<body style="margin:0;background:transparent">
      <img id="p" src="${base}/assets/panels/${svg}" style="display:block;width:${ancho}px;height:${alto}px"></body>`);
    await page.waitForFunction(() => document.getElementById('p').complete && document.getElementById('p').naturalWidth > 0);
    await page.locator('#p').screenshot({ path: path.join(TRABAJO, `${nombre}.png`), omitBackground: true });
    console.log(`pasado a píxeles ${nombre} (${ancho} × ${alto})`);
    await ctx.close();
  }
} finally {
  await navegador.close();
  srv.close();
}

// ── Niveles de detalle, la luz del armario y WebP ──
const escena = describirEscena();
execFileSync('python3', [path.join(AQUI, 'convertir.py'), TRABAJO, path.join(DESTINO, 'img'), JSON.stringify({
  paneles: PANELES, nivelesPanel: NIVELES_PANEL, nivelesMueble: NIVELES_MUEBLE,
  conVelo: escena.piezas.filter(p => p.velo).map(p => p.id), luz: escena.luz
})], { stdio: 'inherit' });

await writeFile(path.join(DESTINO, 'escena.json'), JSON.stringify(escena, null, 1) + '\n', 'utf8');
await rm(TRABAJO, { recursive: true, force: true });
console.log(`escena.json e imágenes en ${path.relative(RAIZ, DESTINO)}/`);
