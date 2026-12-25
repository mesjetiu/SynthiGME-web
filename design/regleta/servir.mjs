// Sirve la web de una carpeta y abre el Synthi ya encendido, para los guiones de design/regleta/.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import * as playwright from 'playwright';

const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.json': 'application/json', '.jpg': 'image/jpeg', '.png': 'image/png', '.woff2': 'font/woff2', '.wasm': 'application/wasm', '.webp': 'image/webp' };

export async function servir(carpeta = process.env.WEB || 'src') {
  const raiz = path.resolve(carpeta);
  const srv = createServer(async (q, r) => {
    const u = decodeURIComponent(new URL(q.url, 'http://x').pathname);
    const f = path.join(raiz, u === '/' ? 'index.html' : u);
    try {
      const b = await readFile(f);
      r.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream' });
      r.end(b);
    } catch { r.writeHead(404).end(); }
  });
  await new Promise(ok => srv.listen(0, '127.0.0.1', ok));
  return { url: `http://127.0.0.1:${srv.address().port}/`, cerrar: () => srv.close() };
}

/** @param {{motor?: 'chromium'|'firefox'|'webkit', contexto?: Object, ajustes?: Object}} o */
export async function abrirSynthi({ motor = 'chromium', contexto = {}, ajustes = {}, url }) {
  const opciones = motor === 'chromium' ? { args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] } : {};
  // Un WebKit de otra versión de Playwright
  if (motor === 'webkit' && process.env.WEBKIT) opciones.executablePath = process.env.WEBKIT;
  const navegador = await playwright[motor].launch(opciones);
  const ctx = await navegador.newContext({ viewport: { width: 1280, height: 800 }, locale: 'es-ES', ...contexto });
  const p = await ctx.newPage();
  const errores = [];
  p.on('pageerror', e => errores.push(e.message));
  await p.addInitScript((a) => { for (const [k, v] of Object.entries(a)) if (localStorage.getItem(k) === null) localStorage.setItem(k, v); }, {
    'synthigme-telemetry-enabled': 'false', 'synthigme-encender-al-abrir': 'true', 'synthigme-invitacion-vista': 'true', 'synthigme-language': 'es', ...ajustes
  });
  await p.goto(url);
  await p.waitForFunction(() => window._synthApp?.regleta && document.querySelectorAll('.panel').length >= 11, null, { timeout: 90000 });
  await p.waitForFunction(() => !document.querySelector('.splash, #splash'), null, { timeout: 90000 }).catch(() => {});
  await p.waitForTimeout(3000);
  return { navegador, ctx, p, errores };
}

export const acercar = async (p, panel) => {
  await p.evaluate((id) => window.__synthAnimateToPanel(id, 200), panel);
  await p.waitForTimeout(1400);
};
