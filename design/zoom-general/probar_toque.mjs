#!/usr/bin/env node
// El mando que se toca justo después de un zoom se ve y se mueve al momento (estudio.md del
// mueble, «El mando tocado justo después del zoom»). Hace el zoom a un panel y, a distintas
// esperas desde que la escala se queda quieta, toca una perilla y luego la gira. Comprueba que:
//   1. el toque la enciende siempre, también si cae antes de que la vista se dé por parada
//      (su panel aún estaba en el lienzo y no oía: ese toque se perdía);
//   2. encendida, se ve: su panel va vivo en ese rectángulo, sin telón encima (con el telón de las
//      bandas ya puesto basta el halo, que va por encima; el telón se aparta enseguida);
//   3. no se pinta de golpe lo demás: ni al encenderla ni al girarla (el panel sigue por pintar
//      y las piezas del mueble, en el lienzo); la vista no se mueve y el valor cambia;
//   4. al soltarla y apagarse, lo nítido llega entero y sin recortes.
// Sale con 1 si algo falla, y con 2 si no ha llegado a probar el toque antes de parar.
// Los tiempos de verdad, en el móvil: medir_toque_movil.mjs.
// Uso:  [PANEL=panel-3] node design/zoom-general/probar_toque.mjs [frenado=4] [esperas=30,120,450,1000]
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const WEB = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../src');
const FRENO = Number(process.argv[2] || 4);
const ESPERAS = (process.argv[3] || '30,120,450,1000').split(',').map(Number);
const PANEL = process.env.PANEL || 'panel-3';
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

// Lo que se apunta en la página: cómo estaba la vista al caer cada dedo, y cada vez que algo se pinta de golpe
await page.evaluate((id) => {
  const p = document.getElementById(id);
  window.__caidas = [];
  // Antes que la vista: cómo estaba cuando cayó el dedo
  window.addEventListener('pointerdown', () => {
    const e = window.__synthVistaHibrida.estado();
    window.__caidas.push({ moviendo: e.moviendo, telon: e.telon, enLienzo: p.classList.contains('en-lienzo'), enPausa: p.classList.contains('en-pausa') });
  }, true);
  /** Cómo se ve ahora el mando que hay en ese punto. */
  window.__mirar = (x, y) => {
    const e = window.__synthVistaHibrida.estado();
    const c = p.getBoundingClientRect();
    const k = p.offsetWidth / c.width;
    const m = /inset\(([\d.]+)px ([\d.]+)px ([\d.]+)px ([\d.]+)px\)/.exec(p.style.clipPath);
    // ¿Cae el punto dentro de lo que se enseña del panel?
    const [px, py] = [(x - c.left) * k, (y - c.top) * k];
    const dentro = !m || (py >= +m[1] && px <= p.offsetWidth - m[2] && py <= p.offsetHeight - m[3] && px >= +m[4]);
    const vivo = !p.classList.contains('en-lienzo') && !p.classList.contains('en-pausa');
    const knob = [...p.querySelectorAll('.knob')].find(q => { const r = q.getBoundingClientRect(); return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom; });
    return {
      encendido: !!knob?.classList.contains('is-tooltip-active'),
      brillo: !!document.querySelector('.brillo-mando'),
      cartel: !!document.querySelector('.knob-tooltip'),
      seVe: vivo && dentro && !e.telon,
      recorte: !!m, alToque: (e.alToque || []).includes(id), porPintar: e.porPintar.includes(id), telon: e.telon, moviendo: e.moviendo,
      piezasEnLienzo: document.getElementById('viewportInner').classList.contains('solo-lienzo'),
      giro: knob?.querySelector('.knob-inner')?.style.transform || '',
      vista: JSON.stringify(window.__synthViewTransform)
    };
  };
  /** Se cumple `ms` después de que la escala deje de cambiar. */
  window.__trasElZoom = (ms) => new Promise((listo) => {
    let antes = null; let quieta = 0;
    (function mirar() {
      const s = window.__synthViewTransform?.scale;
      if (s !== antes) { antes = s; quieta = 0; } else if (++quieta === 2) { setTimeout(listo, Math.max(0, ms - 16)); return; }
      requestAnimationFrame(mirar);
    })();
  });
}, PANEL);

const lejos = async () => {
  await page.evaluate(() => { document.dispatchEvent(new CustomEvent('synth:dismissTooltips')); window.__synthAnimateToPanel(null, 200); });
  await espera(600);
  await parada();
};
// La perilla que se va a tocar: una del centro, a la vista con el panel ampliado
await page.evaluate((p) => window.__synthAnimateToPanel(p, 200), PANEL);
await espera(900);
await parada();
const q = await page.evaluate((id) => {
  const todas = [...document.querySelectorAll(`#${id} .knob:has(> .knob-inner)`)].map(e => ({ e, r: e.getBoundingClientRect() }))
    .map(({ e, r }) => ({ e, x: r.left + r.width / 2, y: r.top + r.height / 2 }))
    .filter(c => c.y > 110 && c.y < 240 && c.x > 100 && c.x < 660 && c.e.contains(document.elementFromPoint(c.x, c.y)));
  const c = todas[Math.floor(todas.length / 2)];
  return c && { x: c.x, y: c.y };
}, PANEL);
if (!q) { console.log(`MAL   ${PANEL}: ninguna perilla a la vista`); await navegador.close(); srv.close(); process.exit(1); }

let antesDeParar = 0;
for (const ms of ESPERAS) {
  await lejos();
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: FRENO });
  await page.evaluate(() => { window.__caidas.length = 0; });
  const zoom = page.evaluate(({ p, ms }) => { window.__synthAnimateToPanel(p, 400); return window.__trasElZoom(ms); }, { p: PANEL, ms });
  await espera(50);
  await zoom;
  // El toque
  await dedos('touchStart', [q]);
  await espera(60);
  await dedos('touchEnd', []);
  await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
  const caida = (await page.evaluate(() => window.__caidas))[0];
  const tras = await page.evaluate(({ x, y }) => window.__mirar(x, y), q);
  const como = caida.moviendo ? 'sin darse por parada' : caida.telon ? 'con el telón' : caida.enPausa ? 'preparado' : 'vivo';
  if (caida.moviendo) antesDeParar++;
  const de = `a ${ms} ms del zoom (${como})`;
  decir(tras.encendido && tras.brillo && tras.cartel, `${de}: el toque enciende el mando${tras.encendido ? '' : ' — NO, se ha perdido'}`);
  // Con el telón de las bandas puesto, encenderlo no lo quita (el halo y el cartelito van por encima): se quita al agarrarlo
  decir(tras.seVe || (caida.telon && tras.telon), `${de}: y se ve (${tras.telon ? 'el halo, sobre el telón' : tras.recorte ? 'panel en su trozo' : 'panel entero'})`);
  decir(!tras.porPintar || tras.piezasEnLienzo, `${de}: sin pintar lo demás de golpe`);
  // Encendido, se gira; mientras, nada más va a la tarjeta
  await espera(250);
  const antes = await page.evaluate(({ x, y }) => window.__mirar(x, y), q);
  await dedos('touchStart', [q]);
  for (let i = 1; i <= 12; i++) { await dedos('touchMove', [{ x: q.x, y: q.y - 3 * i }]); await espera(16); }
  await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
  const girando = await page.evaluate(({ x, y }) => window.__mirar(x, y), q);
  decir(girando.giro !== antes.giro && girando.vista === antes.vista, `${de}: gira (${antes.giro || '—'} → ${girando.giro || '—'}) y la vista no se mueve`);
  decir(girando.seVe, `${de}: girando se ve`);
  decir(girando.porPintar === antes.porPintar && girando.piezasEnLienzo === antes.piezasEnLienzo, `${de}: girar no pinta lo demás de golpe`);
  await dedos('touchEnd', []);
  await espera(300);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  // Apagado, lo nítido llega entero
  await page.evaluate(() => document.dispatchEvent(new CustomEvent('synth:dismissTooltips')));
  await parada();
  await page.waitForFunction((id) => { const e = window.__synthVistaHibrida.estado(); return e.vivos.includes(id) && !e.porPintar.length && !e.telon; }, PANEL, { timeout: 15000 }).catch(() => {});
  const fin = await page.evaluate(({ x, y }) => window.__mirar(x, y), q);
  decir(fin.seVe && !fin.recorte && !fin.porPintar && !fin.piezasEnLienzo, `${de}: al apagarlo, todo vivo y sin recortes`);
}
decir(!errores.length, `sin errores en la consola${errores.length ? `: ${errores.join(' | ')}` : ''}`);
await navegador.close();
srv.close();
if (!mal && !antesDeParar) { console.log('SIN PROBAR  ningún toque ha caído antes de darse la vista por parada: probar con esperas más cortas'); process.exit(2); }
process.exit(mal ? 1 : 0);
