// El resaltado del flujo de señal (signalFlowHighlighter) en la vista de mueble:
// conecta un oscilador a un canal de salida por la matriz de audio, despliega el
// panel 3 y toca el oscilador; mira qué módulos se encienden, en la PiP y en el
// mueble, y guarda capturas.
// Uso: node design/mueble/probar_resaltado.mjs carpeta [mueble|plana] [chromium|firefox] [movil]
import { chromium, firefox, devices } from 'playwright';
import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
const WEB = path.resolve('src');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.json': 'application/json', '.jpg': 'image/jpeg', '.png': 'image/png', '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf', '.otf': 'font/otf', '.wasm': 'application/wasm' };
const srv = createServer(async (q, r) => { const u = decodeURIComponent(new URL(q.url, 'http://x').pathname); const f = path.join(WEB, u === '/' ? 'index.html' : u); try { const b = await readFile(f); r.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream' }); r.end(b); } catch { r.writeHead(404).end(); } });
await new Promise(ok => srv.listen(0, '127.0.0.1', ok));
const [salida, vista = 'mueble', nav = 'chromium', movil] = process.argv.slice(2);
await mkdir(salida, { recursive: true });
const b = await (nav === 'firefox' ? firefox.launch() : chromium.launch({ executablePath: '/usr/bin/chromium' }));
const p = await b.newPage(movil ? { ...devices['Galaxy Tab S4 landscape'] } : { viewport: { width: 1600, height: 1000 } });
const avisos = [];
p.on('pageerror', e => avisos.push('ERROR ' + e.message));
await p.addInitScript(v => { localStorage.setItem('synthigme-vista-general', v); localStorage.setItem('synthigme-telemetry-enabled', 'false'); localStorage.setItem('synthigme-encender-al-abrir', 'true'); localStorage.setItem('synthigme-invitacion-vista', 'true'); }, vista);
await p.goto(`http://127.0.0.1:${srv.address().port}/`);
await p.waitForFunction(() => window._synthApp?.largeMatrixAudio && document.querySelectorAll('.panel').length >= 7, null, { timeout: 30000 });
await p.waitForTimeout(4000);
await p.evaluate(() => document.querySelectorAll('.toast, .orientation-hint, .splash, #splash').forEach(e => e.remove()));
const no = p.getByRole('button', { name: 'No, gracias' });
if (await no.count()) { await no.first().click(); await p.waitForTimeout(500); }
// Oscilador 1 → canal de salida 1
const conexion = await p.evaluate(() => {
  const m = window._synthApp.largeMatrixAudio;
  const fila = [...m.sourceMap].find(([, s]) => /osc/i.test(s.kind) && s.oscIndex === 0 || s.kind === 'panel3Osc' && s.index === 0)
    || [...m.sourceMap].find(([, s]) => /osc/i.test(JSON.stringify(s)));
  const col = [...m.destMap].find(([, d]) => /output/i.test(d.kind) && (d.bus ?? d.index ?? d.channel) === 0)
    || [...m.destMap].find(([, d]) => /output/i.test(JSON.stringify(d)));
  m.deserialize({ connections: [[fila[0], col[0]]] });
  return { fila: [fila[0], fila[1]], col: [col[0], col[1]] };
});
console.log('conexión', JSON.stringify(conexion));
await p.waitForTimeout(800);
const encendidos = () => p.evaluate(() => [...document.querySelectorAll('[class*="glow"], .signal-flow-active, [class*="signal-flow"]')]
  .filter(e => !e.matches('.pin-btn')).map(e => `${e.closest('.panel, .pip-container')?.id || e.closest('.pip-container')?.dataset.panelId}: ${e.className.slice(0, 90)}`));
// Desplegar el panel 3 y tocar el fondo del oscilador 1
await p.evaluate(async () => { const m = await import('./assets/js/ui/pipManager.js'); m.openPip('panel-3'); });
await p.waitForTimeout(1500);
const osc = await p.evaluate(() => {
  const o = document.querySelector('.pip-container[data-panel-id="panel-3"] .sgme-osc');
  const r = o.getBoundingClientRect();
  // Un punto del fondo del módulo: ni una perilla ni el borde de la PiP
  for (let fy = 0.1; fy < 0.95; fy += 0.05) for (let fx = 0.1; fx < 0.95; fx += 0.05) {
    const x = r.x + r.width * fx, y = r.y + r.height * fy;
    const e = document.elementFromPoint(x, y);
    if (e && o.contains(e) && !e.closest('.knob, button, .synth-toggle, [class*="toggle"]')) return { x, y, id: o.id, en: e.className };
  }
  return null;
});
console.log('oscilador', JSON.stringify(osc));
await p.evaluate(() => {
  window.__ev = [];
  const osc = document.querySelector('.pip-container[data-panel-id="panel-3"] .sgme-osc');
  for (const t of ['pointerdown', 'pointerup', 'mouseover', 'mouseout', 'click']) {
    document.addEventListener(t, e => setTimeout(() => window.__ev.push(`${t}→${osc.classList.contains('signal-flow-source') ? 'on' : 'off'}`)), true);
  }
});
if (movil) await p.touchscreen.tap(osc.x, osc.y); else await p.mouse.click(osc.x, osc.y);
await p.waitForTimeout(300);
console.log('tras tocarlo:\n ' + (await encendidos()).join('\n '));
console.log('eventos en document:', await p.evaluate(() => window.__ev.join(', ')));
console.log('PiP abierta:', await p.evaluate(() => !!document.querySelector('.pip-container[data-panel-id="panel-3"]')));
await p.screenshot({ path: `${salida}/1-tocado.png`, caret: 'initial' });
// Ahora una perilla del oscilador 1: tocarla también enciende el flujo
// Tocar el fondo otra vez lo apaga
if (movil) await p.touchscreen.tap(osc.x, osc.y); else await p.mouse.click(osc.x, osc.y);
await p.waitForTimeout(300);
console.log('segundo toque, apagado:', (await encendidos()).length === 0);
console.log('eventos:', await p.evaluate(() => window.__ev.join(', ')));
const perilla = await p.evaluate(() => {
  const k = document.querySelector('.pip-container[data-panel-id="panel-3"] #panel3-osc-1 .knob');
  const r = k.getBoundingClientRect();
  return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
});
if (movil) await p.touchscreen.tap(perilla.x, perilla.y); else await p.mouse.click(perilla.x, perilla.y);
await p.waitForTimeout(300);
console.log('tras tocar la perilla:\n ' + (await encendidos()).join('\n '));
await p.waitForTimeout(1200);
await p.screenshot({ path: `${salida}/2-despues.png`, caret: 'initial' });
// Cerrar la PiP con su ×: el resaltado sigue en el mueble (el canal de salida, en el pupitre)
await p.evaluate(() => document.querySelector('.pip-container[data-panel-id="panel-3"] .pip-close').click());
await p.waitForTimeout(2500);
console.log('al cerrar con la ×:\n ' + (await encendidos()).join('\n '));
// Sin PiP: el oscilador 1 resaltado (como desde una PiP de otro panel); se ve en
// el armario (vivo) y su canal de salida en el pupitre (en la instantánea)
await p.evaluate(() => window._synthApp._signalFlowHighlighter._highlightModule(document.getElementById('panel3-osc-1')));
await p.waitForTimeout(2500);
console.log('en el mueble:\n ' + (await encendidos()).join('\n '));
await p.screenshot({ path: `${salida}/3-mueble.png`, caret: 'initial' });
// Los sliders del pupitre, en su valor real: el canal 3 a 8 y el 5 a 3
await p.evaluate(() => {
  const s = document.querySelectorAll('#panel-output .output-channel__slider');
  for (const [i, v] of [[2, '8'], [4, '3']]) {
    s[i].value = v;
    s[i].closest('.output-channel-module').querySelector('.output-channel__value').textContent = Number(v).toFixed(2);
  }
});
await p.waitForTimeout(2000);
await p.screenshot({ path: `${salida}/4-sliders.png`, caret: 'initial' });
console.log(avisos.slice(0, 5));
await b.close(); srv.close();
