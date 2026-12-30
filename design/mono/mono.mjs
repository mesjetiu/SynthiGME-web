#!/usr/bin/env node
// Un mono con semilla que toca el Synthi entero, callado, y vigila lo que no debería pasar nunca. Ver LEEME.md.
//   node design/mono/mono.mjs <carpeta de resultados> [semillas=1-10] [acciones=300]
//   REPITE=<fichero.json> node …   repite las acciones apuntadas en un fallo, y nada más
//   REDUCE=<fichero.json> node …   busca las menos acciones con que sigue pasando
//   VUELTAS=5 node …               repite la misma lista sobre la misma página y cuenta lo que queda vivo
//   HORA=60 node …                 minutos seguidos en la misma página, semilla tras semilla; cada 10, lo que queda vivo
//   FOTOS=100,400 node …           dos fotos de la memoria, tras tantas acciones; se comparan con comparar_fotos.mjs
//   ESCRITORIO=<perfil vacío> node …   en Electron sin empaquetar, con src/ copiado en dist-app/
//   CERROJO=<fichero> node …       lo coge para abrir, y cada 9 minutos lo suelta y lo vuelve a pedir, con la página abierta
//   VERBO=1 node …                dice cada acción según la hace, con su segundo
//   SABOTAJE=consola|nan|deshacer|gesto node …   rompe eso adrede, para ver que el mono avisa
//   SOLO=pin,mando node …          solo esas acciones       WEB=../../docs  lo compilado (ahí no se mira el historial por dentro)
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { closeSync, existsSync, mkdirSync, openSync, readFileSync, writeFileSync, writeSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { _electron } from 'playwright';
import { abrir } from '../tutoriales/servir.mjs';
import { DENTRO, VIGILAR } from './dentro.mjs';

const [, , carpeta, semillas = '1-10', cuantas = 300] = process.argv, E = process.env;
if (!carpeta) { console.error('falta la carpeta de resultados'); process.exit(2); }
const NACE = Date.now();
mkdirSync(carpeta, { recursive: true });

// Cuánto pesa cada cosa. Lo que no es de tocar (abrir un sonido, reiniciar) corta el historial: poco
const PESOS = { mando: 26, arrastra: 8, rueda: 5, pin: 22, quita: 9, color: 9, deshace: 9, rehace: 6, tecla: 5, secuencia: 3, reinicia: 3, ventana: 3, ajustes: 1, sonido: 2, guarda: 1, recupera: 1, fabrica: 0.5, nada: 1 };
const DEPRISA = ['mando', 'pin', 'quita', 'color', 'deshace', 'rehace', 'reinicia'];   // lo que a veces se hace sin esperar a que acabe lo anterior

export function plan(semilla, n, solo) {
  let s = (semilla * 2654435761) >>> 0;
  const azar = () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const pesos = Object.entries(PESOS).filter(([k]) => !solo || solo.includes(k)), total = pesos.reduce((a, [, p]) => a + p, 0);
  // Algo sonando siempre: se abre un sonido al empezar, y otra vez tras cada revisión (cada 60, contándolo a él) y tras dejarlo de fábrica
  const abre = () => ({ que: 'sonido', a: [+azar().toFixed(6), 0.2, -1, 0] }), sinSonido = solo && !solo.includes('sonido');
  const lista = Array.from({ length: n }, () => {
    let x = azar() * total, que = pesos.at(-1)[0];
    for (const [k, p] of pesos) if ((x -= p) < 0) { que = k; break; }
    const a = [azar(), azar(), azar(), azar()].map(v => +v.toFixed(6)), deprisa = azar() < 0.25 && DEPRISA.includes(que);
    return { que, a, ...(deprisa && { deprisa }) };
  });
  return lista.flatMap((x, i) => (!sinSonido && (i % 59 === 0 || lista[i - 1].que === 'fabrica') ? [abre(), x] : [x])).map((x, i) => ({ n: i + 1, ...x }));
}

/** El escritorio, sin empaquetar: se le ponen los ajustes y la vigilancia, y se vuelve a cargar. */
async function abrirEscritorio(almacen) {
  const app = await _electron.launch({ args: ['.', '--no-sandbox', `--user-data-dir=${E.ESCRITORIO}`, '--enable-unsafe-swiftshader'] }), errores = [];
  await app.evaluate(({ dialog }) => { dialog.showMessageBox = async () => ({ response: 0 }); });
  const page = await app.firstWindow(), lista = () => page.waitForFunction(() => window._synthApp && !document.querySelector('.splash, #splash'), null, { timeout: 120000 });
  await lista();
  await page.addInitScript((mio) => { for (const [k, v] of Object.entries(mio)) localStorage.setItem(k, v); }, { 'synthigme-telemetry-enabled': 'false', 'synthigme-encender-al-abrir': 'true', 'synthigme-invitacion-vista': 'true', 'synthigme-language': 'es', 'synthigme-modo-trabajo': 'zoom', ...almacen });
  await page.addInitScript(VIGILAR);
  page.on('pageerror', e => errores.push(e.stack || e.message)); page.on('console', m => { if (m.type() === 'error') errores.push(m.text()); });
  await page.reload(); await lista(); await page.waitForTimeout(3000);
  return { page, errores, cerrar: () => app.close() };
}

async function abrirSynthi() {
  const almacen = { 'synthigme-efectos-forzados': 'performance', 'synthigme-ask-before-restore': 'false' };
  const s = E.ESCRITORIO ? await abrirEscritorio(almacen) : await abrir({ web: E.WEB ?? '../../src', antes: VIGILAR, ancho: 1000, alto: 600, almacen,
    prefs: { 'media.navigator.permission.disabled': true, 'media.navigator.streams.fake': true } });   // Firefox espera para siempre a que alguien conteste al permiso del micrófono
  s.page.setDefaultTimeout(120000);
  s.page.on('dialog', d => d.accept().catch(() => {}));
  // En lo compilado los módulos van todos en uno: los que el mono necesita sueltos, de src/. La aplicación sigue siendo la compilada
  if (E.WEB) await s.page.route('**/assets/js/**', async (r) => {
    const ruta = new URL(r.request().url()).pathname, aqui = (web) => fileURLToPath(new URL(`../tutoriales/${web}${ruta}`, import.meta.url));
    return existsSync(aqui(E.WEB)) || !existsSync(aqui('../../src')) ? r.continue() : r.fulfill({ path: aqui('../../src'), contentType: 'text/javascript' });
  });
  await s.page.evaluate(DENTRO);
  await s.page.evaluate(() => window.__mono.empezar());
  if (E.SABOTAJE) await s.page.evaluate((x) => window.__mono.sabotear(x), E.SABOTAJE);
  return s;
}

/** El navegador, por turnos con otras pruebas de la misma máquina. */
const turno = {
  async coge() { if (!E.CERROJO || this.c) return; this.c = spawn('flock', [E.CERROJO, 'sh', '-c', 'echo ya; read x'], { stdio: ['pipe', 'pipe', 'inherit'] }); await once(this.c.stdout, 'data'); this.t = Date.now(); },
  async suelta() { if (!this.c) return; const c = this.c; this.c = null; c.stdin.end(); await once(c, 'exit'); await new Promise(r => setTimeout(r, 3000)); },
  async cede() { if (this.c && Date.now() - this.t > 9 * 60000) { await this.suelta(); await this.coge(); } }
};

/** El ratón de verdad: el del navegador, no sucesos inventados. */
async function conElRaton({ page }, accion) {
  const g = await page.evaluate((x) => window.__mono.apuntar(x), accion), { mouse, keyboard } = page;
  if (g.tapado && accion.que === 'arrastra') return;
  await mouse.move(g.x, g.y);
  if (accion.que === 'rueda') {
    if (g.ctrl) await keyboard.down('Control');
    for (let i = 0; i < g.veces; i++) await mouse.wheel(0, g.rueda);
    if (g.ctrl) await keyboard.up('Control');
    return page.waitForTimeout(150);
  }
  const { width, height } = page.viewportSize() ?? await page.evaluate(() => ({ width: innerWidth, height: innerHeight }));
  if (g.puntos.some(([x, y]) => x < 0 || y < 0 || x >= width || y >= height)) throw new Error(`el mono saca el ratón de la página: ${JSON.stringify(g)}`);
  await mouse.down(); for (const [x, y] of g.puntos) await mouse.move(x, y); await mouse.up();
}

/** Hace la lista en una página, y devuelve los fallos con el paso en que salieron. */
async function pasar(s, lista, { hasta, revisar = 60, final = true } = {}) {
  const fallos = [], hechas = [];
  let vistos = s.errores.length;
  const apunta = (n, nuevos) => { for (const f of nuevos) if (!fallos.some(o => o.clase === f.clase)) fallos.push({ n, ...f }); };
  const deConsola = () => s.errores.slice(vistos, vistos = s.errores.length).map(e => ({ clase: `consola: ${e.split('\n')[0].replace(/\d+/g, '#').slice(0, 110)}`, detalle: e.slice(0, 700) }));
  for (const [i, accion] of lista.entries()) {
    if (!E.HORA) await turno.cede();
    if (['arrastra', 'rueda'].includes(accion.que)) await conElRaton(s, accion);
    const r = await s.page.evaluate((x) => window.__mono.hacer(x), accion);
    hechas.push({ ...accion, detalle: r.detalle });
    if (E.VERBO) console.log(((Date.now() - NACE) / 1000).toFixed(1), accion.n, accion.que, r.detalle, r.fallos.map(f => f.clase).join(' | '));
    apunta(accion.n, [...r.fallos, ...deConsola()]);
    if (i % revisar === revisar - 1 || i === lista.length - 1) apunta(accion.n, [...await s.page.evaluate(() => window.__mono.revisar()), ...deConsola()]);
    if (hasta && fallos.some(f => f.clase === hasta)) return { fallos, hechas };
  }
  // Lo del final cuelga un analizador de cada worklet, y Chromium no los suelta: al contar lo que queda vivo, fuera
  if (final) apunta(lista.at(-1)?.n ?? 0, [...await s.page.evaluate(() => window.__mono.alFinal()), ...deConsola()]);
  return { fallos, hechas };
}

async function contar(page) {
  await page.waitForTimeout(3000);
  const cdp = await page.context().newCDPSession(page);
  for (let i = 0; i < 3; i++) { await cdp.send('HeapProfiler.collectGarbage'); await page.waitForTimeout(400); }
  await cdp.send('Performance.enable');
  const m = Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map(x => [x.name, x.value])); await cdp.detach();
  return { audio: m.AudioHandlers, nodos: m.Nodes, oyentes: m.JSEventListeners, MB: +(m.JSHeapUsedSize / 1048576).toFixed(1) };
}

/** Una foto de la memoria, ya limpia. Ocupa cientos de megas: se borra en cuanto se compara. */
async function foto(page, fichero) {
  const cdp = await page.context().newCDPSession(page), f = openSync(fichero, 'w');
  cdp.on('HeapProfiler.addHeapSnapshotChunk', ({ chunk }) => writeSync(f, chunk));
  await cdp.send('HeapProfiler.takeHeapSnapshot', { reportProgress: false }); closeSync(f); await cdp.detach();
}

const guarda = (nombre, x) => { const f = `${carpeta}/${nombre}.json`; writeFileSync(f, JSON.stringify(x, null, 1)); return f; };
const diHechas = (hechas) => hechas.map(h => `${h.n} ${h.que}${h.deprisa ? ' (deprisa)' : ''}: ${h.detalle}`).join('\n   ');

if (E.REPITE || E.REDUCE) {
  const { lista, clase } = JSON.parse(readFileSync(E.REPITE ?? E.REDUCE, 'utf8'));
  const prueba = async (l) => { const s = await abrirSynthi(); try { return await pasar(s, l, { hasta: clase, revisar: E.REDUCE ? 1e9 : 60 }); } finally { await s.cerrar(); } };
  if (E.REPITE) {
    const r = await prueba(lista); console.log(diHechas(r.hechas.slice(-40))); for (const f of r.fallos) console.log(`✗ ${f.n} ${f.clase}\n   ${f.detalle}`);
    process.exit(r.fallos.some(f => f.clase === clase) ? 1 : 0);
  }
  // Se quitan trozos, cada vez más pequeños, mientras el fallo siga saliendo
  const hora = Date.now(), tope = +(E.MINUTOS ?? 8) * 60000; let l = lista, trozo = Math.ceil(l.length / 2), mejor;
  const sale = async (x) => { const r = await prueba(x), f = r.fallos.find(f => f.clase === clase); if (f) mejor = { f, hechas: r.hechas }; return !!f; };
  if (!await sale(l)) { console.log('no se repite:', clase); process.exit(3); }
  while (trozo >= 1 && Date.now() - hora < tope) {
    let quitado = false;
    for (let i = 0; i < l.length && Date.now() - hora < tope;) { const x = [...l.slice(0, i), ...l.slice(i + trozo)]; if (x.length && await sale(x)) { l = x; quitado = true; } else i += trozo; }
    if (trozo === 1 && !quitado) break;
    trozo = trozo === 1 ? 1 : Math.ceil(trozo / 2);
  }
  console.log(`${clase}\n   con ${l.length} acciones (de ${lista.length}):\n   ${diHechas(mejor.hechas)}\n   → ${mejor.f.detalle}`);
  guarda(`reducido-${(E.REDUCE.split('/').pop()).replace('.json', '')}`, { clase, lista: l, hechas: mejor.hechas, detalle: mejor.f.detalle });
  process.exit(1);
}

if (E.FOTOS) {
  const cortes = E.FOTOS.split(',').map(Number), lista = plan(+semillas.split('-')[0], cortes.at(-1), E.SOLO?.split(',')); await turno.coge(); const s = await abrirSynthi(); let van = 0;
  for (const hasta of cortes) {
    await pasar(s, lista.slice(van, hasta), { final: false }); van = hasta;
    await s.page.evaluate(() => window.__mono.deFabrica()); console.log(hasta, JSON.stringify(await contar(s.page))); await foto(s.page, `${carpeta}/${hasta}.heapsnapshot`);
  }
  // Lo que se escribe en la consola se queda vivo, con sus objetos, hasta mil mensajes: cuánto era de eso
  const cdp = await s.page.context().newCDPSession(s.page); await cdp.send('Runtime.enable'); await cdp.send('Runtime.discardConsoleEntries'); await cdp.detach();
  console.log('sin la consola', JSON.stringify(await contar(s.page)));
  await s.cerrar(); process.exit(0);
}

if (E.HORA) {
  await turno.coge(); const s = await abrirSynthi(), nace = Date.now(), filas = [], minutos = () => +((Date.now() - nace) / 60000).toFixed(1); let semilla = +semillas.split('-')[0], malas = 0;
  const cuenta = async () => { await s.page.evaluate(() => window.__mono.deFabrica()); filas.push({ minuto: minutos(), semilla, ...await contar(s.page) }); console.log(JSON.stringify(filas.at(-1))); guarda('hora', filas); };
  for (let activo = 0; activo < +E.HORA;) {
    await turno.coge(); const t0 = Date.now(); if (!filas.length) await cuenta();
    while (Date.now() - t0 < 9 * 60000) {
      // De 60 en 60, para no pasarse de la tanda; el historial se revisa cada vez
      const { fallos } = await pasar(s, plan(semilla, 60), { final: false });
      for (const f of fallos) { malas++; console.log(`   ✗ semilla ${semilla}, ${f.n} ${f.clase}\n      ${f.detalle.slice(0, 420)}`); guarda(`fallo-${semilla}-h${malas}`, { semilla, clase: f.clase, detalle: f.detalle, lista: plan(semilla, 60).slice(0, f.n) }); }
      semilla++;
    }
    await cuenta(); activo += (Date.now() - t0) / 60000; await turno.suelta();
  }
  await s.cerrar(); process.exit(malas ? 1 : 0);
}

const [de, a = de] = semillas.split('-').map(Number); let malas = 0;
for (let semilla = de; semilla <= a; semilla++) {
  const lista = plan(semilla, +cuantas, E.SOLO?.split(',')), t0 = (await turno.coge(), Date.now()), s = await abrirSynthi();
  try {
    if (E.VUELTAS) {
      console.log(`semilla ${semilla}, ${lista.length} acciones por vuelta`); const filas = [];
      for (let v = 0; v <= +E.VUELTAS; v++) { if (v) await pasar(s, lista, { revisar: 1e9, final: false }); await s.page.evaluate(() => window.__mono.deFabrica()); filas.push(await contar(s.page)); console.log(`  ${v}`, JSON.stringify(filas.at(-1))); }
      guarda(`vueltas-${semilla}`, filas); continue;
    }
    const { fallos, hechas } = await pasar(s, lista);
    guarda(`semilla-${semilla}`, { semilla, fallos, hechas });
    for (const [i, f] of fallos.entries()) guarda(`fallo-${semilla}-${i + 1}`, { semilla, clase: f.clase, detalle: f.detalle, lista: lista.slice(0, f.n) });
    const m = await s.page.evaluate(() => { const { pico, oidas, suenan, gestos: g, ruedas: w, sinSonido } = window.__mono; return `${sinSonido ? `EL SONIDO NO ARRANCA (${sinSonido}) · ` : ''}pico ${pico.toFixed(2)}, suena en ${Math.round(100 * suenan / oidas)} de cada 100 · gestos: ${g.mueven} mueven, ${g.no} no, ${g.tapados} tapados · rueda: ${w.mueven} de ${w.mueven + w.no}`; });
    console.log(`${fallos.length ? '✗' : '✓'} semilla ${semilla}: ${hechas.length} acciones en ${Math.round((Date.now() - t0) / 1000)} s · ${m} · ${fallos.length} fallos`);
    for (const f of fallos) console.log(`   ${f.n} ${f.clase}\n      ${f.detalle.slice(0, 420)}`);
    malas += fallos.length > 0;
  } catch (e) { malas++; console.log(`✗ semilla ${semilla}: se ha parado: ${e.message.slice(0, 400)}`); } finally { await s.cerrar(); }
}
process.exit(malas ? 1 : 0);
