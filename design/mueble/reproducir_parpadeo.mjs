// Reproduce lo que se ve al girar una perilla en un panel desplegado desde el
// mueble: fotogramas seguidos de la ventana mientras se arrastra, y luego un
// clic en el módulo (resaltado de lo conectado).
// Uso: node design/mueble/reproducir_parpadeo.mjs carpeta [mueble|plana] [chromium|firefox]
import { chromium, firefox } from 'playwright';
import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
const WEB = path.resolve('src');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.json': 'application/json', '.jpg': 'image/jpeg', '.png': 'image/png', '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf', '.otf': 'font/otf', '.wasm': 'application/wasm' };
const srv = createServer(async (q, r) => { const u = decodeURIComponent(new URL(q.url, 'http://x').pathname); const f = path.join(WEB, u === '/' ? 'index.html' : u); try { const b = await readFile(f); r.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream' }); r.end(b); } catch { r.writeHead(404).end(); } });
await new Promise(ok => srv.listen(0, '127.0.0.1', ok));
const [salida, vista = 'mueble', nav = 'chromium'] = process.argv.slice(2);
await mkdir(salida, { recursive: true });
const b = await (nav === 'firefox' ? firefox.launch() : chromium.launch({ executablePath: '/usr/bin/chromium' }));
const p = await b.newPage({ viewport: { width: 1600, height: 1000 } });
const avisos = [];
p.on('pageerror', e => avisos.push('ERROR ' + e.message));
await p.addInitScript(v => { localStorage.setItem('synthigme-vista-general', v); localStorage.setItem('synthigme-telemetry-enabled', 'false'); localStorage.setItem('synthigme-encender-al-abrir', 'true'); localStorage.setItem('synthigme-invitacion-vista', 'true'); }, vista);
await p.goto(`http://127.0.0.1:${srv.address().port}/`);
await p.waitForFunction(() => document.querySelectorAll('.panel').length >= 7, null, { timeout: 30000 });
await p.waitForTimeout(4000);
await p.evaluate(() => document.querySelectorAll('.toast, .orientation-hint, .splash, #splash').forEach(e => e.remove()));
// El aviso de reportes anónimos, si sale, fuera
const no = p.getByRole('button', { name: 'No, gracias' });
if (await no.count()) { await no.first().click(); await p.waitForTimeout(500); }
// Desplegar el panel 3
await p.evaluate(async () => { const m = await import('./assets/js/ui/pipManager.js'); m.openPip('panel-3'); });
await p.waitForTimeout(1500);
await p.screenshot({ path: `${salida}/0-abierto.png`, caret: 'initial' });
// Una perilla del panel 3, dentro de la PiP
const knob = await p.evaluate(() => {
  const k = document.querySelector('.pip-container[data-panel-id="panel-3"] .knob');
  const r = k.getBoundingClientRect();
  return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
});
// Qué cambia dentro de los paneles del pupitre mientras se gira
await p.evaluate(() => {
  window.__cambios = {};
  for (const id of ['panel-5', 'panel-6', 'panel-output']) {
    new MutationObserver(cs => {
      for (const c of cs) {
        if (c.target === document.getElementById(id)) continue;
        if (c.attributeName === 'style' && (window.__ejemplos ||= []).length < 3) window.__ejemplos.push(`${c.oldValue} -> ${c.target.getAttribute('style')}`);
        const t = c.target.nodeType === 1 ? c.target : c.target.parentElement;
        const k = `${id} ${c.type} ${c.attributeName || ''} <${t?.tagName?.toLowerCase()} class="${(t?.getAttribute?.('class') || '').slice(0, 40)}">`;
        window.__cambios[k] = (window.__cambios[k] || 0) + 1;
      }
    }).observe(document.getElementById(id), { subtree: true, childList: true, attributes: true, attributeOldValue: true, characterData: true });
  }
});
await p.mouse.move(knob.x, knob.y);
await p.mouse.down();
for (let i = 1; i <= 12; i++) {
  await p.mouse.move(knob.x, knob.y - i * 6);
  await p.screenshot({ path: `${salida}/1-giro-${String(i).padStart(2, '0')}.png`, caret: 'initial' });
}
await p.mouse.up();
await p.waitForTimeout(600);
await p.screenshot({ path: `${salida}/2-soltado.png`, caret: 'initial' });
console.log(vista, nav, 'perilla en', knob, avisos.slice(0, 5));
console.log(await p.evaluate(() => window.__ejemplos));
console.log(Object.entries(await p.evaluate(() => window.__cambios)).sort((a, b) => b[1] - a[1]).slice(0, 15).map(([k, n]) => `${n}× ${k}`).join('\n'));
await b.close(); srv.close();
