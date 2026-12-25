#!/usr/bin/env node
// Antes de la híbrida (ESTUDIO.md, «Estudio de la híbrida»): dos preguntas.
//  1. ¿Sirve la instantánea de un panel como textura de WebGL? Chromium «ensucia»
//     el lienzo donde se pinta un SVG con foreignObject cargado de una URL blob:, y
//     WebGL no acepta lienzos sucios. ¿Y cargado de una data:? ¿Cuánto cuesta cada una?
//  2. De cerca, ¿cuánto cuesta esconder lo vivo (al empezar un gesto) y enseñarlo
//     (al parar)? Con content-visibility y con opacity.
// Uso:  node design/zoom-general/probar_textura.mjs [frenado=4] [chromium|firefox]
import * as playwright from 'playwright';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const WEB = path.join(RAIZ, process.env.WEB || 'src');
const FRENO = Number(process.argv[2] || 4);
const CUAL = process.argv[3] || 'chromium';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.json': 'application/json', '.woff2': 'font/woff2',
  '.ttf': 'font/ttf', '.otf': 'font/otf', '.webmanifest': 'application/manifest+json' };
const srv = createServer(async (req, res) => {
  const url = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  const fich = path.join(WEB, url === '/' ? 'index.html' : url);
  let cuerpo;
  try { cuerpo = await readFile(fich); } catch { res.writeHead(404).end(); return; }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(fich)] || 'application/octet-stream' });
  res.end(cuerpo);
});
await new Promise(r => srv.listen(0, '127.0.0.1', r));
const navegador = await playwright[CUAL].launch();
const ctx = await navegador.newContext({
  viewport: { width: 764, height: 268 }, deviceScaleFactor: 3, hasTouch: true, serviceWorkers: 'block',
  ...(CUAL === 'chromium' ? { isMobile: true } : {})
});
await ctx.addInitScript(() => {
  localStorage.clear();
  localStorage.setItem('synthigme-telemetry-enabled', 'false'); localStorage.setItem('synthigme-encender-al-abrir', 'true'); localStorage.setItem('synthigme-invitacion-vista', 'true');
  localStorage.setItem('synthigme-language', 'es');
});
const page = await ctx.newPage();
page.on('pageerror', e => console.log('error:', e.message));
await page.goto(`http://127.0.0.1:${srv.address().port}/index.html?vivo`);
await page.waitForFunction(() => document.querySelectorAll('.panel').length >= 7, null, { timeout: 30000 });
await page.waitForTimeout(5000);
if (CUAL === 'chromium') {
  const cdp = await ctx.newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: FRENO });
}

const r = await page.evaluate(async () => {
  const { svgConPanel, crearFotografo } = await import('./assets/js/utils/instantaneaPanel.js');
  const foto = crearFotografo();
  const css = await foto.css();
  const salida = { cssKB: Math.round(css.length / 1024), texturas: [] };
  const c0 = document.createElement('canvas');
  const gl = c0.getContext('webgl2') || c0.getContext('webgl');
  salida.gl = !!gl;
  for (const via of ['blob', 'data']) {
    for (const id of ['panel-3', 'panel-5']) {
      const panel = document.getElementById(id);
      const clon = panel.cloneNode(true);
      clon.removeAttribute('style'); clon.classList.remove('en-lienzo');
      for (const i of clon.querySelectorAll('img')) i.remove();
      const svg = svgConPanel(new XMLSerializer().serializeToString(clon), css, 760, 760);
      const blob = new Blob([svg], { type: 'image/svg+xml' });
      const t0 = performance.now();
      const url = via === 'blob' ? URL.createObjectURL(blob) : await new Promise((res) => {
        const fr = new FileReader(); fr.onload = () => res(fr.result); fr.readAsDataURL(blob);
      });
      const t1 = performance.now();
      const img = new Image();
      await new Promise((res, rej) => { img.onload = res; img.onerror = rej; img.src = url; });
      const t2 = performance.now();
      const l = document.createElement('canvas');
      l.width = l.height = 1520;
      l.getContext('2d').drawImage(img, 0, 0, 1520, 1520);
      const t3 = performance.now();
      let sube = 'sí';
      const tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      try { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, l); gl.generateMipmap(gl.TEXTURE_2D); gl.finish(); }
      catch (e) { sube = `no (${e.name})`; }
      const t4 = performance.now();
      salida.texturas.push({ via, id, svgKB: Math.round(svg.length / 1024), url: Math.round(t1 - t0), cargar: Math.round(t2 - t1), pintar: Math.round(t3 - t2), subir: Math.round(t4 - t3), sube });
    }
  }
  return salida;
});
console.log(`${CUAL}, CPU ×${CUAL === 'chromium' ? FRENO : 1}, hoja de estilos en línea ${r.cssKB} KB, WebGL ${r.gl}`);
console.table(r.texturas);

// De cerca: a un panel con la animación de la aplicación, y parar
await page.evaluate(() => window.__synthAnimateToPanel('panel-3', 600));
await page.waitForTimeout(4000);
const coste = await page.evaluate(async () => {
  const inner = document.getElementById('viewportInner');
  const paneles = [...inner.querySelectorAll(':scope > .panel')];
  const ids = paneles.map(p => p.id);
  const dos = () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
  const espera = (ms) => new Promise(r => setTimeout(r, ms));
  // Lo que tarda el fotograma en que se hace el cambio: del rAF al siguiente mensaje tras pintar
  const medir = async (f) => {
    await espera(700);
    const t = await new Promise((res) => requestAnimationFrame(() => {
      const t0 = performance.now();
      f();
      const canal = new MessageChannel();
      canal.port1.onmessage = () => res(performance.now() - t0);
      canal.port2.postMessage(0);
    }));
    await dos();
    return Math.round(t * 10) / 10;
  };
  const hoja = document.createElement('style');
  hoja.textContent = '#viewportInner > .panel.nada { opacity: 0; } #viewportInner > .panel.cv { content-visibility: hidden; }';
  document.head.appendChild(hoja);
  const orig = inner.style.transform;
  const otra = orig.replace(/scale\(([\d.]+)\)/, (_, s) => `scale(${s * 1.3})`);
  const salida = [];
  for (let v = 0; v < 3; v++) {
    for (const clase of ['cv', 'nada']) {
      const fila = { clase };
      fila.esconder7 = await medir(() => paneles.forEach(p => p.classList.add(clase)));
      fila.mover = await medir(() => { inner.style.transform = otra; });
      fila.enseñar1 = await medir(() => paneles[2].classList.remove(clase));
      fila.enseñar6 = await medir(() => paneles.forEach(p => p.classList.remove(clase)));
      fila.moverVivo = await medir(() => { inner.style.transform = orig; });
      salida.push(fila);
    }
  }
  return { ids, salida };
});
console.log('Coste en el hilo principal (ms), de cerca:');
console.table(coste.salida);
await navegador.close();
srv.close();
