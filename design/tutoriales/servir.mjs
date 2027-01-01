// Lo común de las pruebas en navegador de los tutoriales: sirve src/ y abre el Synthi ya montado.
import * as playwright from 'playwright';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { argumentosDelMicrofono, sinMicrofono } from './voz.mjs';

const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.webp': 'image/webp',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.json': 'application/json', '.woff2': 'font/woff2', '.wasm': 'application/wasm' };

/** Con BANCO (design/multicanal/aplicacion/banco.sh), Chromium saca el sonido a la tarjeta de prueba. `gesto`: el sonido espera al primer toque, como a quien entra (si no, suena solo). `microfono`: 'voz', 'negado' o 'falta' (voz.mjs); los dos primeros, solo en Chromium. `ventana`: con ventana de verdad, para filmar. `parches`: { fichero: (texto) => texto }, para mirar por dentro sin tocar src/. */
export async function abrir({ web = '../../src', ancho = 1280, alto = 720, tactil = false, dpr = 1, almacen = {}, busqueda = '', antes, args = [], microfono, cabeceras = {}, gesto = false, prefs = {}, ventana, parches = {} } = {}) {
  const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), web);
  const srv = createServer(async (req, res) => {
    const url = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    const fich = path.join(raiz, url === '/' ? 'index.html' : url);
    try {
      let cuerpo = await readFile(fich);
      const parche = parches[path.basename(fich)];
      if (parche) cuerpo = parche(String(cuerpo));
      res.writeHead(200, { ...cabeceras, 'Content-Type': MIME[path.extname(fich)] || 'application/octet-stream' });
      res.end(cuerpo);
    } catch { res.writeHead(404).end(); }
  });
  // PUERTO: fijo, para no dar con el de otro
  await new Promise((r, mal) => srv.once('error', mal).listen(+(process.env.PUERTO ?? 0), '127.0.0.1', r));
  // NAVEGADOR=firefox o webkit; para este, WEBKIT=<su pw_run.sh> si el sistema no trae sus bibliotecas
  const { NAVEGADOR = 'chromium', WEBKIT } = process.env;
  const navegador = NAVEGADOR !== 'chromium' ? await playwright[NAVEGADOR].launch({ executablePath: WEBKIT, firefoxUserPrefs: { ...prefs, ...gesto ? {} : { 'media.autoplay.default': 0, 'media.autoplay.blocking_policy': 0 } } })
    : await playwright.chromium.launch({ headless: !ventana, ignoreDefaultArgs: [...ventana ? ['--enable-automation'] : [], ...process.env.BARRAS ? ['--hide-scrollbars'] : [], ...process.env.BANCO ? ['--mute-audio'] : []], args: [...gesto ? [] : ['--autoplay-policy=no-user-gesture-required'], ...args, ...await argumentosDelMicrofono(microfono)] });
  const ctx = await navegador.newContext({ ...ventana ? { viewport: null } : { viewport: { width: ancho, height: alto }, deviceScaleFactor: dpr }, hasTouch: tactil, isMobile: tactil, serviceWorkers: 'block' });
  await ctx.addInitScript((mio) => {
    if (sessionStorage.getItem('preparado')) return;
    sessionStorage.setItem('preparado', '1');
    const base = { 'synthigme-efectos-forzados': 'quality', 'synthigme-telemetry-enabled': 'false', 'synthigme-encender-al-abrir': 'true', 'synthigme-invitacion-vista': 'true', 'synthigme-language': 'es', 'synthigme-modo-trabajo': 'zoom' };
    for (const [k, v] of Object.entries({ ...base, ...mio })) if (v !== null) localStorage.setItem(k, v);
  }, almacen);
  if (microfono === 'falta') await ctx.addInitScript(sinMicrofono);
  if (antes) await ctx.addInitScript(antes);
  const page = await ctx.newPage();
  const errores = [];
  // Si se cae la página, lo que se le pida no contesta nunca: mejor acabar diciéndolo
  page.on('crash', () => { console.error('LA PÁGINA SE HA CAÍDO'); process.exit(3); });
  page.on('pageerror', e => errores.push(e.stack || e.message));
  page.on('console', m => { if (m.type() === 'error') errores.push(m.text()); });
  const espera = (ms) => new Promise(r => setTimeout(r, ms));
  /** La vista híbrida, parada y al día. */
  const parada = () => page.waitForFunction(() => {
    const e = window.__synthVistaHibrida?.estado();
    return !e?.activa || (e.fondosListos && e.alDia === 11 && !e.borradores && !e.moviendo && !e.enseñando && !e.porPintar.length);
  }, null, { timeout: 120000 });
  const montada = async () => {
    await page.waitForFunction(() => window._synthApp && !document.querySelector('.splash, #splash'), null, { timeout: 120000 });
    await parada();
  };
  await page.goto(`http://127.0.0.1:${srv.address().port}/index.html${busqueda}`);
  await montada();
  return { page, ctx, errores, espera, parada, montada, cerrar: async () => { await navegador.close(); srv.close(); } };
}
