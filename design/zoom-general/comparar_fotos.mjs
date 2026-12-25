#!/usr/bin/env node
// Dos versiones de utils/instantaneaPanel.js, cara a cara: la foto de cada panel tiene que ser
// la misma, y esto dice cuánto pesa su SVG, cuánto tarda y el parón más largo que da.
// Sirve src/ y, en /otra.js, la versión con la que se compara.
// Uso:  git show <commit>:src/assets/js/utils/instantaneaPanel.js > <carpeta>/otra.js
//       node design/zoom-general/comparar_fotos.mjs <carpeta>/otra.js [chromium|firefox] [frenado=4]
import { chromium, firefox } from 'playwright';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const WEB = path.join(RAIZ, 'src');
const [OTRA, QUE = 'chromium', FRENO = '4'] = process.argv.slice(2);
if (!OTRA) throw new Error('falta la otra versión de instantaneaPanel.js');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.json': 'application/json', '.woff2': 'font/woff2', '.wasm': 'application/wasm' };
const srv = createServer(async (req, res) => {
  const url = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  const fich = url === '/otra.js' ? OTRA : path.join(WEB, url === '/' ? 'index.html' : url);
  try {
    const cuerpo = await readFile(fich);
    res.writeHead(200, { 'Content-Type': MIME[path.extname(fich)] || 'application/octet-stream' });
    res.end(cuerpo);
  } catch { res.writeHead(404).end(); }
});
await new Promise(r => srv.listen(0, '127.0.0.1', r));
const navegador = await (QUE === 'firefox' ? firefox : chromium).launch();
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
if (QUE === 'chromium') await (await ctx.newCDPSession(page)).send('Emulation.setCPUThrottlingRate', { rate: Number(FRENO) });
const r = await page.evaluate(async () => {
  const vs = { otra: (await import('/otra.js')).crearFotografo(), esta: (await import('/assets/js/utils/instantaneaPanel.js')).crearFotografo() };
  const paneles = ['panel-1', 'panel-2', 'panel-3', 'panel-4', 'panel-5', 'panel-6', 'panel-output'];
  const B = window.Blob;
  let peso = 0;
  window.Blob = function (a, o) { if (o?.type === 'image/svg+xml' && typeof a[0] === 'string') peso = a[0].length; return new B(a, o); };
  let mayor = 0;
  let antes = 0;
  const canal = new MessageChannel();
  canal.port1.onmessage = () => { const t = performance.now(); mayor = Math.max(mayor, t - antes); antes = t; canal.port2.postMessage(0); };
  const filas = [];
  for (const id of paneles) {
    const p = document.getElementById(id);
    const fila = { id };
    const puntos = {}; let c;
    for (const [k, f] of Object.entries(vs)) {
      await f.fotografiar(p, 1, { paraTextura: true, esperar: () => {} });
      const ms = [];
      const paron = [];
      for (let i = 0; i < 3; i++) {
        mayor = 0; antes = performance.now();
        if (!i) canal.port2.postMessage(0);
        const t = performance.now();
        c = await f.fotografiar(p, 2, { paraTextura: true, esperar: () => {} });
        ms.push(performance.now() - t);
        paron.push(mayor);
      }
      const de = (l) => Math.round(l.sort((a, b) => a - b)[1]);
      fila[k] = { KB: Math.round(peso / 1024), ms: de(ms), paron: de(paron) };
      puntos[k] = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    }
    const [a, b] = [puntos.otra, puntos.esta];
    let suma = 0; let peor = 0; let distintos = 0; let costura = 0;
    for (let i = 0; i < a.length; i++) { const d = Math.abs(a[i] - b[i]); suma += d; if (d > peor) peor = d; if (d > 8) { distintos++; const f = Math.floor(i / 4 / c.width) % 128; if (f === 0 || f === 127) costura++; } }
    fila.diferencia = `media ${(suma / a.length).toFixed(4)}, mayor ${peor}, valores que cambian ${distintos} de ${a.length} (${costura} en el borde de una franja; al azar serían ${Math.round(distintos / 64)})`;
    filas.push(fila);
  }
  return filas;
});
for (const f of r) {
  const v = (x) => `${String(x.KB).padStart(5)} KB ${String(x.ms).padStart(5)} ms, parón ${String(x.paron).padStart(4)} ms`;
  console.log(`${f.id.padEnd(13)} la otra ${v(f.otra)}  |  esta ${v(f.esta)}  |  ${f.diferencia}`);
}
await navegador.close();
srv.close();
