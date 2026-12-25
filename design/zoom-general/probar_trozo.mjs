#!/usr/bin/env node
// Al soltar un mando, de la textura de su panel se rehace solo el trozo (ESTUDIO.md, «Novena
// vuelta»). Gira mandos al azar con el dedo en varios paneles y comprueba que:
//   1. la textura está al día mucho antes de lo que tardaba la foto entera, sin hacer ninguna;
//   2. lo que hay en la tarjeta es lo mismo que una foto entera hecha ahora;
//   3. un arrastre que empieza entonces esconde el panel (no va vivo).
// Sale con 1 si algo falla, y dice en qué piezas del panel está lo que no casa.
// Uso:  [PANELES=panel-2,panel-5] node design/zoom-general/probar_trozo.mjs [frenado=4]
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const WEB = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../src');
const FRENO = Number(process.argv[2] || 4);
/** Desde que se levanta el dedo, en ms y sin frenar. La foto entera esperaba 1200 y luego tardaba. */
const TOPE_MS = 400;
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.json': 'application/json', '.woff2': 'font/woff2', '.wasm': 'application/wasm' };
const srv = createServer(async (req, res) => {
  const url = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  const fich = path.join(WEB, url === '/' ? 'index.html' : url);
  try {
    const cuerpo = await readFile(fich);
    res.writeHead(200, { 'Content-Type': MIME[path.extname(fich)] || 'application/octet-stream' });
    res.end(cuerpo);
  } catch { res.writeHead(404).end(); }
});
await new Promise(r => srv.listen(0, '127.0.0.1', r));
const navegador = await chromium.launch();
const ctx = await navegador.newContext({ viewport: { width: 764, height: 324 }, deviceScaleFactor: 1, hasTouch: true, isMobile: true, serviceWorkers: 'block' });
await ctx.addInitScript(() => {
  localStorage.setItem('synthigme-efectos-forzados', 'quality');
  localStorage.setItem('synthigme-telemetry-enabled', 'false'); localStorage.setItem('synthigme-encender-al-abrir', 'true'); localStorage.setItem('synthigme-invitacion-vista', 'true');
  localStorage.setItem('synthigme-language', 'es');
  localStorage.setItem('synthigme-modo-trabajo', 'zoom');
  localStorage.setItem('synthigme-cabeceras-fijas', 'true');
  // Lo que va a la tarjeta, apuntado en lienzos 2D: de la textura no se puede leer sin estorbar
  const P = WebGL2RenderingContext.prototype;
  let atada = null;
  window.__texturas = new Map();
  const { bindTexture, texImage2D, texSubImage2D } = P;
  P.bindTexture = function (q, t) { atada = t; return bindTexture.call(this, q, t); };
  P.texImage2D = function (...a) {
    const f = a.at(-1);
    if (f instanceof HTMLCanvasElement) { const c = document.createElement('canvas'); c.width = f.width; c.height = f.height; c.getContext('2d').drawImage(f, 0, 0); window.__texturas.set(atada, c); window.__enteras = (window.__enteras || 0) + 1; }
    return texImage2D.apply(this, a);
  };
  P.texSubImage2D = function (...a) {
    const f = a.at(-1);
    if (f.className === 'gould-screen') return texSubImage2D.apply(this, a); // el tubo va aparte (ui/capasVivas.js)
    const cx = window.__texturas.get(atada).getContext('2d');
    cx.clearRect(a[2], a[3], f.width, f.height); cx.drawImage(f, a[2], a[3]);
    window.__trozos = (window.__trozos || 0) + 1; window.__ultima = window.__texturas.get(atada);
    return texSubImage2D.apply(this, a);
  };
});
const page = await ctx.newPage();
const errores = [];
page.on('console', m => { if (/InstantaneasPaneles|VistaHibrida/.test(m.text())) errores.push(m.text()); });
page.on('pageerror', e => errores.push(e.message));
await page.goto(`http://127.0.0.1:${srv.address().port}/index.html`);
const espera = (ms) => new Promise(r => setTimeout(r, ms));
const parada = () => page.waitForFunction(() => {
  const e = window.__synthVistaHibrida?.estado();
  return e?.fondosListos && e.alDia === 11 && !e.borradores && !e.moviendo && !e.enseñando;
}, null, { timeout: 60000 });
await parada();
await page.evaluate(() => document.querySelectorAll('.toast, .orientation-hint, .splash, #splash').forEach(e => e.remove()));
const cdp = await ctx.newCDPSession(page);
const dedos = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map((p, id) => ({ ...p, id })) });
let mal = 0;
const decir = (bien, que) => { if (!bien) mal++; console.log(`${bien ? 'BIEN' : 'MAL '}  ${que}`); };

for (const panel of (process.env.PANELES || 'panel-1,panel-2,panel-3,panel-4,panel-5,panel-6,panel-output').split(',')) {
  await page.evaluate((p) => window.__synthAnimateToPanel(p, 200), panel);
  await espera(900);
  await parada();
  await espera(2500);
  await parada();
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: FRENO });
  const matriz = panel === 'panel-5' || panel === 'panel-6';
  const candidatos = matriz ? [] : await page.evaluate((id) => [...document.querySelectorAll(`#${id} .knob:has(> .knob-inner)`)]
    .map(e => ({ e, r: e.getBoundingClientRect() })).map(({ e, r }) => ({ e, x: r.left + r.width / 2, y: r.top + r.height / 2 }))
    .filter(q => q.y > 60 && q.y < 250 && q.x > 60 && q.x < 700 && q.e.contains(document.elementFromPoint(q.x, q.y))).map(({ x, y }) => ({ x, y })), panel);
  const elegidos = [0, 0.4, 0.8].map(k => candidatos[Math.floor(k * candidatos.length)]).filter((c, i, l) => c && l.indexOf(c) === i);
  // Un deslizador no deja su valor en el DOM: que la foto del trozo lo lleve
  if (panel === 'panel-output') {
    elegidos.push(await page.evaluate(() => [...document.querySelectorAll('#panel-output input[type=range]')].map(e => {
      const r = e.getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.bottom - r.height * (0.06 + 0.88 * (e.value - e.min) / (e.max - e.min)) };
    })[3]));
  }
  // En una matriz, dos pines: el segundo se pone y se quita
  if (matriz) {
    for (let i = 0; i < 14 && elegidos.length < 2; i++) {
      const q = { x: 300 + 17 * i, y: 130 + 9 * i };
      const toque = async () => { await dedos('touchStart', [q]); await espera(60); await dedos('touchEnd', []); await espera(700); };
      const hay = () => page.evaluate((id) => document.querySelectorAll(`#${id} .pin-btn.active`).length, panel);
      // No en todos los puntos se puede poner un pin: elegirlo, ponerlo y quitarlo
      const n = await hay();
      await toque(); await toque();
      if (await hay() === n) continue;
      await toque();
      elegidos.push(q);
    }
    await parada();
    if (elegidos[1]) elegidos.push(elegidos[1]);
  }
  if (!elegidos.length) { decir(false, `${panel}: ninguna perilla a la vista`); continue; }
  const antes = await page.evaluate(() => [window.__enteras, window.__trozos || 0]);
  const tardan = [];
  for (const p of elegidos) {
    // El primer toque enciende el mando o elige el pin; el del pin ya elegido lo pondría
    const yaElegido = matriz && await page.evaluate(({ x, y }) => {
      const r = document.querySelector('.pin-btn.is-tooltip-target')?.getBoundingClientRect();
      return !!r && Math.hypot(r.x + r.width / 2 - x, r.y + r.height / 2 - y) < r.width;
    }, p);
    if (!yaElegido) { await dedos('touchStart', [p]); await espera(60); await dedos('touchEnd', []); await espera(matriz ? 700 : 350); }
    await dedos('touchStart', [p]);
    // Hacia donde haya sitio: la que está en un tope no se movería hacia ese lado
    const tope = await page.evaluate(({ x, y }) => {
      const mando = document.elementFromPoint(x, y)?.closest('[aria-valuenow]');
      const de = (cual) => Number(mando?.getAttribute(`aria-value${cual}`));
      return !mando ? '' : de('now') <= de('min') ? 'abajo' : de('now') >= de('max') ? 'arriba' : '';
    }, p);
    const arriba = tope === 'abajo' || (p.y > 150 && tope !== 'arriba');
    if (!matriz) for (let i = 1; i <= 12; i++) { await dedos('touchMove', [{ x: p.x, y: p.y + (arriba ? -3 : 3) * i }]); await espera(16); }
    await page.evaluate(() => {
      window.__tarda = new Promise((listo) => window.addEventListener('pointerup', () => {
        const t = performance.now();
        // El pin se pone con el click, después del pointerup
        let sucia = false;
        (function mirar() { const s = window.__synthVistaHibrida.estado().alDia < 11; sucia ||= s; if (!s && (sucia || performance.now() - t > 1500)) listo({ ms: performance.now() - t, sucia }); else setTimeout(mirar, 5); })();
      }, { once: true }));
    });
    await dedos('touchEnd', []);
    tardan.push(await page.evaluate(() => window.__tarda));
  }
  const [enteras, trozos] = await page.evaluate(() => [window.__enteras, window.__trozos || 0]);
  decir(tardan.every(t => t.sucia), `${panel}: los ${elegidos.length} mandos se han movido`);
  decir(enteras === antes[0] && trozos > antes[1], `${panel}: ${trozos - antes[1]} trozos y ${enteras - antes[0]} fotos enteras`);
  decir(Math.max(...tardan.map(t => t.ms)) < TOPE_MS * Math.max(1, FRENO / 2), `${panel}: al día a los ${tardan.map(t => Math.round(t.ms)).join(', ')} ms de levantar el dedo`);
  // Un arrastre ahora: el panel se esconde
  await dedos('touchStart', [{ x: 400, y: 290 }]);
  for (let i = 1; i <= 8; i++) { await dedos('touchMove', [{ x: 400 - 8 * i, y: 290 }]); await espera(16); }
  const enMarcha = await page.evaluate(() => window.__synthVistaHibrida.estado());
  decir(enMarcha.moviendo && !enMarcha.vivos.length, `${panel}: al arrastrar, vivos: ${enMarcha.vivos.join(', ') || 'ninguno'}`);
  await dedos('touchEnd', []);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  const dif = await page.evaluate(async (id) => {
    const { crearFotografo } = await import('/assets/js/utils/instantaneaPanel.js');
    const tex = window.__ultima;
    // Lo mismo que limpia la vista: lo que se enciende un momento
    const { quitarLoVivo } = await import('/assets/js/ui/capasVivas.js');
    const { cabecerasEnSuSitio } = await import('/assets/js/ui/cabecerasMatriz.js');
    const limpiar = (c) => { quitarLoVivo(c); cabecerasEnSuSitio(c); for (const e of c.querySelectorAll('.is-tooltip-active, .is-tooltip-target, .brillo-aparte, .glow-flash, .signal-flow-active')) e.classList.remove('is-tooltip-active', 'is-tooltip-target', 'brillo-aparte', 'glow-flash'); };
    const f = await crearFotografo().fotografiar(document.getElementById(id), 2, { paraTextura: true, limpiar, esperar: () => {} });
    const [a, b] = [tex, f].map(c => c.getContext('2d').getImageData(0, 0, c.width, c.height).data);
    let n = 0; let gordos = 0;
    // Dónde cae lo que cambia, en celdas de 40 px de la textura
    const celdas = new Map();
    for (let i = 0; i < a.length; i++) {
      const d = Math.abs(a[i] - b[i]);
      if (d > 90) gordos++;
      if (d <= 8) continue;
      n++;
      const p = i >> 2;
      const k = `${Math.floor((p % tex.width) / 40)},${Math.floor(Math.floor(p / tex.width) / 40)}`;
      celdas.set(k, (celdas.get(k) || 0) + 1);
    }
    // Y qué pieza del panel hay ahí
    const de = document.getElementById(id).getBoundingClientRect();
    const donde = new Map();
    for (const [k, v] of celdas) {
      const [cx, cy] = k.split(',').map(Number);
      const e = document.elementFromPoint(de.left + (cx * 40 + 20) * de.width / tex.width, de.top + (cy * 40 + 20) * de.height / tex.height);
      const nombre = e ? e.tagName.toLowerCase() + (e.id ? `#${e.id}` : '') + (typeof e.className === 'string' && e.className ? `.${e.className.trim().split(/\s+/).join('.')}` : '') : 'fuera de la vista';
      donde.set(nombre, (donde.get(nombre) || 0) + v);
    }
    return { n, gordos, de: a.length, donde: [...donde].sort((x, y) => y[1] - x[1]).slice(0, 5).map(([q, v]) => `${v} en ${q}`) };
  }, panel);
  // El suavizado de los filos cambia un poco según por dónde se recorte; un mando mal puesto, mucho más
  const igual = dif.gordos === 0 && dif.n < 6000;
  decir(igual, `${panel}: en la tarjeta, lo mismo que en una foto entera (${dif.n} valores de ${dif.de} cambian algo; ${dif.gordos}, mucho)`);
  if (!igual) console.log(`      lo que no casa: ${dif.donde.join('; ')}`);
}
decir(!errores.length, `sin errores en la consola${errores.length ? `: ${errores.join(' | ')}` : ''}`);
await navegador.close();
srv.close();
process.exit(mal ? 1 : 0);
