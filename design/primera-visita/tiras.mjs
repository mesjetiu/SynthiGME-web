// La carga en viñetas, antes y ahora, en una página para verla de un vistazo.
//   node design/primera-visita/tiras.mjs <carpeta antes> <carpeta ahora> <salida>
import { createRequire } from 'node:module';
import fs from 'node:fs/promises';
import { servir } from './servidor.mjs';
const { chromium, devices } = createRequire(import.meta.url)(process.env.PW || 'playwright');
const [antes, ahora, salida] = process.argv.slice(2);
await fs.mkdir(salida, { recursive: true });
const pc = { viewport: { width: 1366, height: 768 } };
const CASOS = [['Ordenador', 'pc', 1, pc, [0.6, 1.5, 2.6, 3.5, 4.5, 5.1, 6]], ['Ordenador cuatro veces más lento', 'lento', 4, pc, [1.5, 3, 3.6, 5, 9, 14, 16, 19]],
  ['Móvil apaisado (emulado)', 'movil', 1, devices['Pixel 7 landscape'], [0.6, 1.5, 2.6, 3.5, 4.5, 5.1, 6]]];
let html = '<!DOCTYPE html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Pantalla de carga</title><style>body{background:#222;color:#eee;font:16px sans-serif;margin:12px}div{display:flex;flex-wrap:wrap;gap:8px}figure{margin:0;width:min(320px,47%)}img{width:100%;border:1px solid #555}figcaption{font-size:14px}</style><h1>La pantalla de carga, antes y ahora</h1><p>Servidor sin tarjeta gráfica: en un aparato normal irá más deprisa.</p>';
for (const [titulo, n, freno, op, tiempos] of CASOS) for (const [cual, carpeta] of [['antes', antes], ['ahora', ahora]]) {
  const s = await servir(carpeta); const nav = await chromium.launch(); const ctx = await nav.newContext({ ...op, locale: 'es-ES' }); const p = await ctx.newPage();
  const cdp = await ctx.newCDPSession(p); await cdp.send('Emulation.setCPUThrottlingRate', { rate: freno });
  const fotos = []; cdp.on('Page.screencastFrame', f => { fotos.push([f.metadata.timestamp * 1000, f.data]); cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId }).catch(() => {}); });
  await p.goto(s.url, { waitUntil: 'commit' }); const origen = await p.evaluate(() => performance.timeOrigin);
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 75, maxWidth: 960 });
  await p.waitForTimeout(tiempos.at(-1) * 1000 + 500);
  html += `<h2>${titulo}: ${cual}</h2><div>`;
  for (const t of tiempos) {
    const foto = fotos.filter(f => f[0] - origen <= t * 1000).at(-1); if (!foto) continue;
    const nombre = `${n}-${cual}-${String(t).replace('.', '_')}.jpg`; await fs.writeFile(`${salida}/${nombre}`, Buffer.from(foto[1], 'base64'));
    html += `<figure><img src="${nombre}"><figcaption>${String(t).replace('.', ',')} s</figcaption></figure>`;
  }
  html += '</div>'; await nav.close(); await s.cerrar();
}
await fs.writeFile(`${salida}/index.html`, html);
