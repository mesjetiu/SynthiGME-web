#!/usr/bin/env node
// Maqueta del panel 7 en relieve: la web de src/, tal cual, con relieve.js enganchado al pintor WebGL
// al servirla. No toca la aplicación. Saca las vistas del móvil y del ordenador, con y sin relieve,
// el paso a plano y lo que cuesta pintarlo.
//
// Uso:  node design/mueble/maqueta_panel7/capturar.mjs <carpetaSalida>
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const WEB = path.resolve(AQUI, '../../../src');
const SALIDA = path.resolve(process.argv[2]);
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.json': 'application/json', '.wasm': 'application/wasm', '.woff2': 'font/woff2' };

const MANDOS = await readFile(path.join(AQUI, '../mandos_panel7.json'), 'utf8');

/** El pintor de la web, con el relieve detrás del panel 7. Si el pintor cambia y no casa, falla aquí. */
function enganchar(fuente) {
  const cambiar = (de, a) => {
    if (fuente.split(de).length !== 2) throw new Error(`pintorMueble.js ha cambiado: «${de}»`);
    fuente = fuente.replace(de, () => a);
  };
  cambiar('const VERTICES = `', `import { crearRelieve, leerValores } from '/maqueta/relieve.js';
import { getAplanado, geometriaVista } from '../utils/muebleState.js';
const MANDOS = ${MANDOS};
window.__relieve = { alto: 1, puesto: true };
const VERTICES = \``);
  cambiar('  let gl = pedir(\'webgl2\');', '  let gl = pedir(\'webgl2\'); let relieve = null; let cuadrado = null;');
  cambiar('    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());', '    cuadrado = gl.createBuffer(); relieve = crearRelieve(gl, MANDOS); window.__relieve.gl = gl; window.__relieve.de = relieve; gl.useProgram(programa);\n    const elPrograma = programa; window.__relieve.volver = () => { gl.useProgram(elPrograma); gl.bindBuffer(gl.ARRAY_BUFFER, cuadrado); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); };\n    gl.bindBuffer(gl.ARRAY_BUFFER, cuadrado);');
  cambiar('      if (vieja) gl.deleteTexture(vieja.t);', '      if (vieja) gl.deleteTexture(vieja.t);\n      if (id === \'panel-output\') { relieve.actualizar(leerValores(MANDOS)); window.__relieve.volver(); }');
  cambiar('        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);', `        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        if (p.id === 'panel-output' && window.__relieve.puesto) {
          relieve.pintar({ ...escena, perspectiva: geometriaVista().g.perspectiva }, vista, p, 1 - getAplanado(), window.__relieve.alto);
          window.__relieve.volver();
        }`);
  return fuente;
}

const srv = createServer(async (req, res) => {
  const url = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  const fich = url.startsWith('/maqueta/') ? path.join(AQUI, url.slice(9)) : path.join(WEB, url === '/' ? 'index.html' : url);
  if (![WEB, path.dirname(AQUI)].some(d => fich.startsWith(d))) { res.writeHead(403).end(); return; }
  try {
    let cuerpo = await readFile(fich);
    if (url.endsWith('/ui/pintorMueble.js')) cuerpo = enganchar(String(cuerpo));
    res.writeHead(200, { 'Content-Type': MIME[path.extname(fich)] || 'application/octet-stream', 'Cache-Control': 'no-store' }).end(cuerpo);
  } catch (err) {
    if (err.code !== 'ENOENT') console.error(url, err.message);
    res.writeHead(404).end();
  }
});
await new Promise(r => srv.listen(Number(process.env.PUERTO) || 0, process.env.PUERTO ? '0.0.0.0' : '127.0.0.1', r));
await mkdir(SALIDA, { recursive: true });

const VENTANAS = [
  { nombre: 'movil', viewport: { width: 764, height: 324 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true },
  { nombre: 'escritorio', viewport: { width: 1900, height: 1010 }, deviceScaleFactor: 2 }
];
const navegador = await chromium.launch();
const cuentas = {};
for (const { nombre, ...opciones } of VENTANAS) {
  const ctx = await navegador.newContext({ ...opciones, serviceWorkers: 'block' });
  await ctx.addInitScript(() => {
    localStorage.clear();
    localStorage.setItem('synthigme-telemetry-enabled', 'false');
    localStorage.setItem('synthigme-language', 'es');
  });
  const page = await ctx.newPage();
  page.on('pageerror', e => console.error(nombre, e.message));
  await page.goto(`http://127.0.0.1:${srv.address().port}/index.html`);
  await page.waitForFunction(() => document.querySelectorAll('.panel').length >= 7, null, { timeout: 30000 });
  await page.waitForTimeout(4000);
  await page.evaluate(() => {
    document.querySelectorAll('.toast, .orientation-hint, .splash, #splash').forEach(e => e.remove());
    // Algunos valores, como en fotos/00, para que se vea que los enseña
    const app = window._synthApp;
    app._outputChannelsPanel.deserialize({
      channels: [0, 9.5, 9.6, 7, 9.8, 9.7, 5, 3].map((level, i) => ({ level, power: i % 3 === 0, filter: [0, -3, 2, 0, 4, -2, 1, 0][i], pan: [0, 1, -2, 3, 0, -4, 2, 0][i] }))
    });
    document.querySelectorAll('#panel-output .joystick-handle').forEach((a, i) => { a.style.left = ['50%', '78%'][i]; a.style.top = ['50%', '30%'][i]; });
  });
  await page.waitForFunction(() => window.__relieve?.de?.triangulos > 0, null, { timeout: 60000 });
  await page.waitForTimeout(6000);
  const foto = (que) => page.screenshot({ path: path.join(SALIDA, `${nombre}-${que}.png`), caret: 'initial' });
  const repintar = async (o) => {
    await page.evaluate(async (o) => {
      Object.assign(window.__relieve, o);
      const { getVistaHibrida } = await import('./assets/js/ui/vistaHibrida.js');
      getVistaHibrida().repintar?.();
      document.dispatchEvent(new CustomEvent('synth:luzArmarioChange', { detail: {} }));
    }, o);
    await page.waitForTimeout(600);
  };
  await repintar({ puesto: false });
  await foto('ahora');
  await repintar({ puesto: true });
  await foto('relieve');
  // El paso a plano, solo en el lienzo: al llegar, idéntico al de ahora
  const aplanar = async (t) => {
    await page.evaluate(async (t) => {
      document.getElementById('viewportInner').style.visibility = 'hidden';
      const { setAplanado } = await import('./assets/js/utils/muebleState.js');
      setAplanado(t);
    }, t);
    await repintar({});
  };
  for (const t of [0, 0.35, 0.7, 0.97, 1]) { await aplanar(t); await foto(`aplanado-${t}`); }
  await repintar({ puesto: false });
  await foto('aplanado-1-ahora');
  // Lo que cuesta un fotograma entero, con y sin relieve, esperando a la tarjeta (aquí, por software)
  await aplanar(0);
  cuentas[nombre] = await page.evaluate(async () => {
    const { getVistaHibrida } = await import('./assets/js/ui/vistaHibrida.js');
    const r = window.__relieve;
    const px = new Uint8Array(4);
    const medir = (puesto) => {
      r.puesto = puesto;
      const t = performance.now();
      for (let i = 0; i < 60; i++) { getVistaHibrida().repintar(); r.gl.readPixels(0, 0, 1, 1, r.gl.RGBA, r.gl.UNSIGNED_BYTE, px); }
      return +((performance.now() - t) / 60).toFixed(2);
    };
    medir(true);
    return { triangulos: r.de.triangulos, sin: medir(false), con: medir(true), sinOtraVez: medir(false), conOtraVez: medir(true) };
  });
  await ctx.close();
}
await writeFile(path.join(SALIDA, 'cuentas.json'), JSON.stringify(cuentas, null, 1));
console.log(cuentas);
await navegador.close();
if (!process.env.PUERTO) srv.close();
