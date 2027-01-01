#!/usr/bin/env node
// ¿Puede salir encendido «lo que hacen los cables»? En el Chrome de un móvil, por adb y callado, con «Viento» sonando: huecos del sonido y fotogramas por segundo, con el rótulo
// quieto y girando el mando, en tres casos que se turnan en la misma página:
//   sin     lo de los cables, apagado en Ajustes
//   antes   encendido, pintando en cada fotograma (la otra versión)
//   ahora   encendido, como está en este árbol
//   MODELO=<el que ha de ser> ANTES=<src de la otra versión> node design/rotulos/cables_en_movil.mjs <serie de adb> <carpeta de salida>
//   MODELO=<el que ha de ser> node design/rotulos/cables_en_movil.mjs <serie de adb> --devolver      si la vez anterior no pudo dejarlo como estaba
//   DELANTE=<paquete> la aplicación que se deja en pantalla al acabar     PUERTO=9771 el de la página     VOLUMEN=0 el de la multimedia; si no se deja bajar, se calla la página
//   PASADAS=8 SEGUNDOS=10 (quieto, y otros tantos girando) MINUTOS=12, el tope     ADB=<ruta>
// Si el aparato no es MODELO, se para sin tocarlo. Sale con 0 si se ha medido entero y el aparato ha quedado como estaba, diga lo que diga la regla. Deja cables.json y cables.png.
// Lo de devolverlo, como en design/coste/demo_en_movil.mjs: con la conexión cortada, el aparato se devuelve solo a los 90 s. Lo prueba cables_en_movil_prueba.sh.
//
// LA REGLA, puesta antes de medir. Por pasada, quieto y girando juntos:
//   huecos      con ello, no más que sin ello: ni la mediana ni la media lo pasan en más de la dispersión de «sin» (la distancia entre sus cuartiles; para la media, que la mueve una
//               sola pasada, un hueco por lo menos). Si una lo pasa y la otra no, o si la dispersión es tan grande que cabría la diferencia que se vio la primera vez, no se sabe.
//   fotogramas  girando, con ello no baja de 50 si sin ello no baja: ni los contados ni los del paso más corriente (medianas).
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { aparato, BAJITO, corto, LLAVE, LO_NUESTRO } from '../coste/aparato_android.mjs';
import { VIGIA } from '../coste/calor.mjs';
import { mediana, PONER, PREPARAR, RATO, SOLTAR } from './cables_variantes.mjs';

export const CASOS = ['sin', 'antes', 'ahora'];
const ORDENES = [[0, 1, 2], [2, 1, 0], [1, 2, 0], [0, 2, 1], [2, 0, 1], [1, 0, 2]];
const AQUI = fileURLToPath(new URL('../../src', import.meta.url)), FICHERO = 'assets/js/ui/rotuloConCables.js', VUELVE_LA_CONEXION = 180, PARA_DEVOLVER = 25;
const espera = (ms) => new Promise(r => setTimeout(r, ms));

// ── La cuenta ───────────────────────────────────────────────────────────────

/** Huecos de más por cada 20 s que se vieron la primera vez: 6,3 con ello y 2,7 sin ello. */
const YA_VISTO = 3.6, FLUIDO = 50, HACEN_FALTA = 8;
const media = (l) => l.reduce((a, b) => a + b, 0) / l.length;
const cuartil = (l, q) => { const o = [...l].sort((a, b) => a - b), i = q * (o.length - 1), b = Math.floor(i); return o[b] + (i - b) * ((o[b + 1] ?? o[b]) - o[b]); };
export const dispersion = (l) => cuartil(l, .75) - cuartil(l, .25);

/**
 * @param {{huecos: number, fps: number, cadencia: number, segundos: number}[]} sin - lo de cada pasada; `fps` y `cadencia`, girando
 * @param {{huecos: number, fps: number, cadencia: number, segundos: number}[]} con
 * @returns {{cumple: 'sí'|'no'|'no se sabe', huecos: 'sí'|'no'|'no se sabe', fotogramas: 'sí'|'no', obliga: boolean, mas: number, masMedia: number, disp: number}}
 */
export function regla(sin, con) {
  const de = (l, k) => l.map(x => x[k]), hs = de(sin, 'huecos'), hc = de(con, 'huecos');
  const mas = mediana(hc) - mediana(hs), masMedia = media(hc) - media(hs), disp = dispersion(hs);
  const pasan = [mas > disp, masMedia > Math.max(1, disp)], caben = disp >= YA_VISTO * sin[0].segundos / 20;
  const huecos = pasan[0] && pasan[1] ? 'no' : pasan[0] || pasan[1] || caben ? 'no se sabe' : 'sí';
  const bien = (l, k) => mediana(de(l, k)) >= FLUIDO, cuales = ['fps', 'cadencia'].filter(k => bien(sin, k));
  const fotogramas = cuales.every(k => bien(con, k)) ? 'sí' : 'no';
  return { cumple: fotogramas === 'no' ? 'no' : huecos, huecos, fotogramas, obliga: cuales.length > 0, mas, masMedia, disp };
}

const coma = (x, n = 1) => String(+x.toFixed(n)).replace('.', ',').replace('-', '−');
const dichas = (l) => `${coma(mediana(l))} (${coma(Math.min(...l))}–${coma(Math.max(...l))}; ${coma(dispersion(l))})`;
/** Las pasadas de cada caso, en una tabla, y lo que dice la regla, si hay bastantes. */
export function informe(todo) {
  const casos = CASOS.filter(c => todo[c].length); if (!casos.length) return 'Ni una pasada.';
  const t = [`Pasadas de cada caso: ${casos.map(c => `${c} ${todo[c].length}`).join(', ')}, de ${todo[casos[0]][0].segundos} s. Mediana (menor–mayor; distancia entre cuartiles)`,
    '| | huecos | quieto | girando | ms mudos | fotogramas girando | al paso más corriente | fotogramas quieto |', '|---|---|---|---|---|---|---|---|'];
  for (const c of casos) t.push(`| ${c} | ${['huecos', 'huecosQuieto', 'huecosGirando', 'mudo', 'fps', 'cadencia', 'fpsQuieto'].map(k => dichas(todo[c].map(x => x[k]))).join(' | ')} |`);
  if (CASOS.some(c => todo[c].length < HACEN_FALTA)) return [...t, `Hacen falta ${HACEN_FALTA} pasadas de cada caso: la regla no se dice.`].join('\n');
  for (const c of casos.slice(1)) {
    const r = regla(todo.sin, todo[c]), mas = (x) => `${x >= 0 ? '+' : ''}${coma(x)}`;
    t.push(`${c.toUpperCase()}: ${{ sí: 'SE CUMPLE LA REGLA', no: 'NO SE CUMPLE LA REGLA', 'no se sabe': 'NO SE SABE SI SE CUMPLE LA REGLA' }[r.cumple]} · huecos, ${r.huecos} (mediana ${mas(r.mas)}, media ${mas(r.masMedia)}, dispersión ${coma(r.disp)}) · fotogramas, ${r.fotogramas}${r.obliga ? '' : ` (sin ello tampoco llega a ${FLUIDO}: la regla no obliga)`}`);
  }
  if (regla(todo.sin, todo.antes).cumple === 'sí') t.push('Ojo: lo de antes también la cumple en esta tanda; no se ha repetido lo de la primera vez, así que no dice que lo de ahora lo arregle.');
  return t.join('\n');
}

// ── La página: las dos versiones a la vez ───────────────────────────────────

const ficheros = (d) => readdirSync(d, { recursive: true, withFileTypes: true }).filter(f => f.isFile()).map(f => path.relative(d, path.join(f.parentPath, f.name))).sort();
/** El módulo que elige entre las dos. Solo vale si es lo único que cambia de una a otra: si no, se estaría midiendo otra cosa. */
export function elige(antes, ahora) {
  const de = ficheros(antes), a = ficheros(ahora), otros = [...new Set([...de, ...a])].filter(f => !de.includes(f) || !a.includes(f) || !readFileSync(path.join(antes, f)).equals(readFileSync(path.join(ahora, f))));
  if (otros.join() !== FICHERO) throw new Error(`las dos versiones han de cambiar solo en ${FICHERO}, y cambian en: ${otros.slice(0, 5).join(', ') || 'nada'}${otros.length > 5 ? `… (${otros.length})` : ''}`);
  const da = (d) => [...readFileSync(path.join(d, FICHERO), 'utf8').matchAll(/^export (?:function (\w+)|.*)/gm)].map(m => m[1] ?? '?').sort(), x = da(antes);
  if (x.join() !== da(ahora).join() || x.includes('?')) throw new Error(`${FICHERO} no da lo mismo en las dos versiones, o da algo que no es una función`);
  const n = path.basename(FICHERO);
  return `import * as antes from './${n}?antes';\nimport * as ahora from './${n}?ahora';\nconst cual = () => window.__antes ? antes : ahora;\n${x.map(f => `export const ${f} = (...a) => cual().${f}(...a);`).join('\n')}\n`;
}

const TIPOS = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.avif': 'image/avif', '.wasm': 'application/wasm', '.woff2': 'font/woff2' };
function servir(antes, puerto) {
  const doble = elige(antes, AQUI), s = createServer((pide, da) => {
    const u = new URL(pide.url, 'http://x'), cual = decodeURIComponent(u.pathname).slice(1) || 'index.html', f = path.join(u.search === '?antes' ? antes : AQUI, cual);
    const esta = f.startsWith(path.resolve(u.search === '?antes' ? antes : AQUI) + path.sep) && existsSync(f) && statSync(f).isFile();
    da.writeHead(esta ? 200 : 404, { 'content-type': esta ? TIPOS[path.extname(f)] ?? 'application/octet-stream' : 'text/html', 'cache-control': 'no-store' });
    da.end(!esta ? 'no está' : cual === FICHERO && !u.search ? doble : readFileSync(f));
  });
  return new Promise((ok, mal) => s.once('error', mal).listen(puerto, '127.0.0.1', () => ok(s)));
}

const VERSION = (antes) => { window.__cables.m._hideTooltip(); window.__antes = antes; };
const SIGUE_BIEN = () => ({ tapada: !!window.__tapada || document.hidden, audio: window._synthApp.engine.audioCtx.state });

// ── La tanda ────────────────────────────────────────────────────────────────

async function principal([SERIE, SALIDA]) {
  const nacido = Date.now(), { MODELO, ANTES, ADB, ALLI, DELANTE, PUERTO_CDP, VOLUMEN = '0', PUERTO = '9771', PASADAS = '8', SEGUNDOS = '10', MINUTOS = '12' } = process.env;
  const devolver = SALIDA === '--devolver', WEB = `http://127.0.0.1:${PUERTO}/`, pasan = () => (Date.now() - nacido) / 1000;
  if (!SERIE || !SALIDA || !MODELO || (!ANTES && !devolver)) { console.error('Falta la serie de adb, la carpeta de salida, MODELO o ANTES: las primeras líneas de este guion dicen cómo'); return 2; }
  const ap = aparato({ SERIE, WEB, ADB, ALLI, DELANTE, PUERTO_CDP }), cual = ap.cual();
  if (cual.modelo !== MODELO) { console.error(`No es el aparato esperado (${cual.modelo}): no se toca.`); return 1; }
  if (devolver) { await ap.devolver(); console.log(`Devuelto: ${JSON.stringify(ap.comoEsta())}`); return 0; }
  console.log(`Android ${cual.android} · Chrome ${cual.chrome} · ${ap.bloqueado() ? 'PANTALLA BLOQUEADA' : 'desbloqueado'}`);
  if (ap.bloqueado()) { console.error('Hay que desbloquear la pantalla.'); return 1; }

  let servidor;
  try { servidor = await servir(path.resolve(ANTES), +PUERTO); } catch (e) { console.error(`No se puede servir la página, y no se ha tocado nada: ${corto(e)}`); return 1; }
  if (ap.pendiente()) await ap.devolver();
  const antes = ap.comoEsta(), calor = () => { const t = /temperature: (\d+)/.exec(ap.alli('dumpsys battery'))?.[1]; return { grados: t ? t / 10 : null, ...ap.alimento() }; };
  console.log(`Antes: ${JSON.stringify(antes)}`);

  let reverso = false, latido, cdp, p, saliendo = false, interrumpe, datos;
  const errores = [], todo = Object.fromEntries(CASOS.map(c => [c, []])), r = { cuando: new Date().toISOString(), android: cual.android, chrome: cual.chrome, todo };
  const interrumpido = new Promise((_, mal) => { interrumpe = mal; }); interrumpido.catch(() => {});
  for (const [s, codigo] of [['SIGINT', 130], ['SIGTERM', 143], ['SIGHUP', 129]]) process.on(s, () => {
    if (saliendo) return console.error('Ya se está devolviendo: un momento.');
    saliendo = true; interrumpe(Object.assign(new Error('interrumpido'), { codigo }));
  });
  const sigue = () => { if (saliendo) throw new Error('interrumpido'); };

  const medir = async () => {
    ap.adb('reverse', '--no-rebind', `tcp:${PUERTO}`, `tcp:${PUERTO}`); reverso = true;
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
    const llave = await p.evaluar(LLAVE, [], { gesto: true }); sigue();
    if (callaPagina && !await p.evaluar(() => window.__bajito)) throw new Error('la página no se ha callado');
    if (!llave.cuenta) throw new Error('este navegador no da la cuenta de huecos (hace falta Chrome 148): no se mide');
    await p.evaluar(() => { window.__tapada = document.hidden; });
    const listo = await p.evaluar(PREPARAR, [], { tope: 60000 }); sigue();
    if (!listo.ve || !listo.avisos) throw new Error(`el mando no está a la vista o ningún cable lo mueve: ${JSON.stringify(listo)}`);
    Object.assign(r, { forma: llave.forma, listo, calor: [calor()] });
    console.log(`${llave.forma} · a los ${pasan().toFixed(0)} s, a medir · ${JSON.stringify(r.calor[0])}`);

    let larga = 3 * (2 * SEGUNDOS + 2);
    for (let v = 0; v < +PASADAS; v++) {
      const quedan = 60 * MINUTOS - PARA_DEVOLVER - pasan();
      if (quedan < larga) throw new Error(`no caben ${PASADAS} pasadas en ${MINUTOS} minutos: se queda en ${v}`);
      const de = pasan();
      for (const c of ORDENES[v % ORDENES.length].map(i => CASOS[i])) {
        await p.evaluar(VERSION, [c === 'antes']); await p.evaluar(PONER, [c === 'sin' ? 'sin' : 'todo']); sigue();
        const q = await p.evaluar(RATO, [false, 1000 * SEGUNDOS]); sigue();
        const g = await p.evaluar(RATO, [true, 1000 * SEGUNDOS]); sigue();
        const { tapada, audio } = await p.evaluar(SIGUE_BIEN);
        if (tapada) throw new Error('se ha tapado la pantalla');
        if (audio !== 'running') throw new Error(`el sonido se ha parado (${audio})`);
        if ((c === 'sin') !== !(q.dibujos + g.dibujos)) throw new Error(`en «${c}» se han visto ${q.dibujos + g.dibujos} dibujos de los cables: no se mide lo que se dice`);
        const x = { segundos: 2 * SEGUNDOS, huecos: q.huecos + g.huecos, huecosQuieto: q.huecos, huecosGirando: g.huecos, mudo: q.mudo + g.mudo, fps: g.fps, cadencia: g.cadencia, fpsQuieto: q.fps, reloj: [q.reloj, g.reloj], dibujos: [q.dibujos, g.dibujos], a: +pasan().toFixed(0) };
        todo[c].push(x);
        console.log(`${v + 1} ${c.padEnd(5)} · quieto: ${q.huecos} huecos, ${q.mudo} ms mudos, ${q.fps} fotogramas/s · girando: ${g.huecos} huecos, ${g.mudo} ms mudos, ${g.fps} fotogramas/s (lo corriente, ${g.cadencia})`);
      }
      larga = Math.max(larga, pasan() - de);
    }
    r.calor.push(calor());
    await p.evaluar(VERSION, [false]); await p.evaluar(PONER, ['todo']);
    writeFileSync(path.join(SALIDA, 'cables.png'), Buffer.from((await p.pag('Page.captureScreenshot', { format: 'png' })).data, 'base64'));
    await p.evaluar(SOLTAR);
  };

  let codigo = 0;
  try { mkdirSync(SALIDA, { recursive: true }); await Promise.race([medir(), interrumpido]); } catch (e) { codigo = e.codigo ?? 1; r.falla = e.codigo ? 'interrumpido' : corto(e); console.error(`NO VALE: ${r.falla}`); }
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
    console.error('NO SE HA PODIDO DEVOLVER: el volumen y la aplicación de delante los devuelve el aparato solo a los 90 s, y la pestaña se calla y se vacía a los 60. Con conexión, --devolver la cierra.');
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
    await paso('No se sabe cómo ha quedado', async () => {
      const enPantalla = () => /mCurrentFocus=.*?([\w.]+)\//.exec(ap.alli('dumpsys window'))?.[1];
      let delante; for (let i = 0; i < 8; i++) { await espera(i ? 1000 : 2000); delante = enPantalla(); if (!DELANTE || delante === DELANTE) break; }
      const z = ap.comoEsta(), igual = JSON.stringify(z) === JSON.stringify(antes);
      console.log(`Como estaba: ${igual ? 'sí' : `NO, ${JSON.stringify(z)}`} · lo guardado por la web, ${datos ?? 'sin mirar'} · delante, ${delante}`);
      if (!igual || (datos && datos !== 'como estaban') || (DELANTE && delante !== DELANTE)) codigo ||= 1;
    });
  }
  servidor.close();
  r.minutos = +(pasan() / 60).toFixed(1);
  if (errores.length) console.log(`errores en la página: ${[...new Set(errores)].slice(0, 4).join(' | ').slice(0, 500)}`);
  writeFileSync(path.join(SALIDA, 'cables.json'), `${JSON.stringify({ ...r, datos, errores: [...new Set(errores)], vale: codigo === 0 }, null, 1)}\n`);
  console.log(`\n${informe(todo)}\n\n${codigo ? 'LA TANDA NO VALE' : 'Tanda entera'}, en ${coma(r.minutos)} minutos.`);
  return codigo;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) principal(process.argv.slice(2)).then(c => process.exit(c), e => { console.error(corto(e)); process.exit(1); });
