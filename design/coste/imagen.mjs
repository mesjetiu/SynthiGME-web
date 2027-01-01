#!/usr/bin/env node
// En qué se va la imagen mientras suena una demo, y qué se ahorra quitando cada capa (imagen_pagina.mjs, CAPAS). Callado. Sin tocar src/: las capas se apagan desde aquí.
//   Aquí:          flock -o <cerrojo> env PUERTO=9781 node design/coste/imagen.mjs [carpeta de la web=../../src]
//   En un Android: node design/coste/imagen.mjs <serie de adb> <carpeta de salida>      la web publicada, 10 minutos como mucho, y queda todo como estaba
//                  node design/coste/imagen.mjs <serie> --devolver                       si la vez anterior no pudo dejarlo
//   DEMO=tocata-en-re DESDE=131000 DURA=6000   el trozo (ms)      VUELTAS=6      CAPAS=luz,trozos   solo esas (siempre va la entera, y `todo`)
//   SIN=escena   esas, quitadas siempre, también en la «entera»: sin tarjeta, pintar el mueble lo tapa todo, y así se ve lo que cada capa le cuesta a la página
//   ANCHO=1480 ALTO=924 DPR=2   la pantalla, aquí      TARJETA=1   aquí, pintando por una tarjeta de mentira, como en un móvil      GUARDA=<carpeta>   los datos
//   MINUTOS=7   en el Android, hasta cuándo se empiezan vueltas (el resto es abrir y devolver)      DELANTE=<paquete>, WEB=<dirección>, VOLUMEN=0, ADB=<ruta>
// Cada vuelta pasa por todas, la entera entre medias, y al revés en las pares. Un contador de fotogramas va siempre puesto: obliga a uno por refresco también con todo quitado.
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';
import { calentado, VIGIA } from './calor.mjs';
import { ABRE, CAPAS, CATEGORIAS, fotogramas, frente, GANCHOS, mediana, PASADA, reparto, trozoDe } from './imagen_pagina.mjs';

const E = process.env, DEMO = E.DEMO ?? 'tocata-en-re', DESDE = +(E.DESDE ?? 131000), DURA = +(E.DURA ?? 6000), VUELTAS = +(E.VUELTAS ?? 6), ENTRADA = 2000;
const espera = (ms) => new Promise(r => setTimeout(r, ms)), aqui = import.meta.dirname;
const trozo = trozoDe(DEMO, JSON.parse(readFileSync(path.join(aqui, `../../src/assets/demos/${DEMO}.sesion.json`))), DESDE, DURA, ENTRADA);
const pedidas = E.CAPAS ? E.CAPAS.split(',') : Object.keys(CAPAS);
for (const c of pedidas) if (!CAPAS[c]) { console.error(`No hay capa «${c}»: ${Object.keys(CAPAS).join(', ')}`); process.exit(2); }
const SIEMPRE = E.SIN ? E.SIN.split(',') : [];
const CONDICIONES = [['entera', SIEMPRE], ...pedidas.filter(c => !SIEMPRE.includes(c)).map(c => [`sin ${c}`, [...SIEMPRE, c]]), ['sin todo', Object.keys(CAPAS)]];

// ── Las vueltas ─────────────────────────────────────────────────────────────

/** @param {{evaluar: Function, traza: () => Promise<() => Promise<object[]>>, sigue?: () => void, hasta?: number}} con */
async function vueltas({ evaluar, traza, sigue = () => {}, hasta = Infinity, guarda }) {
  await evaluar(ABRE, [DEMO]);
  const datos = [];
  let larga = 0;
  for (let v = 1; v <= VUELTAS && Date.now() + larga < hasta; v++) {
    const orden = v % 2 ? CONDICIONES : [...CONDICIONES].reverse(), esta = {}, t = Date.now();
    for (const [nombre, quita] of orden) {
      sigue();
      const acaba = await traza(), d = await evaluar(PASADA, [{ quita, entrada: ENTRADA, dura: DURA }]), tr = await acaba();
      if (d.tapada) throw new Error('se ha tapado la pantalla');
      if (d.audio !== 'running') throw new Error(`el sonido se ha parado (${d.audio})`);
      if (E.TRAZAS) writeFileSync(path.join(E.TRAZAS, `${nombre.replace(' ', '-')}-${v}.json`), JSON.stringify(tr));
      const s = d.ms / 1000;
      esta[nombre] = { ...fotogramas(d.t, d.ms), ...reparto(tr), huecos: d.huecos, mudo: d.mudo === null ? null : 1000 * d.mudo, luces: d.luces, escenas: d.escenas / s, fotos: d.fotos / s, tubos: d.tubo / s };
    }
    datos.push(esta); larga = Date.now() - t;
    console.log(`vuelta ${v}: entera ${esta.entera.fps.toFixed(1)} f/s, sin todo ${esta['sin todo'].fps.toFixed(1)} · ${(larga / 1000).toFixed(0)} s`);
    if (guarda) writeFileSync(path.join(guarda, `imagen-${DEMO}.json`), JSON.stringify({ demo: DEMO, desde: DESDE, dura: DURA, datos }));
  }
  return datos;
}

const COLUMNAS = [['fps', 'f/s'], ['peor', 'peor'], ['saltos', '>50/s'], ['página', 'página'], ['código', 'código'], ['estilo', 'estilo'], ['colocar', 'coloc.'], ['pintar', 'pintar'], ['componer', 'comp.'], ['otro', 'otro'], ['trozos', 'hilos'], ['tarjeta', 'tarjeta'], ['rato95', 'rato95'], ['ratoPeor', 'ratoPeor'], ['huecos', 'huecos']];
function contar(datos) {
  const de = (n, k) => datos.map(d => d[n][k]), n1 = (x) => (Number.isFinite(x) ? x.toFixed(Math.abs(x) < 10 ? 1 : 0) : '-');
  console.log(`\n${DEMO}, de ${DESDE / 1000} a ${(DESDE + DURA) / 1000} s, ${datos.length} vueltas${SIEMPRE.length ? `, siempre sin ${SIEMPRE.join(' ni ')}` : ''}. Ms por cada segundo, salvo f/s; «peor», «rato95» y «ratoPeor», ms seguidos. Mediana, y lo que va de la menor a la mayor`);
  console.log(['', ...COLUMNAS.map(c => c[1])].join(' | '));
  for (const [n] of CONDICIONES) console.log([n, ...COLUMNAS.map(([k]) => { const v = de(n, k); return v.includes(null) ? 'no lo dice' : `${n1(mediana(v))} (${n1(Math.min(...v))}-${n1(Math.max(...v))})`; })].join(' | '));
  console.log('\nLo que cambia al quitarla, contra la entera de su vuelta: mediana (menor a mayor)');
  for (const [n] of CONDICIONES.slice(1)) console.log(`${n}: ${[['fps', 'f/s'], ['página', 'página'], ['tarjeta', 'tarjeta'], ['trozos', 'hilos'], ['rato95', 'rato95'], ['peor', 'peor']].map(([k, r]) => { const [m, a, b] = frente(de('entera', k), de(n, k)); return `${r} ${n1(m)} (${n1(a)} a ${n1(b)})`; }).join(' · ')}`);
  const m = (k) => n1(mediana(de('entera', k)));
  console.log(`\nEntera, por segundo: ${m('escenas')} veces el mueble, ${m('tubos')} el tubo, ${m('fotos')} trozos de foto subidos · luces a la vez, hasta ${n1(Math.max(...de('entera', 'luces')))}`);
}

/** Empieza una traza; lo que devuelve la acaba y la trae. `mandar` habla con el navegador, y `alOir` apunta a quien escuche el final. */
const trazador = (mandar, alOir) => async () => {
  await mandar('Tracing.start', { transferMode: 'ReturnAsStream', traceConfig: { includedCategories: CATEGORIAS, excludedCategories: ['*'], recordMode: 'recordAsMuchAsPossible' } });
  return async () => {
    const fin = new Promise((ok, mal) => { const reloj = setTimeout(() => mal(new Error('la traza no acaba')), 60000); alOir(({ stream }) => { clearTimeout(reloj); ok(stream); }); });
    fin.catch(() => {});
    await mandar('Tracing.end');
    const handle = await fin; let t = '';
    for (;;) { const r = await mandar('IO.read', { handle, size: 1 << 21 }); t += r.base64Encoded ? Buffer.from(r.data, 'base64') : r.data; if (r.eof) break; }
    await mandar('IO.close', { handle });
    return JSON.parse(t).traceEvents;
  };
};
const ANTES = `(${GANCHOS})(${JSON.stringify(trozo)}); ${VIGIA}`;

// ── Aquí ────────────────────────────────────────────────────────────────────

async function enCasa(web = '../../src') {
  const { chromium } = await import('playwright'), { abrir } = await import('../tutoriales/servir.mjs');
  const cache = `${homedir()}/.cache/ms-playwright`, executablePath = E.CHROMIUM ?? readdirSync(cache).filter(d => /^chromium-\d+$/.test(d)).sort((a, b) => b.split('-')[1] - a.split('-')[1]).map(d => `${cache}/${d}/chrome-linux64/chrome`).find(existsSync);
  const lanzar = chromium.launch.bind(chromium); let navegador;
  const tarjeta = E.TARJETA ? ['--ignore-gpu-blocklist', '--enable-gpu-rasterization', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-software-compositing-fallback'] : [];
  chromium.launch = async (o = {}) => (navegador = await lanzar({ ...o, executablePath, args: [...(o.args ?? []), '--headless=new', '--enable-blink-features=AudioContextPlaybackStats', ...tarjeta] }));
  const { page, cerrar, errores } = await abrir({ web, ancho: +(E.ANCHO ?? 1480), alto: +(E.ALTO ?? 924), dpr: +(E.DPR ?? 2), antes: { content: ANTES } });
  try {
    await page.waitForFunction(() => window._synthApp.engine.audioCtx?.state === 'running', null, { timeout: 30000 });
    console.log(await calentado(page));
    const cdp = await navegador.newBrowserCDPSession(); let oye; cdp.on('Tracing.tracingComplete', (p) => oye(p));
    if (E.GUARDA) mkdirSync(E.GUARDA, { recursive: true });
    contar(await vueltas({ evaluar: (f, a) => page.evaluate(`(${f})(...${JSON.stringify(a)})`), traza: trazador((m, p) => cdp.send(m, p), (f) => { oye = f; }), guarda: E.GUARDA }));
    if (errores.length) console.log(`errores de la página: ${errores.length} · ${errores[0].slice(0, 200)}`);
  } finally { await cerrar(); }
  return 0;
}

// ── En el aparato ───────────────────────────────────────────────────────────

async function enAndroid(SERIE, SALIDA) {
  const { aparato, BAJITO, corto, LLAVE, LO_NUESTRO } = await import('./aparato_android.mjs');
  const { ADB, DELANTE, ALLI, PUERTO_CDP, VOLUMEN = '0', WEB = 'https://mesjetiu.github.io/SynthiGME-web/', MINUTOS = '7' } = E;
  const ap = aparato({ SERIE, WEB, ADB, ALLI, DELANTE, PUERTO_CDP }), hasta = Date.now() + 60000 * +MINUTOS;
  if (SALIDA === '--devolver') { await ap.devolver(); console.log(`Devuelto: ${JSON.stringify(ap.comoEsta())}`); return 0; }
  mkdirSync(SALIDA, { recursive: true });
  const cual = ap.cual(); console.log(`${cual.modelo} · Android ${cual.android} · Chrome ${cual.chrome}`);
  if (ap.bloqueado()) { console.error('Hay que desbloquear la pantalla.'); return 1; }
  if (ap.pendiente()) await ap.devolver();
  const antes = ap.comoEsta(); console.log(`Antes: ${JSON.stringify(antes)} · ${JSON.stringify(ap.alimento())}`);
  let codigo = 0, latido, cdp, p, oye, datos, guardado = 'sin mirar', saliendo = false, interrumpe;
  const interrumpido = new Promise((_, mal) => { interrumpe = mal; }); interrumpido.catch(() => {});
  for (const [s, c] of [['SIGINT', 130], ['SIGTERM', 143], ['SIGHUP', 129]]) process.on(s, () => { if (!saliendo) { saliendo = true; interrumpe(Object.assign(new Error('interrumpido'), { codigo: c })); } });
  const sigue = () => { if (saliendo) throw new Error('interrumpido'); };
  const medir = async () => {
    ap.guardar(antes); latido = ap.latir();
    ap.alli(`cmd media_session volume --stream 3 --set ${VOLUMEN}`);
    const calla = ap.volumen() !== +VOLUMEN, oir = (d) => { if (d.method === 'Tracing.tracingComplete') oye?.(d.params); };
    try { cdp = await ap.conectar(oir); } catch { sigue(); ap.alli('am start -n com.android.chrome/com.google.android.apps.chrome.Main'); await espera(4000); cdp = await ap.conectar(oir); }
    sigue();
    p = await ap.abrirSynthi(cdp, LO_NUESTRO, `if (window.top === window) { ${calla ? `(${BAJITO})();` : ''} ${ANTES} }`, true); sigue();
    const llave = await p.evaluar(LLAVE, [], { gesto: true }); sigue();
    if (calla && !await p.evaluar(() => window.__bajito)) throw new Error('la página no se ha callado');
    console.log(`${llave.version} · ${llave.forma} · ${await p.evaluar(() => `${document.body.className.includes('render-performance') ? 'CON EFECTOS RECORTADOS' : 'todos los efectos'}`)}`);
    datos = await vueltas({ evaluar: (f, a) => p.evaluar(f, a, { tope: 90000, gesto: true }), traza: trazador((m, x) => cdp.mandar(m, x, undefined, 60000), (f) => { oye = f; }), sigue, hasta, guarda: SALIDA });
    if (!datos.length) throw new Error('no ha dado tiempo a una vuelta');
    writeFileSync(path.join(SALIDA, `imagen-${DEMO}.json`), JSON.stringify({ ...cual, ...llave, demo: DEMO, desde: DESDE, dura: DURA, alimento: ap.alimento(), datos }));
  };
  try { await Promise.race([medir(), interrumpido]); } catch (e) { codigo = e.codigo ?? 1; console.error(`NO VALE: ${corto(e)}`); }
  saliendo = true; clearInterval(latido);
  const paso = async (que, f) => { try { await f(); } catch (e) { console.error(`${que}: ${corto(e)}`); codigo ||= 1; } };
  p ??= ap.ultima;
  if (p) await paso('No se ha podido comprobar lo guardado por la web', async () => { guardado = await ap.limpiar(cdp, p); if (guardado !== 'como estaban') codigo ||= 1; });
  cdp?.cerrar();
  await paso('NO SE HA PODIDO DEVOLVER (el volumen vuelve solo a los 90 s; con conexión, --devolver)', () => ap.devolver());
  await espera(2000);
  await paso('No se sabe cómo ha quedado', () => { const z = ap.comoEsta(), igual = JSON.stringify(z) === JSON.stringify(antes); console.log(`Como estaba: ${igual ? 'sí' : `NO, ${JSON.stringify(z)}`} · lo guardado por la web, ${guardado} · ${JSON.stringify(ap.alimento())}`); if (!igual) codigo ||= 1; });
  if (datos?.length) contar(datos);
  return codigo;
}

const [uno, dos] = process.argv.slice(2);
(dos ? enAndroid(uno, dos) : enCasa(uno)).then(c => process.exit(c), e => { console.error(`FALLO: ${e.stack}`); process.exit(1); });
