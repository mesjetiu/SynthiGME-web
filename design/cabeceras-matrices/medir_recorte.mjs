#!/usr/bin/env node
// Lo que tarda `recortarPanel` (utils/bandasPanel.js) por banda en las matrices, antes y después de que
// las cabeceras se recortaran pieza a pieza (ESTUDIO.md de esta carpeta). Tandas alternas en la misma
// página, con las dos luces puestas; `con estilo` cuenta también lo que le deja por hacer al navegador.
//
// Uso:  ANTES=fichero.js node design/cabeceras-matrices/medir_recorte.mjs [parejas=20]
//   ANTES: el bandasPanel.js viejo (git show f6abe940^:src/assets/js/utils/bandasPanel.js)
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SRC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../src');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.json': 'application/json' };
const srv = createServer(async (req, res) => {
  const url = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  try {
    const cuerpo = await readFile(url.endsWith('/antes.js') ? process.env.ANTES : path.join(SRC, url === '/' ? 'index.html' : url));
    res.writeHead(200, { 'Content-Type': url === '/' ? 'text/html' : MIME[path.extname(url)] || 'application/octet-stream' });
    res.end(cuerpo);
  } catch { res.writeHead(404).end(); }
});
await new Promise((r) => srv.listen(Number(process.env.PUERTO || 9774), '127.0.0.1', r));
const nav = await chromium.launch({ args: ['--ignore-gpu-blocklist', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'] });
const ctx = await nav.newContext({ viewport: { width: 1000, height: 700 }, serviceWorkers: 'block' });
await ctx.addInitScript(() => {
  for (const [k, v] of Object.entries({ 'telemetry-enabled': 'false', 'encender-al-abrir': 'true', 'invitacion-vista': 'true', language: 'es' })) localStorage.setItem(`synthigme-${k}`, v);
});
const page = await ctx.newPage();
await page.goto(`http://127.0.0.1:${srv.address().port}/`);
await page.waitForFunction(() => window._synthApp?.largeMatrixAudio && document.querySelectorAll('.panel').length >= 7 && window.__synthVistaHibrida, null, { timeout: 90000 });
for (const id of ['panel-5', 'panel-6']) {
  await page.waitForFunction((x) => document.querySelector(`#${x} .matriz-cabeceras`), id, { timeout: 30000 });
  await page.waitForTimeout(1500);
  const r = await page.evaluate(async ({ id, parejas }) => {
    const [antes, ahora] = [await import('/assets/js/utils/antes.js'), await import('/assets/js/utils/bandasPanel.js')];
    const p = document.getElementById(id), VECES = 50, lado = p.offsetHeight;
    // Las dos luces a la vista, como si se hubieran tocado
    for (const el of p.querySelectorAll('.matriz-cabeceras > *')) el.style.display = 'block';
    const tanda = (m, estilo) => {
      const t = performance.now();
      for (let i = 0; i < VECES; i++) {
        m.recortarPanel(p, { desde: i * 3, hasta: lado * 0.4 + i * 3 });
        if (estilo) for (const el of p.querySelectorAll('.matriz-cabeceras, .matriz-cabeceras > *')) getComputedStyle(el).clipPath;
      }
      const ms = (performance.now() - t) / VECES;
      m.destaparPanel(p); p.offsetTop;
      return ms;
    };
    const med = (v) => v.sort((a, b) => a - b)[v.length >> 1];
    const sale = { piezas: p.querySelectorAll('.matriz-cabeceras > *').length, hijos: p.children.length };
    for (const estilo of [false, true]) {
      const v = { antes: [], ahora: [] };
      for (let i = 0; i < parejas; i++) for (const q of i % 2 ? ['antes', 'ahora'] : ['ahora', 'antes']) v[q].push(tanda(q === 'antes' ? antes : ahora, estilo));
      sale[estilo ? 'conEstilo' : 'sola'] = { antes: med(v.antes).toFixed(3), ahora: med(v.ahora).toFixed(3), peorAhora: v.ahora.at(-1).toFixed(3) };
    }
    return sale;
  }, { id, parejas: Number(process.argv[2] || 20) });
  console.log(id, JSON.stringify(r));
}
await nav.close();
srv.close();
