// Si la pantalla de carga alarga la espera: varias versiones ya compiladas, por turnos (A B B A…), y de cada pasada, cuándo está la
// escena, el trabajo del hilo de la página (TaskDuration, más fino que el reloj) y el del navegador entero, con el worker y la gráfica.
//   node design/primera-visita/coste_carga.mjs <pasadas> <freno> <nombre=carpeta> <nombre=carpeta>…
//   (FORMA=tumbado; QUIETA=1, con «reducir movimiento»; con `taskset -c 0,1` delante, como en un equipo de dos núcleos: el freno
//   solo va al hilo de la página, y el worker iría con ventaja)
import { createRequire } from 'node:module';
import { servir } from './servidor.mjs';
const { chromium } = createRequire(import.meta.url)(process.env.PW || 'playwright');
const [pasadas, freno, ...versiones] = process.argv.slice(2);
const [width, height, deviceScaleFactor] = process.env.FORMA === 'tumbado' ? [764, 324, 2] : [1366, 768, 1];
const casos = await Promise.all(versiones.map(async v => { const [nombre, carpeta] = v.split('='); return { nombre, s: await servir(carpeta), r: [] }; }));
async function pasada(s) {
  const nav = await chromium.launch(); const todo = await nav.newBrowserCDPSession();
  const ctx = await nav.newContext({ viewport: { width, height }, deviceScaleFactor, locale: 'es-ES', reducedMotion: process.env.QUIETA ? 'reduce' : 'no-preference' }); const p = await ctx.newPage();
  await p.addInitScript(() => document.addEventListener('synth:escenaLista', () => { window.__fin = performance.now(); }));
  const cdp = await ctx.newCDPSession(p); await cdp.send('Performance.enable'); await cdp.send('Emulation.setCPUThrottlingRate', { rate: +freno });
  const cpu = async () => (await todo.send('SystemInfo.getProcessInfo')).processInfo.reduce((a, x) => a + x.cpuTime, 0);
  const antes = await cpu(); await p.goto(s.url, { waitUntil: 'commit' });
  await p.waitForFunction(() => window.__fin, null, { timeout: 120000, polling: 100 });
  const { metrics } = await cdp.send('Performance.getMetrics'); const m = Object.fromEntries(metrics.map(x => [x.name, x.value]));
  const r = [await p.evaluate(() => window.__fin), 1000 * m.TaskDuration, 1000 * (m.LayoutDuration + m.RecalcStyleDuration), 1000 * (await cpu() - antes)];
  await nav.close(); return r;
}
await pasada(casos[0].s); // la primera, en frío: no cuenta
for (let i = 0; i < +pasadas; i++) for (const c of i % 2 ? [...casos].reverse() : casos) c.r.push(await pasada(c.s));
const mediana = (v) => { const o = [...v].sort((a, b) => a - b); const k = o.length >> 1; return o.length % 2 ? o[k] : (o[k - 1] + o[k]) / 2; };
for (const { nombre, r, s } of casos) {
  console.log(`${nombre} ×${freno}: ${['escena', 'hilo', 'estilo y colocar', 'todo el navegador'].map((q, k) => { const v = r.map(x => x[k]); return `${q} ${Math.round(mediana(v))} (${Math.round(Math.min(...v))}-${Math.round(Math.max(...v))})`; }).join(' · ')} ms`);
  await s.cerrar();
}
