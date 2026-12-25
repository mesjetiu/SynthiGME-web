// Una captura cada vez que la pantalla de carga dice otra cosa, y la escena al quitarse: para mirarla despacio.
//   NAVEGADOR=chromium|firefox|webkit node design/primera-visita/carga_momentos.mjs <carpeta> <salida> [pc|tumbado|pie] [freno] [red]
// freno: cuántas veces más lento (solo Chromium); red: ms que tarda cada fichero. VISITAS=2 mira la segunda.
import { createRequire } from 'node:module';
import fs from 'node:fs/promises';
import { servir } from './servidor.mjs';
const pw = createRequire(import.meta.url)(process.env.PW || 'playwright');
const cual = process.env.NAVEGADOR || 'chromium';
const [carpeta, salida, forma = 'pc', freno = 1, red = 0] = process.argv.slice(2);
const viewport = { pc: { width: 1366, height: 768 }, tumbado: { width: 764, height: 324 }, pie: { width: 390, height: 780 } }[forma];
const s = await servir(carpeta);
const nav = await pw[cual].launch(cual === 'webkit' && process.env.WEBKIT ? { executablePath: process.env.WEBKIT } : {});
const ctx = await nav.newContext({ viewport, locale: process.env.IDIOMA || 'es-ES', reducedMotion: process.env.QUIETA ? 'reduce' : 'no-preference' });
await fs.mkdir(salida, { recursive: true });
let p = await ctx.newPage();
if (process.env.VISITAS === '2') { await p.goto(s.url); await p.waitForFunction(() => window.synthEscenaLista, null, { timeout: 120000 }); await p.waitForTimeout(3000); await p.close(); p = await ctx.newPage(); }
if (red > 0) await p.route('**/*', async r => { await new Promise(x => setTimeout(x, +red)); await r.continue().catch(() => {}); });
if (freno > 1) await (await ctx.newCDPSession(p)).send('Emulation.setCPUThrottlingRate', { rate: +freno });
await p.goto(s.url, { waitUntil: 'commit' });
let antes = null; const dichos = []; let i = 0;
const foto = () => p.screenshot({ path: `${salida}/${String(i++).padStart(2, '0')}.jpg`, type: 'jpeg', quality: 80 });
while (true) {
  const [ms, texto, fin] = await p.evaluate(() => [Math.round(performance.now()), document.querySelector('.splash__paso')?.textContent ?? null, window.synthEscenaLista || null]);
  if (fin) { dichos.push(`${ms} fuera (${fin})`); break; }
  if (texto && texto !== antes) { antes = texto; dichos.push(`${ms} ${texto}`); await foto(); }
  await new Promise(r => setTimeout(r, 30));
}
await foto();
console.log(`${cual} ${forma}:\n  ${dichos.join('\n  ')}`);
await nav.close(); await s.cerrar();
