#!/usr/bin/env node
// La vista de dos versiones de la web, comparada punto a punto: en ventanas y en zoom, con ratón y al tacto,
// en calidad y en rendimiento. De paso, lo que cuestan refreshMetrics() y el aviso que quita los carteles.
// Uso:  ANTES=/ruta/src AHORA=/ruta/src SALIDA=/ruta node design/zoom-general/comparar_vista.mjs
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.webp': 'image/webp', '.json': 'application/json', '.woff2': 'font/woff2', '.wasm': 'application/wasm' };
const servir = (web) => new Promise((r) => {
  const s = createServer(async (req, res) => {
    const url = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    try {
      const cuerpo = await readFile(path.join(web, url === '/' ? 'index.html' : url));
      res.writeHead(200, { 'Content-Type': MIME[path.extname(url)] || (url === '/' ? 'text/html' : 'application/octet-stream') }).end(cuerpo);
    } catch { res.writeHead(404).end(); }
  });
  s.listen(0, '127.0.0.1', () => r(s));
});
const espera = (ms) => new Promise(r => setTimeout(r, ms));
const { ANTES, AHORA, SALIDA } = process.env;
const CASOS = [
  { nombre: 'ventanas-raton', modo: 'pip' }, { nombre: 'ventanas-tacto', modo: 'pip', tacto: true },
  { nombre: 'ventanas-rendimiento', modo: 'pip', efectos: 'performance' },
  { nombre: 'zoom-sin-webgl-tacto', modo: 'zoom', tacto: true }, { nombre: 'zoom-sin-webgl-rendimiento', modo: 'zoom', efectos: 'performance' },
  { nombre: 'zoom-webgl-tacto', modo: 'zoom', tacto: true, webgl: true },
].filter(c => !process.env.SOLO || process.env.SOLO.split(',').includes(c.nombre));
const navegador = await chromium.launch();
let mal = 0;

async function pasar(servidor, caso, version) {
  const ctx = await navegador.newContext({ viewport: caso.tacto ? { width: 764, height: 390 } : { width: 1280, height: 800 }, hasTouch: !!caso.tacto, isMobile: !!caso.tacto, serviceWorkers: 'block' });
  await ctx.addInitScript((c) => {
    const p = (k, v) => localStorage.setItem(`synthigme-${k}`, v);
    p('efectos-forzados', c.efectos || 'quality'); p('telemetry-enabled', 'false'); p('encender-al-abrir', 'true'); p('invitacion-vista', 'true');
    p('language', 'es'); p('modo-trabajo', c.modo); p('vista-hibrida', c.webgl ? '1' : '0');
    const { dispatchEvent } = Document.prototype.__proto__.__proto__;
    window.__avisos = { n: 0, ms: 0 };
    document.dispatchEvent = function (e) {
      if (e.type !== 'synth:dismissTooltips') return dispatchEvent.call(this, e);
      const t = performance.now(); const r = dispatchEvent.call(this, e);
      window.__avisos.n++; window.__avisos.ms += performance.now() - t; return r;
    };
  }, caso);
  const page = await ctx.newPage();
  const errores = [];
  page.on('pageerror', e => errores.push(e.message));
  await page.goto(`http://127.0.0.1:${servidor.address().port}/?perf=1`);
  await page.waitForFunction(() => window.__synthAnimateToPanel && window._synthApp && !document.querySelector('#splash, .splash'), null, { timeout: 120000 });
  await page.addStyleTag({ content: '*, *::before, *::after { animation: none !important; transition: none !important; } .toast, .orientation-hint { display: none !important; }' });
  await espera(9000);
  const fotos = {};
  const foto = async (n) => {
    fotos[n] = await page.screenshot();
    if (SALIDA) await writeFile(path.join(SALIDA, `${caso.nombre}-${n}-${version}.png`), fotos[n]);
  };
  await foto('general');
  await page.evaluate(() => window.__synthAnimateToPanel('panel-3', { sinViaje: true }));
  await espera(4000); await foto('panel3');
  await page.evaluate(() => { const o = document.getElementById('viewportOuter'); o.dispatchEvent(new WheelEvent('wheel', { deltaX: 900, deltaY: -300, clientX: 300, clientY: 200, bubbles: true, cancelable: true })); });
  await espera(4000); await foto('borde');
  await page.evaluate(() => window.__synthAnimateToPanel(null, { sinViaje: true }));
  await espera(4000); await foto('vuelta');
  // Cincuenta pasos de rueda acercando, uno por fotograma, y cincuenta moviendo
  const coste = await page.evaluate(async () => {
    const o = document.getElementById('viewportOuter');
    window.__synthPerf?.reset?.(); window.__avisos = { n: 0, ms: 0 };
    const veces = { getBoundingClientRect: 0 }; const de = o.getBoundingClientRect;
    o.getBoundingClientRect = function () { veces.getBoundingClientRect++; return de.call(this); };
    const t0 = performance.now();
    for (let i = 0; i < 100; i++) {
      o.dispatchEvent(new WheelEvent('wheel', { deltaX: i < 50 ? 0 : 6, deltaY: i < 50 ? -12 : 4, ctrlKey: i < 50, clientX: 300, clientY: 200, bubbles: true, cancelable: true }));
      await new Promise(requestAnimationFrame);
    }
    const ms = performance.now() - t0;
    const r = await window.__synthPerf.exportSummary({ label: 'x' });
    const buscar = (x, k) => { if (!x || typeof x !== 'object') return null; if (x[k]) return x[k]; for (const v of Object.values(x)) { const y = buscar(v, k); if (y) return y; } return null; };
    return { ms: Math.round(ms), veces, avisos: window.__avisos, metricas: buscar(r.durations || r, 'viewport.refreshMetrics'), dibujo: buscar(r.durations || r, 'viewport.render'), lienzo: !!document.getElementById('canvasBg') };
  });
  console.log(`     ${caso.nombre} (${version}): ${JSON.stringify(coste)}${errores.length ? ` ERRORES ${errores.join(' | ')}` : ''}`);
  if (errores.length) mal++;
  await ctx.close();
  return fotos;
}

const [a, b] = [await servir(ANTES), await servir(AHORA)];
const mesa = await (await navegador.newContext()).newPage();
for (const caso of CASOS) {
  const [antes, ahora] = [await pasar(a, caso, 'antes'), await pasar(b, caso, 'ahora')];
  for (const n of Object.keys(antes)) {
    const r = await mesa.evaluate(async ([x, y]) => {
      const leer = async (d) => { const i = new Image(); i.src = `data:image/png;base64,${d}`; await i.decode(); const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const k = c.getContext('2d'); k.drawImage(i, 0, 0); return k.getImageData(0, 0, c.width, c.height).data; };
      const [p, q] = [await leer(x), await leer(y)];
      let distintos = 0; let peor = 0;
      for (let i = 0; i < p.length; i++) { const d = Math.abs(p[i] - q[i]); if (d) distintos++; if (d > peor) peor = d; }
      return { distintos, peor, de: p.length };
    }, [antes[n].toString('base64'), ahora[n].toString('base64')]);
    if (r.distintos) mal++;
    console.log(`${r.distintos ? 'MAL ' : 'BIEN'}  ${caso.nombre}, ${n}: ${r.distintos} valores distintos de ${r.de} (peor ${r.peor})`);
  }
}
await navegador.close(); a.close(); b.close();
process.exit(mal ? 1 : 0);
