#!/usr/bin/env node
// Una demo entera en el Chrome de un Android, por adb: huecos, milisegundos mudos y reloj del sonido en cada parte y en total, y la temperatura. Callado.
//   node design/coste/demo_en_movil.mjs <serie de adb> <id de la demo> <carpeta de salida> [dirección | carpeta compilada]
//        Sin lo último, la web publicada. Una carpeta (docs, dist-app) la sirve él y la quita al acabar.
//   node design/coste/demo_en_movil.mjs <serie> --devolver      si la vez anterior no pudo dejarlo como estaba
//   DELANTE=<paquete> la aplicación que se deja en pantalla al acabar     VOLUMEN=0 el de la multimedia mientras suena; si no se deja bajar, se calla la página
//   PUERTO=8978 el de la carpeta compilada     PUERTO_CDP=0 el del depurador; 0, uno libre     ADB=<ruta>
// Sale con 0 solo si la demo se ha medido entera y el aparato ha quedado como estaba. Deja <id>.json y <id>.png en la carpeta de salida.
// No escribe en lo guardado por la web (aparato_android.mjs). Con la conexión cortada, el aparato se devuelve solo a los 90 s; si vuelve en 3 minutos, se cierra la pestaña.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { aparato, BAJITO, corto, LLAVE, LO_NUESTRO } from './aparato_android.mjs';
import { VIGIA } from './calor.mjs';

const PUBLICADA = 'https://mesjetiu.github.io/SynthiGME-web/', VUELVE_LA_CONEXION = 180;
const espera = (ms) => new Promise(r => setTimeout(r, ms));

// ── La cuenta ───────────────────────────────────────────────────────────────

const entre = (a, b) => ({ segundos: +(b.t - a.t).toFixed(1), huecos: b.huecos === null ? null : b.huecos - a.huecos, mudo: b.huecos === null ? null : Math.round(1000 * (b.mudo - a.mudo)), reloj: +(100 * (b.reloj - a.reloj) / (b.t - a.t)).toFixed(1) });

/**
 * De lo mirado cada segundo, lo de cada parte y lo de toda la demo, y por qué no vale si no vale.
 * @param {{t, reloj, huecos, mudo, parte, estado, va, tapada, audio}[]} m - desde que suena la primera parte hasta que para; `va` en ms, `t`, `reloj` y `mudo` en segundos
 * @param {{partes: number, duracion: number}} demo - cuántas tiene y los ms que dura
 */
export function resumen(m, { partes, duracion }) {
  const cada = []; let desde = m[0], ultima = m[0];
  for (const x of m.slice(1)) {
    if (x.parte !== ultima.parte || x === m.at(-1)) { cada.push({ parte: ultima.parte, ...entre(desde, x) }); desde = x; }
    ultima = x;
  }
  const fin = m.at(-1), sonando = m.filter(x => x.estado === 'sonando'), s = sonando.at(-1);
  const falla = m.some(x => x.huecos === null) ? 'este navegador no da la cuenta de huecos (hace falta Chrome 148)'
    : m.some(x => x.tapada) ? 'se ha tapado la pantalla'
    : m.some(x => x.audio !== 'running') ? `el sonido se ha parado (${m.find(x => x.audio !== 'running').audio})`
    : sonando.some((x, i) => i && x.va < sonando[i - 1].va) ? 'la han vuelto atrás'
    : fin.estado !== 'parado' || s.va + 1000 * (fin.t - s.t) < duracion - 250 ? `se ha quedado en el segundo ${(s.va / 1000).toFixed(0)} de ${(duracion / 1000).toFixed(0)}`
    : Array.from({ length: partes }, (_, i) => i + 1).some(n => !cada.some(c => c.parte === n)) ? 'faltan partes' : null;
  return { partes: cada, entera: m.length > 1 ? entre(m[0], fin) : null, falla };
}

const dicho = (r) => `${r.huecos === null ? 'huecos: no los dice' : `${r.huecos} huecos, ${r.mudo} ms mudos`} · reloj ${r.reloj} % · ${r.segundos} s`;

// ── La carpeta compilada ────────────────────────────────────────────────────

const TIPOS = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.avif': 'image/avif', '.wasm': 'application/wasm', '.woff2': 'font/woff2' };
function servir(carpeta, puerto) {
  const raiz = path.resolve(carpeta), s = createServer((pide, da) => {
    let f = path.join(raiz, decodeURIComponent(new URL(pide.url, 'http://x').pathname)); if (f.endsWith('/')) f += 'index.html';
    const esta = f.startsWith(raiz + path.sep) && existsSync(f) && statSync(f).isFile();
    da.writeHead(esta ? 200 : 404, { 'content-type': esta ? TIPOS[path.extname(f)] ?? 'application/octet-stream' : 'text/html', 'cache-control': 'no-store' });
    da.end(esta ? readFileSync(f) : 'no está');
  });
  return new Promise((ok, mal) => s.once('error', mal).listen(puerto, '127.0.0.1', () => ok(s)));
}

// ── En la página ────────────────────────────────────────────────────────────

const MIRA = () => {
  const { engine: { audioCtx: c }, sesiones: s } = window._synthApp, p = c.playbackStats, { estado, parte } = s.estado, { va, total } = s.momento;
  return { t: performance.now() / 1000, reloj: c.currentTime, huecos: p?.underrunEvents ?? null, mudo: p?.underrunDuration ?? null, parte, estado, va, total, tapada: !!window.__tapada || document.hidden, audio: c.state };
};
const PARTES = async (id) => {
  const r = await fetch(`./assets/demos/${id}.sesion.json`); if (!r.ok) return null;
  const { claves, eventos } = await r.json(), k = claves.indexOf('parte'); return Math.max(...eventos.filter(e => e[1] === k).map(e => e[2]));
};
const PIDE = (id) => { window.__tapada = document.hidden; document.dispatchEvent(new CustomEvent('synth:demos', { detail: { id } })); };

// ── La pasada ───────────────────────────────────────────────────────────────

async function principal([SERIE, ID, SALIDA, DONDE = PUBLICADA]) {
  const { ADB, DELANTE, ALLI, VOLUMEN = '0', PUERTO = '8978', PUERTO_CDP } = process.env, devolver = ID === '--devolver';
  if (!SERIE || !ID || (!SALIDA && !devolver) || !/^[\w-]+$/.test(ID)) { console.error('Falta la serie de adb, la demo o la carpeta de salida: las primeras líneas de este guion dicen cómo'); return 2; }
  const carpeta = !/^https?:/.test(DONDE), WEB = carpeta ? `http://127.0.0.1:${PUERTO}/` : DONDE;
  if (carpeta && !existsSync(path.join(DONDE, 'index.html'))) { console.error(`${DONDE} no es una dirección ni una carpeta compilada`); return 2; }
  const ap = aparato({ SERIE, WEB, ADB, ALLI, DELANTE, PUERTO_CDP });
  if (devolver) { await ap.devolver(); console.log(`Devuelto: ${JSON.stringify(ap.comoEsta())}`); return 0; }

  const cual = ap.cual();
  console.log(`${cual.modelo} · Android ${cual.android} · Chrome ${cual.chrome} · ${ap.bloqueado() ? 'PANTALLA BLOQUEADA' : 'desbloqueado'}`);
  if (ap.bloqueado()) { console.error('Hay que desbloquear la pantalla.'); return 1; }
  if (ap.pendiente()) await ap.devolver();
  const antes = ap.comoEsta(), calor = () => { const t = /temperature: (\d+)/.exec(ap.alli('dumpsys battery'))?.[1]; return t ? t / 10 : null; };
  console.log(`Antes: ${JSON.stringify(antes)}`);

  let servidor, reverso = false, latido, cdp, p, saliendo = false, interrumpe, datos;
  const errores = [], r = { cuando: new Date().toISOString(), demo: ID, web: carpeta ? 'compilada' : WEB, ...cual };
  const interrumpido = new Promise((_, mal) => { interrumpe = mal; }); interrumpido.catch(() => {});
  const señal = (codigo) => () => {
    if (saliendo) return console.error('Ya se está devolviendo: un momento.');
    saliendo = true; interrumpe(Object.assign(new Error('interrumpido'), { codigo }));
  };
  for (const [s, c] of [['SIGINT', 130], ['SIGTERM', 143], ['SIGHUP', 129]]) process.on(s, señal(c));
  const sigue = () => { if (saliendo) throw new Error('interrumpido'); };

  const medir = async () => {
    if (carpeta) { servidor = await servir(DONDE, +PUERTO); sigue(); ap.adb('reverse', '--no-rebind', `tcp:${PUERTO}`, `tcp:${PUERTO}`); reverso = true; }
    ap.guardar(antes); latido = ap.latir();
    ap.alli(`cmd media_session volume --stream 3 --set ${VOLUMEN}`);
    const callaPagina = ap.volumen() !== +VOLUMEN;
    if (callaPagina) console.log('El volumen no se deja bajar: se calla la página.');
    const oir = (d) => { if (d.method === 'Runtime.exceptionThrown') { const e = d.params.exceptionDetails; errores.push(e.exception?.description ?? e.text); } };
    try { cdp = await ap.conectar(oir); } catch {
      // Sin Chrome abierto no hay depurador
      sigue(); ap.alli('am start -n com.android.chrome/com.google.android.apps.chrome.Main'); await espera(4000); cdp = await ap.conectar(oir);
    }
    sigue();
    p = await ap.abrirSynthi(cdp, LO_NUESTRO, `${callaPagina ? `(${BAJITO})();` : ''} ${VIGIA}`, true); sigue();
    await p.pag('Runtime.enable');
    const partes = await p.evaluar(PARTES, [ID]);
    if (!partes) throw new Error(`la demo ${ID} no está en ${WEB}`);
    const llave = await p.evaluar(LLAVE, [], { gesto: true }); sigue();
    Object.assign(r, { version: llave.version, forma: llave.forma });
    if (callaPagina && !await p.evaluar(() => window.__bajito)) throw new Error('la página no se ha callado');
    if (!llave.cuenta) throw new Error('este navegador no da la cuenta de huecos (hace falta Chrome 148): no se mide');
    await espera(8000); sigue();
    r.calor = [calor()];
    console.log(`${llave.version} · ${llave.forma} · ${r.calor[0]} °C`);

    const mira = () => p.evaluar(MIRA), previa = await mira(), m = [];
    await p.evaluar(PIDE, [ID], { gesto: true });
    for (const tope = Date.now() + 60000; ;) {
      const x = await mira(); sigue();
      if (x.estado === 'sonando' && x.parte >= 1) { m.push(x); break; }
      if (Date.now() > tope) throw new Error('la demo no empieza');
      await espera(300);
    }
    r.alAbrir = entre(previa, m[0]); console.log(`al abrirla: ${dicho(r.alAbrir)}`);
    const demo = { partes, duracion: m[0].total }; let dichas = 0;
    const cuenta = (todas) => { const c = resumen(m, demo).partes; for (; dichas < c.length - (todas ? 0 : 1); dichas++) console.log(`parte ${c[dichas].parte} de ${partes}: ${dicho(c[dichas])}`); };
    try {
      do { await espera(1000); m.push(await mira()); sigue(); cuenta(false); } while (m.at(-1).estado === 'sonando' && !m.at(-1).tapada && m.at(-1).audio === 'running');
    } finally { Object.assign(r, resumen(m, demo)); cuenta(true); }
    r.calor.push(calor());
    console.log(`${r.falla ? 'hasta ahí' : 'entera'}: ${dicho(r.entera)} · de ${r.calor.join(' a ')} °C`);
    writeFileSync(path.join(SALIDA, `${ID}.png`), Buffer.from((await p.pag('Page.captureScreenshot', { format: 'png' })).data, 'base64'));
    if (r.falla) throw new Error(r.falla);
  };

  let codigo = 0;
  mkdirSync(SALIDA, { recursive: true });
  try { await Promise.race([medir(), interrumpido]); } catch (e) { codigo = e.codigo ?? 1; r.falla ??= corto(e); if (e.codigo) r.falla = 'interrumpido'; console.error(`NO VALE: ${r.falla}`); }
  saliendo = true;

  // ── Todo como estaba ──────────────────────────────────────────────────────
  const paso = async (que, f) => { try { return await f(); } catch (e) { console.error(`${que}: ${corto(e)}`); codigo ||= 1; } };
  const hay = () => { try { ap.alli('true'); return true; } catch { return false; } };
  if (!hay()) {
    console.error(`Sin conexión con el aparato: se espera hasta ${VUELVE_LA_CONEXION} s.`);
    for (const fin = Date.now() + 1000 * VUELVE_LA_CONEXION; Date.now() < fin && !hay();) {
      await espera(5000);
      if (SERIE.includes(':')) try { execFileSync(ap.ADB, ['connect', SERIE], { timeout: 20000, stdio: 'ignore' }); } catch {}
    }
  }
  clearInterval(latido);
  if (!hay()) {
    console.error('NO SE HA PODIDO DEVOLVER: el volumen lo devuelve el aparato solo a los 90 s, y la pestaña se calla y se vacía a los 60. Con conexión, --devolver la cierra.');
    codigo ||= 1;
  } else {
    await paso('No se ha podido comprobar lo guardado por la web', async () => {
      if (!p) await espera(3000);     // la pestaña puede estar abriéndose
      p ??= ap.ultima; if (!p) return;
      let otra = cdp, q = p;
      try { await p.pag('Runtime.evaluate', { expression: '0' }, 5000); } catch { ap.soltar(); otra = await ap.conectar(); const t = (await ap.nuestras(otra))[0]; if (!t) throw new Error('la pestaña ya no está'); q = Object.assign(await ap.unirse(otra, t.targetId), { antes: p.antes }); }
      datos = await ap.limpiar(otra, q);
    });
    cdp?.cerrar();
    await paso('No se ha podido devolver', () => ap.devolver());
    if (reverso) await paso('La redirección al aparato', () => { try { ap.adb('reverse', '--remove', `tcp:${PUERTO}`); } catch (e) { if (!/not found/.test(corto(e))) throw e; } });
    await espera(2000);
    await paso('No se sabe cómo ha quedado', () => {
      const z = ap.comoEsta(), igual = JSON.stringify(z) === JSON.stringify(antes), delante = /mCurrentFocus=.*?([\w.]+)\//.exec(ap.alli('dumpsys window'))?.[1];
      console.log(`Como estaba: ${igual ? 'sí' : `NO, ${JSON.stringify(z)}`} · lo guardado por la web, ${datos ?? 'sin mirar'} · delante, ${delante}`);
      if (!igual || (datos && datos !== 'como estaban')) codigo ||= 1;
    });
  }
  servidor?.close();
  if (errores.length) console.log(`errores en la página: ${[...new Set(errores)].slice(0, 4).join(' | ').slice(0, 500)}`);
  writeFileSync(path.join(SALIDA, `${ID}.json`), `${JSON.stringify({ ...r, datos, errores: [...new Set(errores)], vale: codigo === 0 }, null, 1)}\n`);
  console.log(codigo ? 'LA PASADA NO VALE.' : 'Pasada entera.');
  return codigo;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) principal(process.argv.slice(2)).then(c => process.exit(c), e => { console.error(corto(e)); process.exit(1); });
