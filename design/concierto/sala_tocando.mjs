#!/usr/bin/env node
// Un concierto en pequeño: un ordenador que suena y varios aparatos que tocan en su sala, y si al que suena se le escapa un hueco, qué se estaba tocando.
//   node design/concierto/sala_tocando.mjs <salida.jsonl> [modos=solo,sala,tocando] [minutos=3]
//     solo: el que suena, sin sala · sala: con los demás dentro y nadie tocando · tocando: todos tocan
//   node design/concierto/sala_tocando.mjs <salida.jsonl> validar     provoca huecos y roturas, y mira que se vean; acaba mal si no
// La salida se escribe minuto a minuto: la cuenta, cada hueco con lo que se tocaba, y cada gesto [empieza s, acaba s, quién, qué, detalle]. Lo que ya esté acabado en ella no se repite: si se corta, la misma orden sigue por donde iba. Más de 24 minutos, por trozos: TROZOS=3.
//   TOCAN=2          cuántos navegadores tocan (1 a 4), con el Synthi apagado: solo mandos, sin sonido
//   PROPIO=0         que quien está ante el que suena no toque (si no, toca como los demás)
//   POR_MINUTO=20    gestos de cada mano en un minuto · CADA_CARO=40 segundos entre lo caro (ventana, secuencia, sonido) · SEMILLA=1
//   GESTOS=girar,pin,tecla,joystick,ventana,secuencia,sonido      cuáles, para dejar uno solo o quitar alguno
//   SONIDO=ritmo OTROS=secuencia,viento COLCHON=100 (ms, o el nombre: interactive es el de fábrica en un ordenador) WEB_LOCAL=docs PUERTO=0
//   CDP=http://127.0.0.1:9333   el que suena es otro Chromium (148 o más), en otro ordenador: cómo se abre, en LEEME.md
//   PUBLICO=https://…           la web publicada y los relés de siempre, en vez de lo de aquí
//   FRENO=4 NUCLEO=5 DESPEJA=1  frena el hilo del sonido del que suena (design/coste/freno.mjs); solo si está en este ordenador
//   CHROMIUM=<ruta>             el que suena; si no, el último que haya
// Acaba con 0 si se ha medido todo, haya huecos o no; con 3 si algo no vale (y lo dice): página caída, conexión que no se forma, sonido parado, cuenta que no está.
import { appendFileSync, existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { chromium } from 'playwright';
import { servir } from '../sala/rele_local.mjs';
import { hilos } from '../coste/aplicacion.mjs';
import { VIGIA, calentado } from '../coste/calor.mjs';
import { apartar, dentroDeUnGrupo, frenar } from '../coste/freno.mjs';
import { escuchar } from '../coste/oye.mjs';
import { BARATOS, CAROS, darManos, plan } from './manos_de_sala.mjs';

const E = process.env, [SALIDA, MODOS = 'solo,sala,tocando', MINUTOS = '3'] = process.argv.slice(2);
if (!SALIDA) { console.error('Falta el fichero de salida.'); process.exit(2); }
const VALIDAR = MODOS === 'validar', tocan = +(E.TOCAN ?? 2), minutos = +MINUTOS, trozos = +(E.TROZOS ?? 1), colchon = +(E.COLCHON ?? 100) || E.COLCHON, sonido = E.SONIDO ?? 'ritmo', otros = (E.OTROS ?? 'secuencia,viento').split(',');
const cuales = (E.GESTOS ?? [...Object.keys(BARATOS), ...CAROS].join()).split(','), raros = cuales.filter(k => !BARATOS[k] && !CAROS.includes(k));
if (raros.length || !(tocan >= 1 && tocan <= 4) || !(minutos > 0 && minutos <= 24) || (E.FRENO && E.CDP)) { console.error(`No vale: ${raros.length ? `gestos ${raros}` : E.FRENO && E.CDP ? 'FRENO con CDP (solo se frena un hilo de este ordenador)' : 'TOCAN va de 1 a 4, y los minutos, hasta 24 por trozo'}`); process.exit(2); }
const grupo = E.FRENO && dentroDeUnGrupo();
const espera = (ms) => new Promise(r => setTimeout(r, ms));
class NoVale extends Error {}
const conTope = (p, ms, que) => { let x; return Promise.race([p, new Promise((_, no) => { x = setTimeout(() => no(new NoVale(`${que}: no contesta en ${ms / 1000} s`)), ms); })]).finally(() => clearTimeout(x)); };
const decir = (o, texto) => { appendFileSync(SALIDA, `${JSON.stringify(o)}\n`); if (texto) console.log(texto); };

const cache = `${homedir()}/.cache/ms-playwright`;
const elQueCuenta = () => E.CHROMIUM ?? readdirSync(cache).filter(d => /^chromium-\d+$/.test(d)).sort((a, b) => b.split('-')[1] - a.split('-')[1]).map(d => `${cache}/${d}/chrome-linux64/chrome`).find(existsSync);
const RED = '--disable-features=WebRtcHideLocalIpsWithMdns';
const libre = () => +/MemAvailable:\s+(\d+)/.exec(readFileSync('/proc/meminfo', 'utf8'))[1] / 1024;
/** Cuántos procesos ha matado el sistema por falta de memoria: en este grupo y en todo el ordenador. */
const matados = () => { let n = 0; try { n += +/oom_kill (\d+)/.exec(readFileSync('/proc/vmstat', 'utf8'))[1]; } catch { /* no lo dice */ } return n; };
const trabajado = () => { const [, u, n, s, , , i, b] = readFileSync('/proc/stat', 'utf8').split('\n')[0].split(/\s+/).map(Number); return (u + n + s + i + b) * 1e7; };

/** Dentro del que suena: cada 100 ms, la cuenta del navegador. Solo se apunta cuando cambia, y lo más que se ha atascado la página. */
const CONTAR = () => {
  const c = window._synthApp.engine.audioCtx;
  if (!c.playbackStats) return false;
  const lee = () => { const p = c.playbackStats; return [p.underrunEvents, p.underrunDuration, p.totalDuration]; };
  const C = window.__cuenta = { huecos: [], atasco: 0, antes: Date.now(), n: lee(), parado: 0 };
  setInterval(() => {
    const t = Date.now(), n = lee(); C.atasco = Math.max(C.atasco, t - C.antes - 100);
    if (n[0] > C.n[0]) C.huecos.push({ desde: C.antes, hasta: t, n: n[0] - C.n[0], ms: Math.round(1000 * (n[1] - C.n[1])) });
    if (c.state !== 'running') C.parado++;
    C.n = n; C.antes = t;
  }, 100);
  C.saca = () => { const r = { huecos: C.huecos, atasco: C.atasco, parado: C.parado, total: lee(), t: Date.now(), fs: c.sampleRate, D: 1000 * c.baseLatency }; C.huecos = []; C.atasco = 0; C.parado = 0; return r; };
  return true;
};
/** Un parón aposta en el hilo del sonido, para ver que se cuenta. */
const PARON = async () => {
  const c = window._synthApp.engine.audioCtx;
  await c.audioWorklet.addModule(`data:text/javascript,${encodeURIComponent("registerProcessor('paron', class extends AudioWorkletProcessor { constructor() { super(); this.port.onmessage = (e) => { this.ms = e.data; }; } process() { if (this.ms) { const z = Date.now() + this.ms; this.ms = 0; while (Date.now() < z); } return true; } })")}`);
  const n = window.__paron = new AudioWorkletNode(c, 'paron'); n.connect(c.destination);
};

/** De los bloques (número, hora, pico, volumen), cuánto se retrasa cada colchón. Sin saber dónde empieza cada uno: el menor retraso de tantos bloques seguidos como caben en él es el del último, y a esa hora está acabado. */
function retrasos(d, { fs, D }) {
  const dt = 128000 / fs, W = Math.ceil(D / dt), r = [];
  for (let de = 0; de < d.length / 4; de += 3750) {      // de 10 en 10 s, por si el reloj de la tarjeta no es el del ordenador
    const hasta = Math.min(d.length / 4, de + 3750), tramo = [];
    for (let i = de; i + W <= hasta; i += Math.max(1, W >> 1)) { let min = Infinity; for (let j = i; j < i + W; j++) min = Math.min(min, d[4 * j + 1] - d[4 * j] * dt); tramo.push({ min, t: d[4 * (i + W - 1) + 1] }); }
    const base = tramo.map(x => x.min).sort((a, b) => a - b)[Math.floor(tramo.length * 0.05)];
    for (const x of tramo) r.push({ t: x.t, tarde: x.min - base });
  }
  return r;
}
/** Lo que el sonido ocupa de su tiempo: de cada colchón, lo que va del primer bloque al último. */
function ocupa(d, { fs, D }) {
  const dt = 128000 / fs; let tandas = 0, dentro = 0, ini = d[1];
  for (let i = 4; i < d.length; i += 4) if (d[i + 1] - d[i - 3] > Math.max(3, D / 5)) { dentro += d[i - 3] - ini; tandas++; ini = d[i + 1]; }
  return tandas ? 100 * dentro / (d.length / 4 * dt) : null;
}

async function abrirUno({ nav, web, rele, suena, vigila }) {
  const ctx = await nav.newContext({ viewport: suena ? { width: 1280, height: 720 } : { width: 720, height: 420 }, locale: 'es-ES', serviceWorkers: 'block' });
  await ctx.addInitScript(([suena, ms, rele]) => {
    const pon = { 'synthigme-efectos-forzados': suena ? 'quality' : 'performance', 'synthigme-telemetry-enabled': 'false', 'synthigme-encender-al-abrir': String(suena), 'synthigme-invitacion-vista': 'true', 'synthigme-language': 'es', 'synthigme-modo-trabajo': 'zoom', 'synthigme-ask-before-restore': 'false', 'synthigme-latency-mode': String(ms / 1000 || ms), ...(rele && { 'synthigme-sala-reles': rele }) };
    for (const [k, v] of Object.entries(pon)) localStorage.setItem(k, v);
    const R = window.RTCPeerConnection; window.__red = [];
    window.RTCPeerConnection = class extends R { constructor(...a) { super(...a); this.addEventListener('connectionstatechange', () => window.__red.push([Date.now(), this.connectionState])); } };
  }, [suena, colchon, rele]);
  if (suena) await ctx.addInitScript({ content: VIGIA });
  const page = await ctx.newPage();
  page.on('crash', () => vigila('página caída')); page.on('pageerror', e => vigila(null, e.message));
  await page.goto(web, { timeout: 90000 });
  await page.waitForFunction(() => window._synthApp?.largeMatrixControl?.pinesPuestos && document.getElementById('btnSala') && !document.querySelector('.splash, #splash'), null, { timeout: 180000 });
  await espera(2500);
  return { ctx, page };
}
const entrar = (page, sala, nombre) => page.evaluate(([sala, nombre]) => {
  document.dispatchEvent(new CustomEvent('sala:abrir'));
  document.querySelector('.sala-dialog input[name=sala]').value = sala; document.querySelector('.sala-dialog input[name=aparato]').value = nombre;
  document.querySelector('.sala-dialog button[type=submit]').click();
  document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
}, [sala, nombre]);
/** Cuánto va por delante el reloj de esa página del de aquí, ms: el de menos ida y vuelta de quince. */
async function desfase(page) { let r = { ida: Infinity }; for (let i = 0; i < 15; i++) { const a = Date.now(), t = await page.evaluate(() => Date.now()), z = Date.now(); if (z - a < r.ida) r = { ida: z - a, ms: t - (a + z) / 2 }; } return r; }
async function memoria(page, limpia) {
  const cdp = await page.context().newCDPSession(page);
  try {
    if (limpia) { await cdp.send('HeapProfiler.collectGarbage'); await espera(500); }
    await cdp.send('Performance.enable'); const m = Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map(x => [x.name, x.value]));
    return { MB: +(m.JSHeapUsedSize / 1048576).toFixed(1), nodos: m.Nodes, oyentes: m.JSEventListeners, audio: m.AudioHandlers };
  } finally { await cdp.detach().catch(() => {}); }
}

async function pasada({ modo, minutos, clave, romper, parones = [] }) {
  const n = modo === 'solo' ? 0 : tocan, avisos = [], errores = [], procesos = [], matadosAntes = matados(), necesita = 900 + 350 * n;
  if (libre() < necesita) throw new NoVale(`solo quedan ${libre().toFixed(0)} MB libres y harían falta unos ${necesita}: el sistema mataría páginas`);
  let srv, quitar, cerrando = false, minimo = Infinity; const relojes = [], abiertos = [];
  const roto = () => { if (avisos.length) throw new NoVale(avisos.join('; ')); };
  const vigila = (quien) => (que, error) => { if (cerrando) return; if (error) errores.push(`${quien}: ${error}`); else { avisos.push(`${quien}: ${que}${matados() > matadosAntes ? ', y el sistema ha matado procesos por falta de memoria: no es un fallo del Synthi' : ''} (quedaban ${libre().toFixed(0)} MB)`); } };
  const lanzar = async (quien, o) => { const s = await chromium.launchServer(o); procesos.push(s); const nav = await chromium.connect(s.wsEndpoint()); nav.on('disconnected', () => vigila(quien)('navegador caído')); abiertos.push(nav); return { nav, pid: s.process().pid }; };
  try {
    srv = E.PUBLICO ? null : await servir(E.WEB_LOCAL ?? new URL('../../docs', import.meta.url).pathname, { puerto: +(E.PUERTO ?? 0) });
    const web = E.PUBLICO ?? srv.web, rele = srv?.rele;
    let nav, pid;
    if (E.CDP) { nav = await chromium.connectOverCDP(E.CDP); abiertos.push(nav); nav.on('disconnected', () => vigila('el que suena')('navegador caído, o cortado el túnel')); }
    else ({ nav, pid } = await lanzar('el que suena', { executablePath: elQueCuenta(), ignoreDefaultArgs: ['--mute-audio'], args: ['--headless=new', '--autoplay-policy=no-user-gesture-required', '--enable-blink-features=AudioContextPlaybackStats', RED] }));
    const uno = await abrirUno({ nav, web, rele, suena: true, vigila: vigila('el que suena') }), S = uno.page, paginas = [uno];
    const calor = await calentado(S);
    await S.evaluate(async (id) => { const app = window._synthApp; await app.ensureAudio(); await app.engine.audioCtx.resume(); await app.engine.ensureWorkletReady(); document.dispatchEvent(new CustomEvent('synth:sonidos', { detail: { id } })); }, sonido);
    await espera(3000);
    if (n) {
      const sala = `tocando-${Math.random().toString(36).slice(2, 8)}`; await entrar(S, sala, 'El que suena'); await espera(2500);   // el primero, para que lleve el secuenciador
      const { nav: suyos } = await lanzar('los que tocan', { args: ['--autoplay-policy=no-user-gesture-required', RED] });
      for (let i = 1; i <= n; i++) { const p = await abrirUno({ nav: suyos, web, rele, suena: false, vigila: vigila(`el que toca ${i}`) }); paginas.push(p); await entrar(p.page, sala, `Toca ${i}`); await espera(500); }
      for (const [i, p] of paginas.entries()) await p.page.waitForFunction((n) => document.querySelector('.quickbar-sala-cuenta')?.textContent === String(n), n + 1, { timeout: 60000 }).catch(() => { throw new NoVale(`la sala no se ha formado: el aparato ${i} no ve a los ${n + 1}`); });
    }
    for (const p of paginas) await darManos(p.page, { base: sonido, otros });
    const estados = () => Promise.all(paginas.map(p => conTope(p.page.evaluate(() => ({ ctx: window._synthApp.engine.audioCtx?.state ?? 'no hay', cuenta: document.querySelector('.quickbar-sala-cuenta')?.textContent, red: window.__red })), 30000, 'un aparato')));
    for (const e of (await estados()).slice(1)) if (e.ctx === 'running') throw new NoVale('uno de los que tocan tiene el sonido en marcha');
    if (parones.length) await S.evaluate(PARON);
    const drenar = await escuchar(S);
    if (E.FRENO) {
      const [tid] = [...hilos()].filter(([, h]) => /Realtime Audio/.test(h.nombre)).sort((a, b) => b[1].ns - a[1].ns)[0] ?? []; if (!tid) throw new NoVale('no encuentro el hilo del sonido para frenarlo');
      if (E.DESPEJA) apartar([...hilos().keys()].map(k => k.split('/')[0]), +(E.NUCLEO ?? 5));
      quitar = frenar(grupo, [tid.split('/')[1]], { veces: +E.FRENO, nucleo: +(E.NUCLEO ?? 5) });
    }
    await espera(3000);
    if (!await S.evaluate(CONTAR)) throw new NoVale('este Chromium no cuenta los huecos (`playbackStats`): hace falta el 148 o uno más nuevo');
    const mem0 = await memoria(S, true); await espera(1500);
    relojes.push(await desfase(S));
    await drenar(); const primero = await S.evaluate(() => window.__cuenta.saca());
    const tarjeta = await S.evaluate(() => { const c = window._synthApp.engine.audioCtx; return { salida: Math.round(1e4 * c.outputLatency) / 10, fs: c.sampleRate, canales: c.destination.maxChannelCount, sink: c.sinkId || 'la de por omisión' }; });
    let antes = primero, d = [], cola = [], cpu = [trabajado(), hilos()], tCpu = Date.now();
    const deQuien = (h, h0, suyo) => { let s = 0; for (const [k, v] of h) { const p = k.split('/')[0]; if (suyo(p)) s += v.ns - (h0.get(k)?.ns ?? 0); } return s; };
    const T0 = Date.now(), manos = modo === 'tocando' ? [...(E.PROPIO === '0' ? [] : [0]), ...paginas.keys()].filter((q, i, l) => (E.PROPIO !== '0' || q) && l.indexOf(q) === i) : [];
    const lista = plan({ semilla: +(E.SEMILLA ?? 1), manos, minutos, porMinuto: +(E.POR_MINUTO ?? 20), cadaCaro: +(E.CADA_CARO ?? 40), cuales });
    decir({ que: 'empieza', clave, modo, minutos, tocan: n, sonido, colchon: antes.D, pedido: colchon, tarjeta, calor, gestos: lista.length, cdp: !!E.CDP, freno: E.FRENO, cromo: nav.version(), t: T0, libre: Math.round(libre()) }, `\n── ${clave} · ${modo}, ${n} que tocan · ${sonido}, colchón ${antes.D.toFixed(1)} ms, salida ${tarjeta.salida} ms a ${tarjeta.fs} · ${nav.version()} · ${lista.length} gestos por delante (${(lista.length / minutos).toFixed(0)} por minuto) · ${calor}`);
    const pendientes = new Set(), citas = [...lista.map(g => ({ t: g.t, f: () => paginas[g.quien].page.evaluate(([q, a]) => window.__manos.hacer[q](a), [g.que, g.azar]) })), ...parones.map(([t, ms]) => ({ t, f: () => S.evaluate((ms) => { const t = Date.now(); window.__manos.gestos.push(['PARÓN APOSTA', t, t + ms, `${ms} ms`]); window.__paron.port.postMessage(ms); }, ms) })), ...(romper ? [{ t: 15000, f: () => romper(paginas) }] : [])];
    const timbres = citas.map(c => setTimeout(() => { const p = (async () => c.f())().catch(e => { if (!cerrando && !romper) avisos.push(`un gesto no se ha hecho: ${e.message.split('\n')[0]}`); }).finally(() => pendientes.delete(p)); pendientes.add(p); }, c.t));
    const todos = [], huecos = []; let suma = 0;
    try {
      for (let m = 1; m <= Math.ceil(minutos); m++) {
        const fin = T0 + 60000 * Math.min(m, minutos);
        while (Date.now() < fin) { await espera(Math.min(5000, Math.max(0, fin - Date.now()))); roto(); d = d.concat(await conTope(drenar(), 30000, 'el que suena')); minimo = Math.min(minimo, libre()); }
        await espera(1300); d = d.concat(await conTope(drenar(), 30000, 'el que suena'));     // el navegador pone al día su cuenta una vez por segundo
        const c = await conTope(S.evaluate(() => window.__cuenta.saca()), 30000, 'el que suena'), ajuste = relojes[0].ms, pasa = c.t - antes.t, reloj = 100000 * (c.total[2] - antes.total[2]) / pasa;
        const nuevos = (await Promise.all(paginas.map((p, i) => conTope(p.page.evaluate(() => { const v = window.__vistos ??= new Set(), g = window.__manos.gestos, r = []; g.forEach((x, i) => { if (!v.has(i) && x[2]) { v.add(i); r.push(x); } }); return { r, vivos: g.filter((x) => !x[2]), fallos: window.__manos.fallos.splice(0) }; }), 30000, `el aparato ${i}`).then(({ r, vivos, fallos }) => { errores.push(...fallos.map(f => `gesto del ${i}: ${f}`)); const da = (x) => ({ que: x[0], de: x[1] + (i ? ajuste : 0), a: (x[2] || Infinity) + (i ? ajuste : 0), detalle: x[3], quien: i }); return { hechos: r.map(da), vivos: vivos.map(da) }; }))));
        todos.push(...nuevos.flatMap(x => x.hechos)); const vistos = [...todos, ...nuevos.flatMap(x => x.vivos)];
        const forma = { fs: c.fs, D: c.D }, r = retrasos(d, forma), peor = r.reduce((a, x) => (x.tarde > a.tarde ? x : a), { tarde: 0, t: 0 }), suena = (de, a) => { let p = 0; for (let i = 0; i < d.length; i += 4) if (d[i + 1] >= de && d[i + 1] <= a && d[i + 3] > 1e-4) p = Math.max(p, d[i + 2]); return p; };
        let conSonido = 0; for (let i = 0; i < d.length; i += 4) if (d[i + 2] > 1e-3) conSonido++;
        const culpa = (t) => vistos.filter(g => g.de <= t && g.a >= t - 500).map(g => ({ que: g.que, quien: g.quien, detalle: g.detalle, hace: Math.round(t - g.de) }));
        const cuenta = c.total[0] - antes.total[0], h = c.huecos.map(x => { const cerca = [...cola, ...r].filter(y => y.t >= x.desde - 1200 - 3 * c.D && y.t <= x.hasta).reduce((a, y) => (y.tarde > (a?.tarde ?? c.D) ? y : a), null), t = Math.min(cerca?.t ?? x.desde, x.hasta), pico = suena(t - 500, t + 100); return { t, exacta: !!cerca, s: +((t - relojes[0].ms - T0) / 1000).toFixed(2), n: x.n, ms: x.ms, sonaba: pico > 1e-3, pico: pico && +(20 * Math.log10(pico)).toFixed(0), gestos: culpa(t) }; });
        const ahora = [trabajado(), hilos()], dt = (Date.now() - tCpu) * 1e4, todo = (ahora[0] - cpu[0]) / dt, suyo = pid ? deQuien(ahora[1], cpu[1], p => esDe(+p, pid)) / dt : null, nuestro = deQuien(ahora[1], cpu[1], () => true) / dt; cpu = ahora; tCpu = Date.now();
        const linea = { que: 'minuto', clave, m, huecos: cuenta, episodios: h.length, conSonido: h.filter(x => x.sonaba).length, silencio: Math.round(1000 * (c.total[1] - antes.total[1])), peor: Math.round(100 * peor.tarde / (2 * c.D)), peorA: +((peor.t - relojes[0].ms - T0) / 1000).toFixed(1), peorGestos: culpa(peor.t), ocupa: ocupa(d, forma), atasco: Math.round(c.atasco), sonido: Math.round(400 * conSonido / d.length), reloj: +reloj.toFixed(1), gestos: nuevos.flatMap(x => x.hechos).length, suena: suyo && Math.round(suyo), tocan: pid ? Math.round(nuestro - suyo) : Math.round(nuestro), compañia: Math.round(todo - nuestro), libre: Math.round(libre()), memoria: await memoria(S) };
        const nombra = (g) => `${g.que} ${g.detalle} (${g.quien ? `el ${g.quien}` : 'propio'}, ${g.hace} ms antes)`;
        decir({ que: 'gestos', clave, m, gestos: nuevos.flatMap(x => x.hechos).sort((x, y) => x.de - y.de).map(g => [+((g.de - relojes[0].ms - T0) / 1000).toFixed(2), +((g.a - relojes[0].ms - T0) / 1000).toFixed(2), g.quien, g.que, g.detalle]) });
        decir({ ...linea, lista: h }, `min ${String(m).padStart(2)} · ${String(cuenta).padStart(3)} huecos (${linea.conSonido} de ${h.length} veces, sonando) · colchón peor ${linea.peor} % a los ${linea.peorA} s · el sonido ocupa ${linea.ocupa?.toFixed(0) ?? '¿?'} % · página atascada ${linea.atasco} ms · ${linea.gestos} gestos · CPU: suena ${linea.suena ?? 'fuera'}, tocan ${linea.tocan}, compañía ${linea.compañia} % · ${linea.memoria.MB} MB`);
        for (const x of h) console.log(`         hueco a los ${x.s} s: ${x.n} (${x.ms} ms)${x.exacta ? '' : ', a esa hora o hasta 1,3 s antes,'} ${x.sonaba ? `sonando, ${x.pico} dB` : 'en silencio'} · ${x.gestos.map(nombra).join(' · ') || 'nadie tocaba'}`);
        huecos.push(...h); suma += cuenta;
        if (c.huecos.reduce((s, x) => s + x.n, 0) !== cuenta) avisos.push(`la cuenta no cuadra en el minuto ${m}: ${cuenta} y ${c.huecos.reduce((s, x) => s + x.n, 0)}`);
        if (d.length < 4 * 0.95 * (pasa / (128000 / c.fs)) - 4 * 375) avisos.push(`en el minuto ${m} faltan bloques de la escucha`);
        if (c.parado || reloj < 95) avisos.push(`el sonido se ha parado en el minuto ${m} (su reloj, al ${reloj.toFixed(0)} %)`);
        if (!conSonido) avisos.push(`el minuto ${m} entero, en silencio: no se sabe si algo se oiría`);
        antes = c; d = []; cola = r.slice(-100); roto();
      }
    } finally { timbres.forEach(clearTimeout); }
    await conTope(Promise.all(pendientes), 40000, 'los últimos gestos'); await espera(3000); roto();
    relojes.push(await desfase(S));
    const mem1 = await memoria(S, true), e = await estados(), fotos = await Promise.all(paginas.map(p => p.page.evaluate(() => window.__manos.leer())));
    const distintos = [...new Set(fotos.flatMap(f => Object.keys(f)))].filter(k => new Set(fotos.map(f => (typeof f[k] === 'number' ? f[k].toFixed(6) : JSON.stringify(f[k])))).size > 1);
    const caidas = e.flatMap((x, i) => x.red.filter(([t, s]) => t > T0 - 1000 && /disconnected|failed|closed/.test(s)).map(([, s]) => `${i}: ${s}`));
    if (n && e.some(x => x.cuenta !== String(n + 1))) avisos.push(`al acabar no están todos: ${e.map(x => x.cuenta)}`);
    if (e.slice(1).some(x => x.ctx === 'running')) avisos.push('uno de los que tocan ha acabado con el sonido en marcha');
    if (modo === 'tocando' && !todos.some(g => g.que !== 'PARÓN APOSTA')) avisos.push('nadie ha tocado nada');
    // De quién es la culpa: en cuántos huecos estaba cada gesto, y en cuántos estaría por pura casualidad
    const total = 60000 * minutos, clases = [...new Set(todos.map(g => `${g.que}${g.quien ? '' : ' propio'}`))].sort().map(k => {
      const suyos = todos.filter(g => `${g.que}${g.quien ? '' : ' propio'}` === k).sort((a, b) => a.de - b.de); let cubre = 0, z = -Infinity;
      for (const g of suyos) { const a = Math.max(z, g.de), b = g.a + 500; if (b > a) { cubre += b - a; z = b; } }
      return { gesto: k, veces: suyos.length, enHuecos: huecos.filter(h => h.gestos.some(g => `${g.que}${g.quien ? '' : ' propio'}` === k)).length, porAzar: +(huecos.length * Math.min(1, cubre / total)).toFixed(1) };
    });
    decir({ que: 'fin', clave, modo, minutos, huecos: suma, episodios: huecos.length, conSonido: huecos.filter(h => h.sonaba).length, sinNadie: huecos.filter(h => !h.gestos.length).length, clases, distintos, caidas, mem0, mem1, minimo: Math.round(minimo), errores: [...new Set(errores)].slice(0, 20), relojes, vale: !avisos.length, avisos },
      `== ${clave} · ${suma} huecos en ${huecos.length} veces, ${huecos.filter(h => h.sonaba).length} sonando, ${huecos.filter(h => !h.gestos.length).length} sin nadie tocando\n${clases.map(k => `   ${k.gesto.padEnd(18)} ${String(k.veces).padStart(4)} veces · en ${k.enHuecos} huecos (por azar, ${k.porAzar})`).join('\n')}${clases.length ? '\n' : ''}   ${n ? `aparatos ${distintos.length ? `DISTINTOS en ${distintos.length}: ${distintos.slice(0, 6).join(', ')}` : 'iguales'} · caídas de conexión: ${caidas.join(', ') || 'ninguna'} · ` : ''}memoria del que suena ${mem0.MB} → ${mem1.MB} MB, nodos ${mem0.nodos} → ${mem1.nodos}, audio ${mem0.audio} → ${mem1.audio} · lo menos libre aquí, ${minimo.toFixed(0)} MB${errores.length ? `\n   errores (${errores.length}): ${[...new Set(errores)].slice(0, 5).join(' | ')}` : ''}`);
    roto();
    return { suma, huecos, todos, distintos };
  } finally {
    cerrando = true; quitar?.();
    for (const a of abiertos) { if (E.CDP && a === abiertos[0]) for (const c of a.contexts().slice(1)) await conTope(c.close(), 10000, '').catch(() => {}); await conTope(a.close(), 10000, '').catch(() => {}); }
    for (const p of procesos) await conTope(p.close(), 10000, '').catch(() => p.kill()); srv?.cerrar();
  }
}
let padres; function esDe(p, raiz) { if (!padres || Date.now() - padres.t > 1000) { padres = { t: Date.now(), m: new Map() }; for (const d of readdirSync('/proc')) if (/^\d+$/.test(d)) try { padres.m.set(+d, +readFileSync(`/proc/${d}/stat`, 'utf8').split(') ').pop().split(' ')[1]); } catch { /* se ha ido */ } } for (; p > 1; p = padres.m.get(p) ?? 0) if (p === raiz) return true; return false; }

if (VALIDAR) {
  let mal = 0; const bien = (q, ok) => { if (!ok) mal++; console.log(`${ok ? 'BIEN' : 'MAL '} ${q}`); };
  const largo = Math.max(200, 3 * (+colchon || 0) + 60), aposta = [[12000, largo], [25000, largo], [38000, largo]];
  const r = await pasada({ modo: 'tocando', minutos: 1, clave: 'validar huecos', parones: aposta }).catch(e => { console.log(e.message); return null; });
  for (const [t] of aposta) { const h = r?.huecos.find(h => Math.abs(h.s * 1000 - t) < 2500 && h.gestos.some(g => g.que === 'PARÓN APOSTA')); bien(`parón de ${largo} ms a los ${t / 1000} s: ${h ? `visto a los ${h.s}, ${h.n} huecos` : 'NO SE HA VISTO'}`, h); }
  if (r) console.log(`     (y ${r.huecos.filter(h => !h.gestos.some(g => g.que === 'PARÓN APOSTA')).length} huecos que no son de los parones)`);
  for (const [que, romper] of [['una página que se cae', (p) => p.at(-1).page.goto('chrome://crash').catch(() => {})], ['el sonido parado', (p) => p[0].page.evaluate(() => window._synthApp.engine.audioCtx.suspend())]]) {
    const e = await pasada({ modo: 'sala', minutos: 0.6, clave: `validar ${que}`, romper }).then(() => null, e => e); bien(`${que}: ${e ? e.message : 'HA PASADO POR BUENO'}`, e instanceof NoVale);
  }
  process.exit(mal ? 1 : 0);
}
const hechas = new Set(existsSync(SALIDA) && statSync(SALIDA).size ? readFileSync(SALIDA, 'utf8').trim().split('\n').map(l => { try { return JSON.parse(l); } catch { return {}; } }).filter(l => l.que === 'fin' && l.vale).map(l => l.clave) : []);
let mal = 0;
for (let k = 1; k <= trozos; k++) for (const modo of MODOS.split(',')) {
  if (!['solo', 'sala', 'tocando'].includes(modo)) { console.error(`No hay modo «${modo}».`); process.exit(2); }
  const clave = `${modo} ${k} · ${minutos} min · ${tocan} · ${sonido} ${colchon}${E.FRENO ? ` freno ${E.FRENO}` : ''}${E.CDP ? ' cdp' : ''}`;
  if (hechas.has(clave)) { console.log(`ya estaba: ${clave}`); continue; }
  await pasada({ modo, minutos, clave }).catch(e => { mal++; decir({ que: 'NO VALE', clave, por: e.message }, `NO VALE · ${clave}: ${e instanceof NoVale ? e.message : e.stack}`); });
}
process.exit(mal ? 3 : 0);
