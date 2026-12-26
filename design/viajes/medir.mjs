#!/usr/bin/env node
// Lo que hace la vista en cada fotograma de un viaje automático: tamaño, centro, aplanado y ms.
// Uso:  node design/viajes/medir.mjs salida.json [http://127.0.0.1:PUERTO/ …] — una dirección por versión
//       FRENO=4 (CPU frenada)  MANERA=a|b|c  VENTANA=1180x820
import { chromium } from 'playwright';
import { writeFile } from 'node:fs/promises';
const [salida, ...webs] = process.argv.slice(2);
const FRENO = Number(process.env.FRENO || 1);
const [width, height] = (process.env.VENTANA || '1180x820').split('x').map(Number);
const VIAJES = [['cerca', null, 'panel-1'], ['lejos', 'panel-1', null], ['entre paneles', 'panel-1', 'panel-output'], ['al de al lado', 'panel-1', 'panel-2']];
const nav = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] });
const todo = {};
for (const web of webs) {
  const ctx = await nav.newContext({ viewport: { width, height }, serviceWorkers: 'block' });
  await ctx.addInitScript((m) => { localStorage.setItem('synthigme-encender-al-abrir', 'true'); if (m) localStorage.setItem('synthigme-viajes', m); }, process.env.MANERA || '');
  const p = await ctx.newPage();
  await p.goto(web);
  await p.waitForFunction(() => window.__synthAnimateToPanel && window.__synthNavState && !document.querySelector('.splash'), null, { timeout: 90000 });
  await p.waitForTimeout(4000);
  if (FRENO > 1) await (await ctx.newCDPSession(p)).send('Emulation.setCPUThrottlingRate', { rate: FRENO });
  const de = todo[web] = {};
  for (const [que, desde, hasta] of VIAJES) {
    await p.evaluate((x) => { window.__synthAnimateToPanel(x, 600); }, desde);
    await p.waitForTimeout(3500);
    de[que] = await p.evaluate(async (x) => {
      const inner = document.getElementById('viewportInner');
      const m = [];
      const t0 = performance.now();
      window.__synthAnimateToPanel(x, 600);
      while (performance.now() - t0 < 1900) {
        const t = await new Promise(requestAnimationFrame);
        await Promise.resolve();
        const tr = new DOMMatrix(getComputedStyle(inner).transform);
        m.push([+(t - t0).toFixed(1), window.__synthNavState.scale, tr.e, tr.f]);
      }
      return m;
    }, hasta);
  }
  await ctx.close();
}
await nav.close();
await writeFile(salida, JSON.stringify(todo));
for (const [w, de] of Object.entries(todo)) for (const [q, m] of Object.entries(de)) {
  const vivos = m.filter((x, i) => i && x[1] !== m[i - 1][1] || i && Math.abs(x[2] - m[i - 1][2]) > 0.5);
  const v = m.slice(1).map((x, i) => Math.abs(Math.log2(x[1] / m[i][1])) / Math.max(1, x[0] - m[i][0]) * 1000);
  const enViaje = m.filter((x) => x[0] >= vivos[0]?.[0] && x[0] <= vivos.at(-1)?.[0]).map((x, i, a) => i ? x[0] - a[i - 1][0] : 0).slice(1);
  console.log(w, q.padEnd(14), 'ms', Math.round(vivos.at(-1)?.[0] - vivos[0]?.[0]), 'pico dup/s', Math.max(...v).toFixed(1), 'fotogramas', enViaje.length, 'medio', (enViaje.reduce((a, b) => a + b, 0) / enViaje.length).toFixed(1), '>34ms', enViaje.filter((d) => d > 34).length, 'peor', Math.max(...enViaje).toFixed(0));
}
