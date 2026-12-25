// El halo del resaltado sobre el pupitre (ui/pupitreHalo.js): conecta el
// oscilador 1 al canal de salida 1, resalta el oscilador y mira que el canal y
// el pin salgan en las capas del halo, que laten, sin rehacer ninguna
// instantánea; luego en modo rendimiento, y al apagarlo, que las capas se vacíen.
// Uso: node design/mueble/probar_halo.mjs carpeta [chromium|firefox]
// (CHROMIUM=ruta para otro Chromium que el de la caché de Playwright)
import { chromium, firefox } from 'playwright';
import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import os from 'node:os';
const WEB = path.resolve('src');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.json': 'application/json', '.jpg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf', '.otf': 'font/otf', '.wasm': 'application/wasm' };
const srv = createServer(async (q, r) => { const u = decodeURIComponent(new URL(q.url, 'http://x').pathname); const f = path.join(WEB, u === '/' ? 'index.html' : u); try { const b = await readFile(f); r.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream' }); r.end(b); } catch { r.writeHead(404).end(); } });
await new Promise(ok => srv.listen(0, '127.0.0.1', ok));
const [salida = 'halo', nav = 'chromium'] = process.argv.slice(2);
await mkdir(salida, { recursive: true });
function chromiumDeCache() {
  if (process.env.CHROMIUM) return process.env.CHROMIUM;
  for (const p of ['/usr/bin/chromium', path.join(os.homedir(), '.cache/ms-playwright/chromium-1248/chrome-linux64/chrome')]) if (existsSync(p)) return p;
  return undefined;
}
const b = await (nav === 'firefox' ? firefox.launch() : chromium.launch({ executablePath: chromiumDeCache() }));
const p = await b.newPage({ viewport: { width: 1600, height: 1000 } });
const avisos = [];
p.on('pageerror', e => avisos.push('ERROR ' + e.message));
p.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') avisos.push(`${m.type()}: ${m.text()}`); });
await p.addInitScript(() => {
  localStorage.setItem('synthigme-vista-general', 'mueble');
  localStorage.setItem('synthigme-telemetry-enabled', 'false'); localStorage.setItem('synthigme-encender-al-abrir', 'true'); localStorage.setItem('synthigme-invitacion-vista', 'true');
  // Sin pantalla, la detección de GPU pondría el modo rendimiento: aquí se prueba el normal
  localStorage.setItem('synthigme-efectos-forzados', 'quality');
  // Cuántas instantáneas se hacen (cada una serializa su panel)
  window.__series = 0;
  const orig = XMLSerializer.prototype.serializeToString;
  XMLSerializer.prototype.serializeToString = function (...a) { window.__series++; return orig.apply(this, a); };
});
await p.goto(`http://127.0.0.1:${srv.address().port}/`);
await p.waitForFunction(() => window._synthApp?.largeMatrixAudio && document.querySelectorAll('.panel').length >= 7, null, { timeout: 30000 });
await p.waitForTimeout(4000);
await p.evaluate(() => document.querySelectorAll('.toast, .orientation-hint, .splash, #splash').forEach(e => e.remove()));
const no = p.getByRole('button', { name: 'No, gracias' });
if (await no.count()) { await no.first().click(); await p.waitForTimeout(500); }
await p.evaluate(() => {
  const m = window._synthApp.largeMatrixAudio;
  const fila = [...m.sourceMap].find(([, s]) => /osc/i.test(JSON.stringify(s)));
  const col = [...m.destMap].find(([, d]) => /output/i.test(d.kind) && (d.bus ?? d.index ?? d.channel) === 0)
    || [...m.destMap].find(([, d]) => /output/i.test(JSON.stringify(d)));
  m.deserialize({ connections: [[fila[0], col[0]]] });
});
await p.waitForTimeout(3000);
const capas = () => p.evaluate(() => [...document.querySelectorAll('.mueble-halo')].map(c =>
  `${c.className.replace('mueble-pieza mueble-pupitre mueble-halo ', '')} ${c.width}×${c.height} opacidad ${getComputedStyle(c).opacity} ${getComputedStyle(c).display}`));
const caja = await p.evaluate(() => { const r = document.querySelector('canvas.mueble-pupitre').getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height }; });
console.log('antes:', (await capas()).join(' | '));
const series0 = await p.evaluate(() => window.__series);
await p.evaluate(() => window._synthApp._signalFlowHighlighter._highlightModule(document.getElementById('panel3-osc-1')));
await p.waitForTimeout(150);
console.log('resaltado a los 150 ms:', (await capas()).join(' | '));
await p.screenshot({ path: `${salida}/1-halo.png`, clip: caja, caret: 'initial' });
await p.waitForTimeout(1000);
console.log('modo:', await p.evaluate(() => document.body.classList.contains('render-performance') ? 'rendimiento' : 'normal'));
console.log('un segundo después:', (await capas()).join(' | '));
await p.screenshot({ path: `${salida}/2-halo-1s.png`, clip: caja, caret: 'initial' });
await p.screenshot({ path: `${salida}/0-mueble.png`, caret: 'initial' });
// Lo que cuesta que lata: fotogramas por segundo en reposo, con el halo y sin él
const fps = () => p.evaluate(() => new Promise(ok => { let n = 0; const t0 = performance.now(); const f = () => { n++; if (performance.now() - t0 < 3000) requestAnimationFrame(f); else ok(Math.round(n / (performance.now() - t0) * 10000) / 10); }; requestAnimationFrame(f); }));
const conHalo = await fps();
await p.evaluate(() => document.querySelectorAll('.mueble-halo').forEach(c => { c.dataset.antes = c.style.display; c.style.display = 'none'; }));
const sinHalo = await fps();
await p.evaluate(() => document.querySelectorAll('.mueble-halo').forEach(c => { c.style.display = c.dataset.antes; }));
console.log(`fps en reposo: con el halo latiendo ${conHalo}, sin él ${sinHalo}`);
// Un módulo que envía y recibe (signal-flow-both): el canal 2, a mano; se alterna cian y magenta
await p.evaluate(() => {
  const uno = document.querySelector('#panel-output .signal-flow-dest');
  const dos = [...uno.parentElement.children].find(e => e !== uno && e.className.split(' ')[0] === uno.className.split(' ')[0]);
  dos.classList.add('signal-flow-both');
  window._synthApp._signalFlowHighlighter._highlightedElements.add(dos);
});
await p.waitForTimeout(500);
console.log('ambos:', (await capas()).join(' | '));
await p.screenshot({ path: `${salida}/4-ambos.png`, clip: caja, caret: 'initial' });
await p.waitForTimeout(1000);
console.log('ambos, un segundo después:', (await capas()).join(' | '));
await p.screenshot({ path: `${salida}/5-ambos-1s.png`, clip: caja, caret: 'initial' });
console.log('instantáneas por el resaltado:', (await p.evaluate(() => window.__series)) - series0);
// Qué cambia en los paneles del pupitre (fuera del resaltado), por si se rehace alguna
await p.evaluate(() => {
  window.__cambios = [];
  for (const id of ['panel-5', 'panel-6', 'panel-output']) {
    new MutationObserver(cs => cs.forEach(c => {
      const desc = `${id} ${c.type} ${c.attributeName || ''} ${c.target.className?.baseVal ?? c.target.className ?? ''} ${c.oldValue ?? ''} → ${c.target.getAttribute?.(c.attributeName) ?? ''}`;
      if (!/signal-flow/.test(desc)) window.__cambios.push(desc.slice(0, 200));
    })).observe(document.getElementById(id), { subtree: true, childList: true, attributes: true, attributeOldValue: true, characterData: true });
  }
});
// Modo rendimiento: contorno, sin latir
await p.evaluate(() => {
  document.body.classList.add('render-performance');
  const h = window._synthApp._signalFlowHighlighter;
  h._clearAllHighlights();
  h._highlightModule(document.getElementById('panel3-osc-1'));
});
await p.waitForTimeout(300);
console.log('rendimiento:', (await capas()).join(' | '));
await p.screenshot({ path: `${salida}/3-rendimiento.png`, clip: caja, caret: 'initial' });
await p.evaluate(() => { document.body.classList.remove('render-performance'); window._synthApp._signalFlowHighlighter._clearAllHighlights(); });
await p.waitForTimeout(300);
console.log('apagado:', (await capas()).join(' | '));
console.log('instantáneas en total por el resaltado:', (await p.evaluate(() => window.__series)) - series0);
console.log('otros cambios en el pupitre:', await p.evaluate(() => window.__cambios.slice(0, 10)));
console.log(avisos.filter(a => !/MIDI|404/.test(a)).slice(0, 8).join('\n'));
await b.close(); srv.close();
