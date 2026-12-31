#!/usr/bin/env node
// Tocar una cabecera de las matrices deja encendida su fila o su columna, o las de su grupo (ESTUDIO.md de esta carpeta,
// «Tocar una cabecera»): con el dedo y con el ratón de verdad del navegador, en el panel ampliado y en
// su PiP. Lo que la batería no puede ver: que el toque acierte, que un arrastre, un pellizco, un doble
// toque o el dedo apoyado no enciendan nada y sigan haciendo lo suyo, y cómo se ve.
//
// Uso:  node design/cabeceras-matrices/probar_toque.mjs carpetaDeCapturas
//   NAVEGADOR=chromium|firefox|webkit  [WEBKIT=ejecutable]   WEB=… una web ya servida, en vez de src/
//   NAVEGADOR=escritorio CON=raton  la aplicación de escritorio, sin empaquetar: antes,
//     node scripts/build.mjs --outdir=dist-app, y con xvfb-run -a -s '-screen 0 1600x1000x24'
//   CON=dedo|raton   VISTA=zoom|pip   MEDIDA=1400x900|764x324   PANELES=5,6   FIJAS=0   NITIDEZ=2
//   TRAZA=1  apunta lo que le llega a la página de cada toque y, si no vale, por qué
//   SOLO=zooms  desde la vista general y a cada zoom: un pin y una cabecera han de responder los dos, o ninguno
//   SOLO=mirar  las dos luces y la captura, sin los gestos
import * as motores from 'playwright';
import { createServer } from 'node:http';
import { readFile, mkdir, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { abrirConDedo } from '../sesion/conDedo.mjs';
import { NIVELES, caminoDeCabecera } from '../../src/assets/js/ui/nivelesCabeceras.js';

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const SALIDA = path.resolve(process.argv[2] || path.join(AQUI, 'capturas'));
const { NAVEGADOR = 'chromium', CON = 'dedo', VISTA = 'zoom', MEDIDA = '1400x900', PANELES = '5,6', FIJAS = '1', SOLO = '' } = process.env;
const [ANCHO, ALTO] = MEDIDA.split('x').map(Number);
const DEDO = CON === 'dedo';
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
const fallos = [];
const nombre = [NAVEGADOR, CON, VISTA, MEDIDA, FIJAS === '1' ? '' : 'sueltas'].filter(Boolean).join('-');
const bien = (que, ok, detalle = '') => { if (!ok) fallos.push(que); console.log(`${ok ? 'BIEN' : 'MAL '} ${nombre}: ${que} ${ok ? '' : detalle}`); };

await mkdir(SALIDA, { recursive: true });
let srv = null;
if (!process.env.WEB) {
  const SRC = path.join(process.env.RAIZ || path.join(AQUI, '../..'), 'src');
  const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png',
    '.jpg': 'image/jpeg', '.webp': 'image/webp', '.json': 'application/json', '.woff2': 'font/woff2', '.wasm': 'application/wasm' };
  srv = createServer(async (req, res) => {
    const url = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    const fich = path.join(SRC, url === '/' ? 'index.html' : url);
    try {
      const cuerpo = await readFile(fich);
      res.writeHead(200, { 'Content-Type': MIME[path.extname(fich)] || 'application/octet-stream' });
      res.end(cuerpo);
    } catch { res.writeHead(404).end(); }
  });
  await new Promise((r) => srv.listen(Number(process.env.PUERTO || 9771), '127.0.0.1', r));
  process.env.WEB = `http://127.0.0.1:${srv.address().port}/`;
}

async function abrirEscritorio() {
  const datos = await mkdtemp(path.join(tmpdir(), 'synthi-cabeceras-'));
  const app = await motores._electron.launch({ cwd: path.join(AQUI, '../..'), args: ['.', `--user-data-dir=${datos}`, '--enable-unsafe-swiftshader', '--mute-audio', '--no-sandbox'] });
  await app.evaluate(({ dialog }) => { dialog.showMessageBox = async () => ({ response: 0 }); });
  const p = await app.firstWindow();
  p.on('pageerror', (e) => fallos.push(`error en la página: ${e.message}`));
  await app.evaluate(({ BrowserWindow }, [w, h]) => BrowserWindow.getAllWindows()[0].setContentSize(w, h), [ANCHO, ALTO]);
  await p.evaluate(() => { for (const [k, v] of Object.entries({ 'telemetry-enabled': 'false', 'encender-al-abrir': 'true', 'invitacion-vista': 'true', language: 'es' })) localStorage.setItem(`synthigme-${k}`, v); });
  await p.reload();
  return { js: (t) => p.evaluate(t), raton: p.mouse, foto: (ruta) => p.screenshot({ path: ruta }),
    cerrar: async () => { await app.close(); await rm(datos, { recursive: true, force: true }); } };
}

/** El Synthi abierto: js(texto), dedo(tipo, x, y, id), raton, foto(ruta), cerrar(). */
async function abrir() {
  if (NAVEGADOR === 'escritorio') return abrirEscritorio();
  if (DEDO && NAVEGADOR !== 'chromium') return abrirConDedo(NAVEGADOR, ANCHO, ALTO, fallos);
  const opciones = NAVEGADOR === 'chromium'
    ? { args: ['--ignore-gpu-blocklist', '--enable-gpu-rasterization', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'] }
    : NAVEGADOR === 'webkit' && process.env.WEBKIT ? { executablePath: process.env.WEBKIT } : {};
  const nav = await motores[NAVEGADOR].launch(opciones);
  const ctx = await nav.newContext({ viewport: { width: ANCHO, height: ALTO }, deviceScaleFactor: Number(process.env.NITIDEZ || 2), serviceWorkers: 'block', reducedMotion: VISTA === 'pip' ? 'reduce' : 'no-preference',
    ...(DEDO ? { hasTouch: true, isMobile: true } : {}) });
  await ctx.addInitScript(() => {
    for (const [k, v] of Object.entries({ 'telemetry-enabled': 'false', 'encender-al-abrir': 'true', 'invitacion-vista': 'true', language: 'es', 'efectos-forzados': 'quality' })) localStorage.setItem(`synthigme-${k}`, v);
  });
  if (process.env.TRAZA) await ctx.addInitScript(() => {
    const t0 = {}, casilla = (e) => { const q = document.elementFromPoint(e.clientX, e.clientY); return `${q?.tagName}.${q?.className?.baseVal ?? q?.className}`.slice(0, 60); };
    for (const tipo of ['pointerdown', 'pointerup', 'pointercancel', 'contextmenu', 'dblclick', 'wheel']) window.addEventListener(tipo, (e) => {
      if (tipo === 'pointerdown') t0[e.pointerId] = e.timeStamp;
      console.log(`TRAZA ${tipo} id=${e.pointerId} ${e.isPrimary ? '' : 'NO PRIMARIO '}(${e.clientX?.toFixed(0)},${e.clientY?.toFixed(0)}) t=${e.timeStamp.toFixed(0)} dura=${(e.timeStamp - t0[e.pointerId]).toFixed(0)} tarda=${(performance.now() - e.timeStamp).toFixed(0)} en=${casilla(e)}`);
    }, { capture: true, passive: true });
  });
  const p = await ctx.newPage();
  if (process.env.TRAZA) p.on('console', (m) => { if (m.text().startsWith('TRAZA')) console.log(`      ${m.text()}`); });
  p.on('pageerror', (e) => fallos.push(`error en la página: ${e.message}`));
  await p.goto(process.env.WEB);
  const cdp = DEDO ? await ctx.newCDPSession(p) : null;
  const puestos = new Map();
  return {
    js: (t) => p.evaluate(t),
    dedo: (type, x, y, id = 0) => {
      const este = type === 'touchEnd' ? puestos.get(id) : { x, y, id };
      if (type === 'touchEnd') puestos.delete(id); else puestos.set(id, este);
      return cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [este] : [...puestos.values()] });
    },
    raton: p.mouse,
    foto: (ruta) => p.screenshot({ path: ruta }),
    cerrar: () => nav.close()
  };
}

const { js, dedo, raton, foto, cerrar, toque } = await abrir();
const hasta = async (que, texto, s = 90) => { for (let i = 0; i < s * 4; i++) { if (await js(texto)) return; await espera(250); } throw new Error(`no llega: ${que}`); };

/** Por dónde va la casilla de una fila o de una columna, con el número de la serigrafía (px del panel). */
const fisica = (cual, n) => (cual === 'filas' ? (n <= 96 ? n - 67 : n - 64) : (n <= 33 ? n - 1 : n));
const MM = 760 / 210;
const nivel = (panel, cual, n, cuanto = -1) => caminoDeCabecera(NIVELES[panel][cual], fisica(cual, n)).niveles.at(cuanto);
const sitio = (panel) => js(`(() => { const p = document.getElementById('panel-${panel}'), r = p.getBoundingClientRect();
  const m = (q) => new DOMMatrix(getComputedStyle(p.querySelector('.matriz-cabecera--' + q)).transform);
  return { x: r.x, y: r.y, k: r.width / 760, tx: m('izquierda').e, ty: m('arriba').f }; })()`);
// En los rótulos de grupo, encima de esa fila o columna: su medio puede no estar a la vista
async function dondeCabecera(panel, cual, n, cuanto) {
  const s = await sitio(panel);
  const { ini, fin } = nivel(panel, cual, n);
  const { desde, hasta: tope } = nivel(panel, cual, n, cuanto);
  const [ancho, largo] = [(ini + fin) / 2 * MM, (desde + tope) / 2 * MM];
  const [x, y] = cual === 'columnas' ? [ancho, largo + s.ty] : [largo + s.tx, ancho];
  return [s.x + x * s.k, s.y + y * s.k];
}
/** Lo encendido, por las líneas que se ven: el número de la serigrafía o, si es un grupo, del primero al último. */
const luces = async (panel) => {
  const de = await js(`Object.fromEntries(['columna', 'fila', 'cruce'].map((q) => { const e = document.querySelector('#panel-${panel} .matriz-cabeceras__' + (q === 'cruce' ? q : 'linea--' + q));
    const [a, l] = q === 'fila' ? ['top', 'height'] : ['left', 'width'];
    return [q, getComputedStyle(e).display === 'none' ? null : [parseFloat(e.style[a]), parseFloat(e.style[a]) + parseFloat(e.style[l])]]; }))`);
  const cual = (q, desde, hastaN, px) => {
    if (px === null) return null;
    const [a, b] = ['ini', 'fin'].map((canto, i) => { for (let n = desde; n <= hastaN; n++) if (Math.abs(nivel(panel, q, n)[canto] * MM - px[i]) < 0.5) return n; return '?'; });
    return a === b ? a : `${a}-${b}`;
  };
  return `${cual('columnas', 1, 66, de.columna)}·${cual('filas', 67, 126, de.fila)}${de.cruce === null ? '' : ' cruce'}`;
};
const pines = (panel) => js(`document.querySelectorAll('#panel-${panel} .pin-btn.active').length`);
const son = async (panel, que, cuales) => { const hay = await luces(panel); bien(`P${panel}: ${que}`, hay === cuales, `hay «${hay}» y se esperaba «${cuales}»`); };

// El dedo no espera a que la página conteste: con ella ocupada, el toque duraría de más y sería un dedo apoyado
async function tocar([x, y], ms = 60, clickCount = 1) {
  if (DEDO) { const baja = dedo('touchStart', x, y); await espera(ms); await Promise.all([baja, dedo('touchEnd')]); }
  else { await raton.move(x, y); await raton.down({ clickCount }); await espera(ms); await raton.up({ clickCount }); }
}
async function tocarDosVeces(p) {
  if (!DEDO) { // con el segundo clic contado como tal, o no hay dblclick; y sin esperar a la página
    await raton.move(...p);
    const van = [];
    for (const clickCount of [1, 2]) { van.push(raton.down({ clickCount })); await espera(40); van.push(raton.up({ clickCount })); await espera(90); }
    return Promise.all(van);
  }
  const uno = tocar(p, 40);
  await espera(130);
  return Promise.all([uno, tocar(p, 40)]);
}
/** La página ocupada `ms` desde ya, como cuando el Synthi va cargado. */
const atascar = (ms) => js(`void setTimeout(() => { const t = performance.now(); while (performance.now() - t < ${ms}); }, 30)`);
async function arrastrar([x, y], [dx, dy]) {
  if (DEDO) await dedo('touchStart', x, y); else { await raton.move(x, y); await raton.down(); }
  for (let i = 1; i <= 12; i++) { const p = [x + dx * i / 12, y + dy * i / 12]; await (DEDO ? dedo('touchMove', ...p) : raton.move(...p)); await espera(20); }
  if (DEDO) await dedo('touchEnd'); else await raton.up();
}
async function pellizcar([x, y], hastaD) {
  const id = [0, 1], d0 = 40;
  await dedo('touchStart', x, y, id[0]); await dedo('touchStart', x + d0, y, id[1]);
  for (let i = 1; i <= 12; i++) { await dedo('touchMove', x + d0 + (hastaD - d0) * i / 12, y, id[1]); await espera(20); }
  await dedo('touchEnd', 0, 0, id[1]); await dedo('touchEnd', 0, 0, id[0]);
}
const quieta = async () => {
  await espera(400);
  let antes = '';
  for (let i = 0; i < 80; i++) {
    const ahora = JSON.stringify([await sitio(5), await sitio(6)]) + await js(`(() => { const e = window.__synthVistaHibrida?.estado?.(); return !e || (!e.moviendo && !e.enseñando); })()`);
    if (ahora === antes && ahora.endsWith('true')) return;
    antes = ahora;
    await espera(400);
  }
};
const APARTE = 1100; // para que dos toques seguidos no sean uno doble

/** De la vista general al tamaño k del panel, con los dedos o con la rueda, por pasos y sin pasarse. */
async function acercar(panel, k) {
  for (let i = 0; i < 14; i++) {
    await quieta();
    const s = await sitio(panel), falta = k / s.k;
    if (falta < 1.04) return s;
    // Sobre el centro del panel, o lo más cerca que deje la ventana
    const x = Math.min(ANCHO - 140, Math.max(140, s.x + 380 * s.k)), y = Math.min(ALTO - 60, Math.max(60, s.y + 380 * s.k));
    if (DEDO) await pellizcar([x - 20, y], 40 * Math.min(2.5, falta) + (falta < 1.3 ? 4 : 0));
    else { await raton.move(x, y); await js(`document.elementFromPoint(${x}, ${y}).dispatchEvent(new WheelEvent('wheel', { deltaY: -${Math.min(120, 300 * Math.log(falta))}, ctrlKey: true, clientX: ${x}, clientY: ${y}, bubbles: true, cancelable: true }))`); }
  }
  return sitio(panel);
}
/** Un pin, una columna, una fila y un rótulo de grupo: en qué responde cada uno a este tamaño. */
async function zooms(panel) {
  await js(`window.__synthRestoreViewportState({})`); await espera(1500);
  for (const k of [0, 0.3, 0.4, 0.5, 0.65, 0.8, 1.2]) {
    const s = await acercar(panel, k);
    const plano = !await js(`document.body.classList.contains('mueble-en-perspectiva')`);
    // En su franja, que las franjas fijas tapan pines y otras cabeceras. En perspectiva solo se mira, y vale el panel
    const libre = async ([x, y], de) => x > 5 && y > 5 && x < ANCHO - 60 && y < ALTO - 45 && await js(`!!document.elementFromPoint(${x}, ${y})?.closest('#panel-${panel}${plano ? ` ${de}` : ''}')`);
    const franja = { columnas: '.matriz-cabecera--arriba', filas: '.matriz-cabecera--izquierda' };
    const busca = async (cual, desde, a, b, piso) => { for (let d = 0; d < 60; d++) for (const n of [desde + d, desde - d]) if (n >= a && n <= b && (piso === undefined || caminoDeCabecera(NIVELES[panel][cual], fisica(cual, n)).niveles.length > 1) && await libre(await dondeCabecera(panel, cual, n, piso), franja[cual])) return n; throw new Error(`P${panel} a ${s.k.toFixed(2)}: ninguna de ${cual} a la vista`); };
    const C = await busca('columnas', 27, 1, 66), F = await busca('filas', 88, 67, 126), G = await busca('columnas', 27, 1, 66, 0);
    const pin = await js(`(() => { const c = window._synthApp.${panel === 5 ? 'largeMatrixAudio' : 'largeMatrixControl'}.celdaEnPanel(${fisica('filas', F)}, ${fisica('columnas', C)}); return [${s.x} + (c.x + c.w / 2) * ${s.k}, ${s.y} + (c.y + c.h / 2) * ${s.k}]; })()`);
    if (plano && !await libre(pin, '.matrix-pines')) console.log(`   ojo: en el pin (${pin.map(Math.round)}) hay ${await js(`document.elementFromPoint(${pin})?.className`)}`);
    const habia = await pines(panel);
    // Con el dedo, el primer toque lo elige y el segundo lo pone; en WebKit no sale el `click` de los dedos del protocolo
    for (let i = 0; i < (DEDO ? 2 : 1); i++) { await (DEDO && NAVEGADOR === 'webkit' ? toque(...pin) : tocar(pin)); await espera(APARTE); }
    const elPin = await pines(panel) !== habia;
    await tocar(await dondeCabecera(panel, 'columnas', C)); await espera(APARTE);
    const una = await luces(panel);
    await tocar(await dondeCabecera(panel, 'filas', F)); await espera(APARTE);
    const dos = await luces(panel);
    await foto(path.join(SALIDA, `${nombre}-P${panel}-a${s.k.toFixed(2)}.png`));
    await tocar(await dondeCabecera(panel, 'columnas', G, 0)); await espera(APARTE);
    const grupo = await luces(panel);
    console.log(`   P${panel} escala ${s.k.toFixed(3)} ${plano ? 'plano' : 'EN PERSPECTIVA'} (${s.x.toFixed(0)},${s.y.toFixed(0)}): pin ${elPin ? 'SÍ' : 'no'} · columna ${C} → ${una} · fila ${F} → ${dos} · rótulo → ${grupo}`);
    if (DEDO) bien(`P${panel} a ${s.k.toFixed(2)}: la cabecera responde si responde el pin`, elPin === (una !== 'null·null'), `pin ${elPin}, cabecera ${una}`);
    if (plano) {
      bien(`P${panel} a ${s.k.toFixed(2)}: la que está bajo el dedo`, una === `${C}·null` && dos === `${C}·${F} cruce`, `${una} | ${dos}`);
      bien(`P${panel} a ${s.k.toFixed(2)}: el rótulo de grupo, las suyas`, /^\d+-\d+·/.test(grupo) && grupo.endsWith(`·${F} cruce`), grupo);
    }
    if (k === 1.2) { // Y de vuelta: la luz sigue, y se ve de lejos
      await js(`window.__synthRestoreViewportState({})`); await espera(2500); await quieta();
      await son(panel, 'en la vista general siguen encendidas', grupo);
      await foto(path.join(SALIDA, `${nombre}-P${panel}-general.png`));
    }
    await js(`window._synthApp._resetToDefaults()`); await espera(1000);
  }
}

try {
  await hasta('la aplicación', `!!(window._synthApp?.largeMatrixAudio && document.querySelectorAll('.panel').length >= 7)`);
  await hasta('que se vaya el telón', `!document.querySelector('#splash:not(.hidden), .splash:not(.hidden)')`);
  await espera(3000);
  await js(`document.querySelectorAll('.toast, .orientation-hint').forEach((e) => e.remove())`);
  if (FIJAS !== '1') await js(`document.querySelector('#panel-5 .matriz-cabeceras__boton').click()`);
  for (const panel of PANELES.split(',').map(Number)) {
    if (SOLO === 'zooms') { await zooms(panel); continue; }
    // La PiP, del tamaño de su panel: por dentro no se desplaza (pipManager.js), se mueve la ventana entera
    if (VISTA === 'pip') await js(`(() => { const p = document.getElementById('panel-${panel}'), k = ${ALTO < 500 ? 1.4 : 1.5}; window.__synthPipDebug.open('panel-${panel}', { x: 40, y: 20, width: p.offsetWidth * k, height: p.offsetHeight * k, scale: k }); })()`);
    else {
      await js(`window.__synthAnimateToPanel('panel-${panel}', 0)`);
      await espera(1500);
      await quieta();
      if ((await sitio(panel)).k < 1.4 && DEDO) await pellizcar([ANCHO / 2 - 60, ALTO / 2], 40 * 1.6 / (await sitio(panel)).k);
      // Sueltas, no siguen a la vista: hay que ir a buscarlas
      if (FIJAS !== '1' && DEDO) { await quieta(); const q = await sitio(panel); await arrastrar([ANCHO / 2, ALTO / 2], [Math.max(0, 20 - q.x), Math.max(0, 20 - q.y)]); }
    }
    await quieta();
    const s = await sitio(panel);
    console.log(`   P${panel}: escala ${s.k.toFixed(2)}, en ${s.x.toFixed(0)},${s.y.toFixed(0)}, franjas corridas ${s.tx.toFixed(0)},${s.ty.toFixed(0)}`);
    // Las que caen a la vista: la 27 y la 88, o las más cercanas
    const cabe = async (cual, n) => { const [x, y] = await dondeCabecera(panel, cual, n); return x > 5 && y > 5 && x < ANCHO - 60 && y < ALTO - 45 && await js(`!!document.elementFromPoint(${x}, ${y})?.closest('#panel-${panel}${FIJAS !== '1' ? '' : cual === 'filas' ? ' .matriz-cabecera--izquierda' : ' .matriz-cabecera--arriba'}')`); };
    const elegir = async (cual, desde, minimo, maximo) => { for (let d = 0; d < 40; d++) for (const n of [desde + d, desde - d]) if (n >= minimo && n <= maximo && await cabe(cual, n)) return n; throw new Error(`ninguna de ${cual} a la vista`); };
    const C = await elegir('columnas', 27, 1, 32), F = await elegir('filas', 88, 68, 95);
    const C2 = await elegir('columnas', C + 5, 1, 66), F2 = await elegir('filas', F + 4, 68, 126);
    const col = (n) => dondeCabecera(panel, 'columnas', n), fil = (n) => dondeCabecera(panel, 'filas', n);
    const antes = await pines(panel);

    await tocar(await col(C)); await espera(APARTE);
    await son(panel, `la columna ${C} se enciende`, `${C}·null`);
    await tocar(await fil(F)); await espera(APARTE);
    await son(panel, `la fila ${F} se enciende, y el cruce`, `${C}·${F} cruce`);
    bien(`P${panel}: no se ha puesto ningún pin`, await pines(panel) === antes);
    if (!DEDO) await raton.move(s.x + 30 * s.k, Math.max(s.y, 0) + 20);
    await espera(500);
    await foto(path.join(SALIDA, `${nombre}-P${panel}.png`));
    if (SOLO !== 'mirar') {
      await tocar(await col(C2)); await espera(APARTE);
      await son(panel, 'otra columna cambia solo la columna', `${C2}·${F} cruce`);
      await tocar(await fil(F2)); await espera(APARTE);
      await son(panel, 'otra fila cambia solo la fila', `${C2}·${F2} cruce`);
      await tocar(await fil(F2)); await espera(APARTE);
      await son(panel, 'la misma fila la apaga', `${C2}·null`);
      await tocar(await fil(F)); await espera(APARTE);
      await tocar(await col(C)); await espera(APARTE);
      const las = `${C}·${F} cruce`;
      await son(panel, 'otra vez las dos', las);

      if (DEDO) {
        // Con la página atascada más que un dedo apoyado (TOQUE_MS), un toque corto sigue siendo un toque
        const alli = await col(C2); await atascar(900); await espera(60); await tocar(alli); await espera(APARTE);
        await son(panel, 'un toque corto con la página atascada vale', `${C2}·${F} cruce`);
        await tocar(await col(C)); await espera(APARTE);
      }
      // Los rótulos de grupo: cada piso, lo suyo
      const pisos = (cual, n) => caminoDeCabecera(NIVELES[panel][cual], fisica(cual, n)).niveles.length;
      const abarca = (cual, n, piso) => { const { ini, fin } = nivel(panel, cual, n, piso); const suyos = []; for (let m = cual === 'filas' ? 67 : 1; m <= (cual === 'filas' ? 126 : 66); m++) { const q = nivel(panel, cual, m); if (q.ini >= ini && q.fin <= fin) suyos.push(m); } return `${suyos[0]}-${suyos.at(-1)}`; };
      const conPisos = async (cual, desde, minimo, maximo, cuantos) => { for (let d = 0; d < 60; d++) for (const n of [desde + d, desde - d]) if (n >= minimo && n <= maximo && pisos(cual, n) >= cuantos && await cabe(cual, n)) return n; return null; };
      const gc = await conPisos('columnas', C, 1, 66, 3) ?? await conPisos('columnas', C, 1, 66, 2), gf = await conPisos('filas', F, 67, 126, 2);
      const [deC, deF] = [abarca('columnas', gc, 0), abarca('filas', gf, 0)];
      const rotulo = (cual, n, piso = 0) => dondeCabecera(panel, cual, n, piso);
      await tocar(await rotulo('columnas', gc)); await espera(APARTE);
      await son(panel, `el rótulo «${nivel(panel, 'columnas', gc, 0).rotulo}» enciende las suyas`, `${deC}·${F} cruce`);
      await tocar(await rotulo('filas', gf)); await espera(APARTE);
      await son(panel, `el de filas «${nivel(panel, 'filas', gf, 0).rotulo}», igual`, `${deC}·${deF} cruce`);
      if (!DEDO) await raton.move(s.x + 30 * s.k, Math.max(s.y, 0) + 20);
      await espera(500);
      await foto(path.join(SALIDA, `${nombre}-P${panel}-grupos.png`));
      if (pisos('columnas', gc) > 2) {
        await tocar(await rotulo('columnas', gc, 1)); await espera(APARTE);
        await son(panel, `el piso de dentro, «${nivel(panel, 'columnas', gc, 1).rotulo}», solo las suyas`, `${abarca('columnas', gc, 1)}·${deF} cruce`);
        await tocar(await rotulo('columnas', gc)); await espera(APARTE);
      } else console.log('   ninguna columna de tres pisos a la vista');
      await tocar(await rotulo('filas', gf)); await espera(APARTE);
      await son(panel, 'el mismo rótulo lo apaga', `${deC}·null`);
      await tocar(await fil(F)); await espera(APARTE);
      await tocar(await col(C)); await espera(APARTE);
      await son(panel, 'y una columna sola deja solo esa', las);
      // Sin soltar: el menú del panel, si lo hay, y nada encendido
      await tocar(await col(C2), 900); await espera(700);
      if (DEDO) await son(panel, 'el dedo apoyado no enciende nada', las);
      else { await tocar(await col(C)); await espera(APARTE); }
      await js(`(document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })), document.querySelectorAll('.pip-context-menu, .context-menu').forEach((e) => e.remove()))`);
      await espera(500);

      // El cruce: el pin lo pone quien lo toca. Con el dedo, el primer toque lo elige
      const cruce = async () => { const q = await sitio(panel); const c = await js(`window._synthApp.${panel === 5 ? 'largeMatrixAudio' : 'largeMatrixControl'}.celdaEnPanel(${fisica('filas', F)}, ${fisica('columnas', C)})`); return [q.x + (c.x + c.w / 2) * q.k, q.y + (c.y + c.h / 2) * q.k]; };
      // Los pines van con el `click`, que en WebKit no sale de los dedos del protocolo
      const alPin = async () => (DEDO && NAVEGADOR === 'webkit' ? toque(...await cruce()) : tocar(await cruce()));
      await alPin(); await espera(700);
      if (DEDO) { await alPin(); await espera(700); }
      bien(`P${panel}: el pin del cruce se pone al tocarlo`, await pines(panel) === antes + 1, `${antes} → ${await pines(panel)}`);
      await son(panel, 'y las luces siguen', las);
      const depaso = await js(`document.querySelectorAll('#panel-${panel} .matriz-cabecera__luz.is-encendida').length`);
      await foto(path.join(SALIDA, `${nombre}-P${panel}-pin.png`));
      console.log(`   luces de paso encendidas en el pin: ${depaso}`);
      if (!DEDO) {
        await raton.move(...await col(C2), { steps: 4 }); await espera(300);
        await son(panel, 'al irse la de paso, la fija sigue', las);
      }

      // Lo que no es un toque
      const mueve = async (que, gesto, cambia = true) => {
        const a = await sitio(panel);
        await gesto();
        await quieta();
        const b = await sitio(panel);
        const distinto = Math.abs(a.x - b.x) + Math.abs(a.y - b.y) + Math.abs(a.k - b.k) * 100 > 3;
        await son(panel, `${que} no enciende nada`, las);
        if (cambia) bien(`P${panel}: ${que} mueve la vista`, distinto, JSON.stringify([a, b]));
      };
      await mueve('arrastrar desde una columna', async () => arrastrar(await col(C2), [-70, 30]), DEDO);
      await mueve('arrastrar desde una fila', async () => arrastrar(await fil(F2), [50, -40]), DEDO);
      const otroGrupo = await conPisos('columnas', C, 1, 66, 2);
      if (otroGrupo) await mueve('arrastrar desde un rótulo de grupo', async () => arrastrar(await rotulo('columnas', otroGrupo), [-60, 30]), DEDO);
      if (DEDO) {
        // Mientras el panel se vuelve a descubrir, los pines que tapa la franja no pueden quedar encima de ella
        const vigila = FIJAS === '1' && VISTA !== 'pip';
        if (vigila) await js(`(() => { const f = document.querySelector('#panel-${panel} .matriz-cabecera--arriba'); window.__debajo = 0; window.__vigila = true;
          (function mira() { if (!window.__vigila) return; const r = f.getBoundingClientRect(), y = (Math.max(r.top, 0) + r.bottom) / 2;
            const hay = document.elementsFromPoint(${ANCHO / 2}, y), m = hay.findIndex((e) => e.closest('.matrix-container')), c = hay.findIndex((e) => e === f);
            if (m >= 0 && c >= 0 && m < c) window.__debajo++; requestAnimationFrame(mira); })(); })()`);
        await mueve('pellizcar desde una columna', async () => pellizcar(await col(await elegir('columnas', C, 1, 66)), 52));
        if (vigila) { const n = await js(`(window.__vigila = false, window.__debajo)`); bien(`P${panel}: la franja nunca queda debajo de los pines`, n === 0, `${n} fotogramas`); }
      }
      const c3 = await elegir('columnas', C2, 1, 66);
      await mueve(`${DEDO ? 'el doble toque' : 'el doble clic'} en una columna`, async () => { await tocarDosVeces(await col(c3)); await espera(1500); }, false);
      const e2 = await sitio(panel);
      console.log(`   tras el doble: escala ${e2.k.toFixed(2)}`);
      await foto(path.join(SALIDA, `${nombre}-P${panel}-doble.png`));
      const g3 = await conPisos('columnas', C2, 1, 66, 2);
      if (g3) await mueve(`${DEDO ? 'el doble toque' : 'el doble clic'} en un rótulo de grupo`, async () => { await tocarDosVeces(await rotulo('columnas', g3)); await espera(1500); }, false);
      else console.log('   tras el doble, ningún rótulo de grupo a la vista');
      if (VISTA === 'pip') {
        await js(`window.__synthPipDebug.close('panel-${panel}')`); await espera(1500);
        await son(panel, 'al cerrar la PiP, siguen', las);
      }
      await js(`window._synthApp._resetToDefaults()`); await espera(1500);
      await son(panel, 'al reiniciar se apagan', 'null·null');
      bien(`P${panel}: y no queda nada colgado`, await js(`!document.querySelector('#panel-${panel} .matriz-cabeceras .is-fija')`));
    } else if (VISTA === 'pip') { await js(`window.__synthPipDebug.close('panel-${panel}')`); await espera(1500); }
  }
} catch (e) { fallos.push(e.message); console.log('MAL ', nombre, e.stack); await foto(path.join(SALIDA, `${nombre}-fallo.png`)).catch(() => {}); }
console.log(fallos.length ? `FALLOS (${fallos.length}): ${fallos.join(' | ')}` : `TODO BIEN ${nombre}`);
await cerrar();
srv?.close();
process.exit(fallos.length ? 1 : 0);
