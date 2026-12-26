// La pantalla de carga en vídeo, y una lámina con sus momentos. Graba lo que sale de la pantalla (screencast), así que sirve
// también para ver los tirones: dice cuántos fotogramas hubo y el hueco más largo.
//   node design/primera-visita/carga_video.mjs <carpeta|url> <salida sin extensión> [pc|tumbado|pie] [freno] [red en ms por fichero]
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs/promises';
import { servir } from './servidor.mjs';
const { chromium } = createRequire(import.meta.url)(process.env.PW || 'playwright');
const [donde, salida, forma = 'pc', freno = 1, red = 0] = process.argv.slice(2);
const [width, height, deviceScaleFactor] = { pc: [1366, 768, 1], tumbado: [764, 324, 2], pie: [390, 780, 2] }[forma];
const s = donde.startsWith('http') ? { url: donde, cerrar() {} } : await servir(donde);
const nav = await chromium.launch(); const ctx = await nav.newContext({ viewport: { width, height }, deviceScaleFactor, locale: 'es-ES' }); const p = await ctx.newPage();
await p.addInitScript(() => document.addEventListener('synth:escenaLista', () => { window.__fin = Date.now(); }));
if (red > 0) await p.route('**/*', async r => { await new Promise(x => setTimeout(x, +red)); await r.continue().catch(() => {}); });
const cdp = await ctx.newCDPSession(p); if (freno > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: +freno });
const f = []; cdp.on('Page.screencastFrame', x => { f.push([x.metadata.timestamp * 1000, x.data]); cdp.send('Page.screencastFrameAck', { sessionId: x.sessionId }).catch(() => {}); });
await p.goto(s.url, { waitUntil: 'commit' }); const origen = await p.evaluate(() => performance.timeOrigin);
await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 90, maxWidth: width * deviceScaleFactor, maxHeight: height * deviceScaleFactor });
await p.waitForFunction(() => window.__fin, null, { timeout: 120000, polling: 200 }); await p.waitForTimeout(1500); await cdp.send('Page.stopScreencast');
const fin = await p.evaluate(() => window.__fin) - origen; await nav.close(); await s.cerrar();
const t = f.map(x => x[0] - origen); const carga = t.filter(x => x > 600 && x < fin); const huecos = carga.slice(1).map((x, i) => Math.round(x - carga[i])).sort((a, b) => b - a);
console.log(`${forma} ×${freno}: ${Math.round(fin)} ms; ${carga.length} fotogramas (${(1000 * carga.length / (fin - 600)).toFixed(0)} por segundo); huecos más largos, ${huecos.slice(0, 5).join(', ')} ms`);
const dir = `${salida}-fotos`; await fs.rm(dir, { recursive: true, force: true }); await fs.mkdir(dir, { recursive: true });
let guion = ''; for (const [i, [, d]] of f.entries()) { const n = `${String(i).padStart(4, '0')}.jpg`; await fs.writeFile(`${dir}/${n}`, Buffer.from(d, 'base64')); guion += `file '${n}'\nduration ${(((t[i + 1] ?? t[i] + 800) - t[i]) / 1000).toFixed(4)}\n`; }
await fs.writeFile(`${dir}/lista.txt`, guion);
const ff = (...a) => execFileSync('ffmpeg', ['-v', 'error', '-y', ...a]);
ff('-f', 'concat', '-i', `${dir}/lista.txt`, '-vf', 'fps=30,scale=trunc(iw/2)*2:trunc(ih/2)*2', '-pix_fmt', 'yuv420p', '-crf', '20', '-movflags', '+faststart', `${salida}.mp4`);
const cada = Math.max(0.1, (fin / 1000 + 0.4 - 0.6) / 12);
ff('-ss', '0.6', '-i', `${salida}.mp4`, '-vf', `fps=${1 / cada},scale=${forma === 'pie' ? 300 : 640}:-2,tile=${forma === 'pie' ? '6x2' : '3x4'}`, '-frames:v', '1', `${salida}.jpg`);
await fs.rm(dir, { recursive: true });
