#!/usr/bin/env node
// La foto de un trozo (utils/instantaneaPanel.js, fotografiarTrozo) contra la del panel entero:
// por cada mando de cada panel, el rectángulo que se rehace al moverlo tiene que salir con los
// mismos píxeles que en la foto entera. Y cuánto cuestan las dos, con su parón más largo.
// Uso:  node design/zoom-general/comparar_trozos.mjs [chromium|firefox] [frenado=1] [carpeta]
//       TARJETA=1: con los lienzos en la tarjeta gráfica (de mentira), como en un móvil | RAIZ_WEB=…
//       con carpeta, deja ahí los tres peores trozos (entera | trozo)
import { chromium, firefox } from 'playwright';
import { createServer } from 'node:http';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const { TARJETA, RAIZ_WEB } = process.env;
const WEB = RAIZ_WEB || path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../src');
const [QUE = 'chromium', FRENO = '1', SALIDA] = process.argv.slice(2);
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
const navegador = await (QUE === 'firefox' ? firefox : chromium).launch(TARJETA ? { args: ['--ignore-gpu-blocklist', '--enable-gpu-rasterization',
  '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-software-compositing-fallback'] } : {});
const ctx = await navegador.newContext({ viewport: { width: 1280, height: 720 }, serviceWorkers: 'block' });
await ctx.addInitScript(() => {
  localStorage.setItem('synthigme-telemetry-enabled', 'false'); localStorage.setItem('synthigme-encender-al-abrir', 'true'); localStorage.setItem('synthigme-invitacion-vista', 'true');
  localStorage.setItem('synthigme-language', 'es');
  localStorage.setItem('synthigme-modo-trabajo', 'zoom');
});
const page = await ctx.newPage();
await page.goto(`http://127.0.0.1:${srv.address().port}/index.html`);
await page.waitForFunction(() => document.querySelectorAll('.panel').length >= 7, null, { timeout: 60000 });
await page.waitForTimeout(8000);
// Plano: con perspectiva no hay rectángulos que valgan, y ahí se hace la foto entera
await page.evaluate(() => window.__synthAnimateToPanel('panel-3', 200));
const plano = () => page.waitForFunction(() => {
  const e = window.__synthVistaHibrida?.estado();
  const r = document.getElementById('panel-output').getBoundingClientRect();
  return e?.fondosListos && e.alDia === 11 && !e.borradores && !e.moviendo && !e.enseñando && Math.abs(r.width / r.height - 1) < 0.001;
}, null, { timeout: 60000 });
await page.waitForTimeout(1000);
await plano();
if (QUE === 'chromium') await (await ctx.newCDPSession(page)).send('Emulation.setCPUThrottlingRate', { rate: Number(FRENO) });
const r = await page.evaluate(async () => {
  const f = (await import('/assets/js/utils/instantaneaPanel.js')).crearFotografo();
  // El de rectangulosCambiados (ui/instantaneasPaneles.js): lo que cambia, lo que lo contiene y un margen
  const mismoTrozo = (p, el) => {
    const de = p.getBoundingClientRect();
    const k = p.offsetWidth / de.width;
    const cs = (el.parentElement === p ? [el] : [el, el.parentElement]).map(e => e.getBoundingClientRect()).filter(c => c.width || c.height);
    const [x0, y0] = [Math.min(...cs.map(c => c.left)), Math.min(...cs.map(c => c.top))];
    const [x1, y1] = [Math.max(...cs.map(c => c.right)), Math.max(...cs.map(c => c.bottom))];
    return { x: (x0 - de.left) * k - 6, y: (y0 - de.top) * k - 6, ancho: (x1 - x0) * k + 12, alto: (y1 - y0) * k + 12 };
  };
  let mayor = 0; let antes = 0;
  const canal = new MessageChannel();
  canal.port1.onmessage = () => { const t = performance.now(); mayor = Math.max(mayor, t - antes); antes = t; canal.port2.postMessage(0); };
  antes = performance.now(); canal.port2.postMessage(0);
  const MANDOS = '.knob-inner, .knob, input, select, button, .matrix-pines, [class*="needle"], [class*="toggle"], [class*="switch"], [class*="pad"], [class*="display"]';
  const filas = []; const peores = [];
  for (const id of ['panel-1', 'panel-2', 'panel-3', 'panel-4', 'panel-5', 'panel-6', 'panel-output']) {
    const p = document.getElementById(id);
    await f.fotografiar(p, 1, { paraTextura: true });
    mayor = 0;
    let t = performance.now();
    const entera = await f.fotografiar(p, 2, { paraTextura: true, esperar: () => {} });
    const enteraMs = performance.now() - t;
    const enteraParon = mayor;
    const cx = entera.getContext('2d', { willReadFrequently: true });
    const ms = []; const parones = [];
    let mal = 0; let peor = 0; let area = 0; let n = 0;
    const vistos = new Set();
    for (const el of p.querySelectorAll(MANDOS)) {
      const z = mismoTrozo(p, el);
      const firma = [z.x, z.y, z.ancho, z.alto].map(Math.round).join();
      if (!(z.ancho > 12) || z.x > p.offsetWidth || z.y > p.offsetHeight || vistos.has(firma)) continue;
      vistos.add(firma);
      mayor = 0; antes = t = performance.now();
      const { lienzo, x, y } = await f.fotografiarTrozo(p, 2, z);
      const de = lienzo.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, lienzo.width, lienzo.height).data;
      ms.push(performance.now() - t);
      await new Promise(r => setTimeout(r, 0));
      parones.push(mayor);
      const a = cx.getImageData(x, y, lienzo.width, lienzo.height).data;
      let distintos = 0; let m = 0;
      for (let i = 0; i < a.length; i++) { const d = Math.abs(a[i] - de[i]); if (d > 8) distintos++; if (d > m) m = d; }
      n++; area += lienzo.width * lienzo.height;
      if (distintos) mal++;
      peor = Math.max(peor, m);
      if (distintos) {
        const c = document.createElement('canvas'); c.width = lienzo.width * 2 + 8; c.height = lienzo.height;
        const cc = c.getContext('2d'); cc.drawImage(entera, x, y, lienzo.width, lienzo.height, 0, 0, lienzo.width, lienzo.height); cc.drawImage(lienzo, lienzo.width + 8, 0);
        peores.push({ que: `${id} ${el.tagName}.${String(el.className?.baseVal ?? el.className).split(' ').join('.')} ${firma}`, distintos, de: a.length, m, png: c.toDataURL() });
        peores.sort((p, q) => q.distintos - p.distintos); peores.length = Math.min(peores.length, 12);
      }
    }
    const en = (l, q) => Math.round(l.sort((a, b) => a - b)[Math.floor((l.length - 1) * q)]);
    filas.push(`${id.padEnd(13)} entera ${Math.round(enteraMs)} ms, parón ${Math.round(enteraParon)}  |  ${n} trozos (${(100 * area / n / entera.width / entera.height).toFixed(1)} % de media): ${en(ms, 0.5)} ms (la peor, ${en(ms, 1)}), parón ${en(parones, 0.5)} (el peor, ${en(parones, 1)})  |  distintos ${mal}, diferencia mayor ${peor}`);
  }
  return { filas, peores };
});
console.log(r.filas.join('\n'));
for (const [i, p] of r.peores.entries()) {
  console.log(`   ${p.que}: ${p.distintos} valores de ${p.de}, hasta ${p.m}`);
  if (SALIDA && i < 3) await writeFile(path.join(SALIDA, `trozo-${i}.png`), Buffer.from(p.png.split(',')[1], 'base64'));
}
await navegador.close();
srv.close();
