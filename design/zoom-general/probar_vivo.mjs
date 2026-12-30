#!/usr/bin/env node
// Lo que se mueve solo, también de lejos (ESTUDIO.md, «Encargo: lo que se mueve»). Con el mueble
// entero a la vista, mueve agujas, cifras, luces y el tubo, y comprueba que:
//   1. la foto sin ello, con sus capas encima, es igual que la foto con todo dentro;
//   2. no se rehace ninguna foto por ello;
//   3. sin que nada cambie, no se pinta ni un fotograma.
// Deja capturas de la pantalla en SALIDA, si se da, con la híbrida y sin ella.  Sale con 1 si algo falla.
// Uso:  SALIDA=/ruta node design/zoom-general/probar_vivo.mjs [frenado=1]
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const WEB = path.join(RAIZ, process.env.WEB || 'src');
const FRENO = Number(process.argv[2] || 1);
const { SALIDA } = process.env;   // y PILAS=1, quién pidió los últimos fotogramas
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.json': 'application/json', '.woff2': 'font/woff2', '.wasm': 'application/wasm' };
const srv = createServer(async (req, res) => {
  const url = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  const fich = path.join(WEB, url === '/' ? 'index.html' : url);
  try {
    const cuerpo = await readFile(fich);
    res.writeHead(200, { 'Content-Type': MIME[path.extname(fich)] || 'application/octet-stream' });
    res.end(cuerpo);
  } catch { res.writeHead(404).end(); }
});
await new Promise(r => srv.listen(0, '127.0.0.1', r));
const navegador = await chromium.launch();
const espera = (ms) => new Promise(r => setTimeout(r, ms));
let mal = 0;
const decir = (bien, que) => { if (!bien) mal++; console.log(`${bien ? 'BIEN' : 'MAL '}  ${que}`); };

for (const hibrida of [true, false]) {
  const modo = hibrida ? 'híbrida' : 'sin WebGL';
  const ctx = await navegador.newContext({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 2, serviceWorkers: 'block' });
  await ctx.addInitScript((conHibrida) => {
    localStorage.setItem('synthigme-efectos-forzados', 'quality');
    localStorage.setItem('synthigme-telemetry-enabled', 'false'); localStorage.setItem('synthigme-encender-al-abrir', 'true'); localStorage.setItem('synthigme-invitacion-vista', 'true');
    localStorage.setItem('synthigme-language', 'es');
    localStorage.setItem('synthigme-modo-trabajo', 'zoom');
    if (!conHibrida) localStorage.setItem('synthigme-vista-hibrida', '0');
    const P = WebGL2RenderingContext.prototype;
    const { clear, texImage2D, texSubImage2D } = P;
    window.__cuentas = { fotogramas: 0, texturas: 0, trozos: 0 };
    document.addEventListener('dibujado', () => (window.__pilas ??= []).push(`${performance.now() | 0} el haz, desde ${new Error().stack.split('\n').slice(2, 6).map(l => l.trim().replace(/http\S*js\//, '')).join(' < ')}`), true);
    P.clear = function (...a) { window.__cuentas.fotogramas++; (window.__pilas ??= []).push(`${performance.now() | 0} ${new Error().stack.split('\n').slice(2, 6).map(l => l.trim().replace(/http\S*js\//, '')).join(' < ')}`); return clear.apply(this, a); };
    P.texImage2D = function (...a) { window.__cuentas.texturas++; return texImage2D.apply(this, a); };
    P.texSubImage2D = function (...a) { const f = a.at(-1); if (f.className === 'gould-screen') { window.__cuentas.tubo = (window.__cuentas.tubo || 0) + 1; return texSubImage2D.apply(this, a); } window.__cuentas.trozos++; const c = document.createElement('canvas'); c.width = f.width; c.height = f.height; c.getContext('2d').drawImage(f, 0, 0); window.__trozo = { c, x: a[2], y: a[3] }; return texSubImage2D.apply(this, a); };
  }, hibrida);
  const page = await ctx.newPage();
  const errores = [];
  page.on('console', m => { if (/CapasVivas|Instantaneas|VistaHibrida/.test(m.text())) errores.push(m.text()); });
  page.on('pageerror', e => errores.push(e.message));
  await page.goto(`http://127.0.0.1:${srv.address().port}/index.html`);
  if (hibrida) {
    await page.waitForFunction(() => { const e = window.__synthVistaHibrida?.estado(); return e?.fondosListos && e.alDia === 11 && !e.borradores && !e.moviendo; }, null, { timeout: 90000 });
  } else {
    await page.waitForFunction(() => ['panel-1', 'panel-2', 'panel-4'].every(id => document.getElementById(id).classList.contains('en-lienzo')), null, { timeout: 90000 });
  }
  await page.evaluate(() => document.querySelectorAll('.toast, .orientation-hint, .splash, #splash').forEach(e => e.remove()));
  await espera(2500);
  const cdp = await ctx.newCDPSession(page);
  if (FRENO > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: FRENO });
  const cuentas = () => page.evaluate(() => ({ ...window.__cuentas }));
  // Lo último del arranque (la lámina, alguna foto) puede llegar después
  let parado0 = await cuentas();
  for (let i = 0; i < 15; i++) { await espera(1000); const c = await cuentas(); if (c.fotogramas === parado0.fotogramas) break; parado0 = c; }
  await espera(1500);
  const parado1 = await cuentas();
  if (hibrida) decir(parado1.fotogramas === parado0.fotogramas, `${modo}: con todo quieto, ${parado1.fotogramas - parado0.fotogramas} fotogramas`);

  if (process.env.PILAS) console.log((await page.evaluate(() => window.__pilas || [])).slice(-12).join('\n'));
  // Mover cada cosa por donde la mueve la aplicación
  const mover = (n) => page.evaluate((k) => {
    const a = window._synthApp;
    Object.values(a._panel4Data.voltmeters).forEach((v, i) => v._setNeedleAngle(-45 + ((i * 12 + k * 20) % 90)));
    a._sequencerDisplayUpdate(k ? 1023 : 487, k ? '03ff' : '01e7');
    Object.values(a._envelopeShaperUIs).forEach((u, i) => u.gateLed.classList.toggle('envelope-shaper__led--active', (i + k) % 2 === 0));
    const cifras = [...document.querySelectorAll('.freq-meter-display > g')];
    const S = ['abcdef', 'bc', 'abdeg', 'abcdg', 'bcfg', 'acdfg', 'acdefg', 'abc', 'abcdefg', 'abcdfg'];
    cifras.forEach((g, i) => { const on = S[(i + k) % 10] + (i === 5 ? '.' : ''); [...g.querySelectorAll('.freq-meter-display__seg')].forEach((s, j) => s.classList.toggle('is-on', on.includes('abcdefg.'[j]))); });
    const tubo = document.querySelector('.gould-screen');
    const c = tubo.getContext('2d');
    c.clearRect(0, 0, tubo.width, tubo.height);
    c.strokeStyle = '#00ff00'; c.lineWidth = 4; c.beginPath();
    for (let x = 0; x < tubo.width; x += 4) c.lineTo(x, tubo.height / 2 * (1 + 0.6 * Math.sin(x / 40 + k * 2)));
    c.stroke();
    tubo.dispatchEvent(new Event('dibujado'));
  }, n);
  const paneles = ['panel-1', 'panel-2', 'panel-4'];
  const recorte = async (id, nombre) => {
    const clip = await page.evaluate((i) => { const r = document.getElementById(i).getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height }; }, id);
    return page.screenshot({ clip, ...(SALIDA && { path: path.join(SALIDA, `${hibrida ? 'hibrida' : 'sin'}-${id}-${nombre}.png`) }) });
  };
  const antes = await cuentas();
  await mover(0); await espera(200);
  await mover(1); await espera(400);
  const despues = await cuentas();
  if (hibrida) {
    decir(despues.texturas === antes.texturas && despues.trozos === antes.trozos, `${modo}: dos cambios, ${despues.texturas - antes.texturas} texturas enteras y ${despues.trozos - antes.trozos} trozos de panel`);
    decir(despues.fotogramas > antes.fotogramas, `${modo}: ${despues.fotogramas - antes.fotogramas} fotogramas`);
  }
  for (const id of paneles) await recorte(id, 'lienzo');
  // La foto sin lo vivo más sus capas, y la foto de siempre, con todo dentro: lo mismo
  if (hibrida) for (const id of paneles) {
    const { media, peor, donde } = await page.evaluate(async (i) => {
      const { crearFotografo } = await import('/assets/js/utils/instantaneaPanel.js');
      const { crearCapasVivas, enUnLienzo } = await import('/assets/js/ui/capasVivas.js');
      const fotografo = crearFotografo();
      const el = document.getElementById(i);
      const capas = crearCapasVivas({ panel: (x) => document.getElementById(x), fotografo, alCambiar() {} });
      await capas.preparar([i]);
      const opciones = { paraTextura: true };
      const conTodo = await fotografo.fotografiar(el, 2, opciones);
      const limpia = await fotografo.fotografiar(el, 2, { ...opciones, limpiar: capas.limpiar });
      const junta = document.createElement('canvas');
      junta.width = limpia.width; junta.height = limpia.height;
      const cx = junta.getContext('2d');
      cx.drawImage(limpia, 0, 0);
      enUnLienzo(cx, capas.loDe(i), { x0: 0, y0: 0, k: 2, fuente: (de) => (de === 'panel' ? limpia : de === 'lamina' ? capas.lamina : capas.tubos(i)[0].el) });
      const png = (c) => c.toDataURL().split(',')[1];
      window.__fotos = [png(junta), png(conTodo), png(capas.lamina)];
      capas.destruir();
      // Como se ve de lejos: a la mitad
      const leer = (c) => { const m = document.createElement('canvas'); m.width = c.width / 2; m.height = c.height / 2; const x = m.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(c, 0, 0, m.width, m.height); return x.getImageData(0, 0, m.width, m.height); };
      const [p, q] = [leer(junta), leer(conTodo)];
      let s = 0; let m = 0; let n = 0;
      for (let k = 0; k < p.data.length; k++) { const d = Math.abs(p.data[k] - q.data[k]); s += d; if (d > 40) n++; if (d > m) { m = d; n ||= 1; window.__donde = [k / 4 % p.width | 0, k / 4 / p.width | 0]; } }
      return { media: s / p.data.length, peor: m, donde: `${n} valores muy distintos; el peor en ${window.__donde}` };
    }, id);
    if (SALIDA) for (const [k, d] of (await page.evaluate(() => window.__fotos)).entries()) await writeFile(path.join(SALIDA, `${id}-${['junta', 'con-todo', 'lamina'][k]}.png`), d, 'base64');
    decir(peor <= 120, `${modo}: ${id}, lo mismo que con todo en la foto (media ${media.toFixed(3)}, peor ${peor}; ${donde})`);
  }
  // Lo que cuesta, parado y de lejos: el haz y las agujas cambiando en todos los fotogramas, y sin decírselo a la vista
  if (hibrida) {
    await cdp.send('Performance.enable', { timeDomain: 'threadTicks' });
    const trabajo = async () => (await cdp.send('Performance.getMetrics')).metrics.find(m => m.name === 'TaskDuration').value * 1000;
    const medir = async (conVivo) => {
      const [t0, c0] = [await trabajo(), await cuentas()];
      const vueltas = await page.evaluate((si) => new Promise((f) => {
        const tubo = document.querySelector('.gould-screen');
        const agujas = Object.values(window._synthApp._panel4Data.voltmeters);
        const fin = performance.now() + 4000;
        let n = 0;
        (function otra() {
          n++;
          if (si) { tubo.dispatchEvent(new Event('dibujado')); agujas.forEach((v, i) => v._setNeedleAngle(-45 + (n * 2 + i * 12) % 90)); }
          if (performance.now() < fin) requestAnimationFrame(otra); else f(n);
        }());
      }), conVivo);
      const [t1, c1] = [await trabajo(), await cuentas()];
      return { vueltas, ms: (t1 - t0) / vueltas, pintados: c1.fotogramas - c0.fotogramas };
    };
    const [sin, con] = [await medir(false), await medir(true)];
    console.log(`     ${modo}: el hilo principal, ${sin.ms.toFixed(2)} ms por fotograma sin que se mueva nada y ${con.ms.toFixed(2)} con todo moviéndose (${con.pintados} pintados de ${con.vueltas}); con la CPU frenada ×${FRENO}`);
  }
  // Un mando que mueve otro (un patch, MIDI, OSC), con el mueble en perspectiva: solo su trozo
  if (hibrida) for (const [id, que] of [['panel-3', 'una perilla'], ['panel-output', 'un deslizador'], ['panel-5', 'un pin']]) {
    const c0 = await cuentas();
    const r = await page.evaluate(async (i) => {
      const a = window._synthApp;
      const t = performance.now();
      if (i === 'panel-3') a._oscillatorUIs['panel3-osc-1'].knobs[2].setValue(0.8);
      else if (i === 'panel-output') a._outputChannelsPanel.channels[2].deserialize({ ...a._outputChannelsPanel.channels[2].serialize(), level: 7 });
      else a.largeMatrixAudio.deserialize({ connections: [[20, 30, 'GREY']] });
      const h = window.__synthVistaHibrida;
      await new Promise(f => setTimeout(f, 30));
      while (h.estado().alDia < 11) await new Promise(f => setTimeout(f, 5));
      const ms = performance.now() - t;
      if (!window.__trozo) return { ms };
      // El destello del mando que acaba de cambiar no sale en los trozos: la foto, cuando se apague
      while (document.getElementById(i).querySelector('.glow-flash, .glow-flash-pin')) await new Promise(f => setTimeout(f, 50));
      const { crearFotografo } = await import('/assets/js/utils/instantaneaPanel.js');
      const foto = await crearFotografo().fotografiar(document.getElementById(i), 2, { paraTextura: true });
      const { c, x, y } = window.__trozo;
      const suyo = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
      const suya = foto.getContext('2d').getImageData(x, y, c.width, c.height).data;
      let n = 0; for (let k = 0; k < suyo.length; k++) if (Math.abs(suyo[k] - suya[k]) > 90) n++;
      return { ms, n, de: suyo.length, caja: [x, y, c.width, c.height] };
    }, id);
    const c1 = await cuentas();
    decir(c1.texturas === c0.texturas && c1.trozos > c0.trozos && r.n < 20, `${modo}: ${que} de ${id}, al día a los ${Math.round(r.ms)} ms: ${c1.trozos - c0.trozos} trozos, ${c1.texturas - c0.texturas} fotos enteras; ${r.n} de ${r.de} valores muy distintos de la foto entera (${r.caja})`);
  }
  decir(!errores.length, `${modo}: sin errores${errores.length ? `: ${errores.join(' | ')}` : ''}`);
  await ctx.close();
}
await navegador.close();
srv.close();
process.exit(mal ? 1 : 0);
