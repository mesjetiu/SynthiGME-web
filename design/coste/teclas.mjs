#!/usr/bin/env node
// ¿Se atasca la primera tecla? Una página nueva, la llave de verdad y las teclas del teclado flotante con el ratón, como las toca cualquiera. Freno y escucha, los de abriendo.mjs.
//   FRENO=7.5 DESPEJA=1 PAREJA=13 node design/coste/teclas.mjs <web> <caso> [colchón en ms=55]
//   caso:  sesion:<fichero>:<s>    apagado, con esa sesión ya recuperada; la llave, y la primera tecla a los <s> segundos
//          sesionfria:<fichero>:<s>  lo mismo, cortando el calentamiento antes de que empiece
//          pines:<s>               de fábrica; la llave, y a los <s> - 1 segundos un montaje de tres osciladores, envolvente y salida, pin a pin; la tecla, a los <s>
//          sonido:<id>:<s>         la llave, que acabe de calentar, ese sonido abierto el primero, y la tecla <s> segundos después de que esté puesto
//          sesionabre:<fichero>:<s>:<id>   apagado, con esa sesión; la llave, y a los <s> segundos se abre ese sonido y se deja seis. Sin tocar ninguna tecla
//   Luego, a los 2,5 s, seis teclas seguidas, y a los 2 s un acorde de tres dedos.
//   GUARDA=<fichero> node … <web> guarda:<id>     abre ese sonido y guarda la sesión que quedaría al cerrar, para sesion:
import { readFileSync, readdirSync, existsSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { chromium } from 'playwright';
import { abrir } from '../tutoriales/servir.mjs';
import { hilos, montar } from './aplicacion.mjs';
import { VIGIA } from './calor.mjs';
import { apartar, dentroDeUnGrupo, frenar } from './freno.mjs';
import { colchones, escuchar } from './oye.mjs';

const { FRENO, GUARDA, DESPEJA, NUCLEO = '5' } = process.env;
const [web = '../../src', caso = 'pines:1', ms = '55'] = process.argv.slice(2), [que, uno, dos, tres] = caso.split(':');
const espera = (t) => new Promise(r => setTimeout(r, t)), grupo = FRENO && dentroDeUnGrupo();
const cache = `${homedir()}/.cache/ms-playwright`;
const ejecutable = process.env.CHROMIUM ?? readdirSync(cache).filter(d => /^chromium-\d+$/.test(d)).sort((a, b) => b.split('-')[1] - a.split('-')[1])
  .map(d => `${cache}/${d}/chrome-linux64/chrome`).find(existsSync);
const lanzar = chromium.launch.bind(chromium);
chromium.launch = (o = {}) => lanzar({ ...o, executablePath: ejecutable, ignoreDefaultArgs: ['--mute-audio'], args: [...(o.args ?? []), '--headless=new', '--enable-blink-features=AudioContextPlaybackStats'] });

/** Apunta en qué estado estaba el sonido cada vez que se pone un patch, y a qué hora baja cada tecla. */
const CHIVATO = `window.__patches = []; window.__teclas = [];
document.addEventListener('synth:patchPuesto', () => { const e = window._synthApp?.engine; window.__patches.push({ t: Date.now(), motor: e?.audioCtx?.state ?? 'sin contexto', vez: e?._vezBajado ?? 0 }); });
for (const t of ['pointerdown', 'pointerup']) window.addEventListener(t, (e) => window.__teclas.push([t, Date.now(), e.pointerType]), true);`;

const almacen = { 'synthigme-latency-mode': String(ms / 1000), 'synthigme-encender-al-abrir': 'false', 'synthigme-restore-on-start': 'true', 'synthigme-ask-before-restore': 'false',
  ...(/^sesion/.test(que) && { 'synthigme-last-state': readFileSync(uno, 'utf8') }) };
const { page, cerrar, errores } = await abrir({ web, almacen, antes: { content: VIGIA + CHIVATO } });
let quitar, sale = 0;
try {
  await espera(2500);
  if (que === 'guarda') {
    await page.evaluate(async (id) => { document.dispatchEvent(new CustomEvent('synth:sonidos', { detail: { id } })); }, uno);
    await espera(5000); await page.evaluate(() => window.dispatchEvent(new Event('beforeunload')));
    const s = await page.evaluate(() => localStorage.getItem('synthigme-last-state')); writeFileSync(GUARDA, s); console.log(`${uno}: ${s.length} letras`);
    await cerrar(); process.exit(0);
  }
  await page.keyboard.press('8'); await espera(800);
  const blancas = await page.evaluate(() => [...document.querySelectorAll('.white-key')].map(k => { const r = k.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height * 0.85]; }));
  const arriba = Math.min(...blancas.map(b => b[1])), fila = blancas.filter(b => b[1] < arriba + 5).sort((a, b) => a[0] - b[0]), tecla = (n) => fila[n];
  // Todo lo de escuchar, con el motor parado: en marcha, los módulos de la sesión se irían calentando solos
  const D = await page.evaluate(async () => { const e = window._synthApp.engine; await e.ensureWorkletReady(); const c = e.audioCtx; return { porTanda: Math.round(c.baseLatency * c.sampleRate / 128), kHz: c.sampleRate / 1000, estado: c.state, t: c.currentTime }; });
  const oye = await escuchar(page), dura = D.porTanda * 128 / D.kHz;
  const hilo = [...hilos()].filter(([, h]) => /Realtime Audio/.test(h.nombre)).sort((a, b) => b[1].ns - a[1].ns)[0];
  if (!hilo) throw new Error('no está el hilo del sonido');
  if (DESPEJA) apartar([...hilos()].filter(([, h]) => h.nombre !== 'node').map(([k]) => k.split('/')[0]), +NUCLEO);
  if (grupo) quitar = frenar(grupo, [hilo[0].split('/')[1]], { veces: +FRENO, nucleo: +NUCLEO });
  await espera(1500);
  const antes = await page.evaluate(() => ({ patches: window.__patches, estado: window._synthApp.engine.audioCtx.state, t: window._synthApp.engine.audioCtx.currentTime }));
  const llave = await page.evaluate((fria) => { const t = Date.now(); document.dispatchEvent(new CustomEvent('synth:alternarEncendido', { detail: { encendido: true } })); if (fria) window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Unidentified' })); return t; }, que === 'sesionfria');
  const hasta = (t) => espera(Math.max(0, t - Date.now())), marcas = [['llave', llave]], marca = (n) => marcas.push([n, Date.now()]);
  if (/^sesion/.test(que)) await hasta(llave + 1000 * dos);
  if (que === 'pines') {
    await hasta(llave + 1000 * uno - 1000); marca('pines');
    const canal = { 'salida/1/power': true, 'salida/1/level': 5.5 }, env = { 'env/1/mode': 2, 'env/1/delay': 0, 'env/1/attack': 0, 'env/1/decay': 5, 'env/1/sustain': 7, 'env/1/release': 4, 'env/1/signalLevel': 8, 'teclado/upper/gateLevel': 5 };
    const pasos = [{ mandos: { 'osc/1/sineLevel': 1, 'osc/2/sawtoothLevel': 0.8, 'osc/3/triangleLevel': 0.8, ...canal, ...env }, pines: [] },
      ...[['audio', 'osc/1/sineSaw', 'env/1'], ['audio', 'osc/2/sineSaw', 'env/1'], ['audio', 'osc/3/triPulse', 'env/1'], ['audio', 'env/1', 'salida/1'],
        ['control', 'teclado/upper/gate', 'env/1/key'], ...[1, 2, 3].map(n => ['control', 'teclado/upper/pitch', `osc/${n}/frequency`])].map(p => ({ mandos: {}, pines: [p] }))];
    for (const p of pasos) { await montar(page, p); await espera(60); }
    await hasta(llave + 1000 * uno);
  }
  if (que === 'sonido') {
    await hasta(llave + 5000); marca('abrir'); const n = antes.patches.length;
    await page.evaluate((id) => document.dispatchEvent(new CustomEvent('synth:sonidos', { detail: { id } })), uno);
    await page.waitForFunction((n) => window.__patches.length > n, n, { polling: 5 }); marca('puesto'); await espera(1000 * dos);
  }
  if (que === 'sesionabre') {
    marca('abrir'); await page.evaluate((id) => document.dispatchEvent(new CustomEvent('synth:sonidos', { detail: { id } })), tres); await espera(6000);
  } else {
    const pulsa = async (n, dura) => { const [x, y] = tecla(n); await page.mouse.move(x, y); await page.mouse.down(); await espera(dura); await page.mouse.up(); };
    marca('tecla 1'); await pulsa(9, 1200); await espera(1300);
    for (const [i, n] of [11, 13, 8, 10, 12, 14].entries()) { marca(`tecla ${i + 2}`); await pulsa(n, 180); await espera(120); }
    await espera(1700);
    const cdp = await page.context().newCDPSession(page), dedos = [8, 10, 12].map((n, id) => ({ x: tecla(n)[0], y: tecla(n)[1], id }));
    marca('acorde'); await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: dedos }); await espera(1200); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await espera(800);
  }
  marca('fin');
  const d = await oye(), { teclas, patches, calor, cuenta } = await page.evaluate(() => { const s = window._synthApp.engine.audioCtx.playbackStats; return { teclas: window.__teclas, patches: window.__patches, calor: window.__calor, cuenta: s?.underrunEvents }; });
  // Cuánto de despacio va de verdad, con lo que ha quedado puesto y sin tocar
  const g = hilos().get(hilo[0]).ns, desde = process.hrtime.bigint(); await espera(4000);
  const gasta = 100 * (hilos().get(hilo[0]).ns - g) / Number(process.hrtime.bigint() - desde), fin = await oye();
  const b = []; for (let i = 0; i < d.length; i += 4) b.push([d[i], d[i + 1]]);
  const huecosEntre = new Array(D.porTanda).fill(0); for (let i = 1; i < b.length; i++) if (b[i][1] - b[i - 1][1] > 0.15 * dura) huecosEntre[b[i][0] % D.porTanda]++;
  const cero = huecosEntre.indexOf(Math.max(...huecosEntre)), pct = (t) => 100 * (t.fin - t.ini) * D.porTanda / (D.porTanda - 1) / dura;
  const t = colchones(d, { pedido: llave, porTanda: D.porTanda, cero, D: dura }), quieto = colchones(fin, { pedido: llave, porTanda: D.porTanda, cero, D: dura }).map(pct).sort((x, y) => x - y);
  // La hora de cada tecla, la de la página: el ratón o el dedo, no la orden
  const bajan = teclas.filter(x => x[0] === 'pointerdown' && x[1] > (marcas.find(m => m[0] === 'tecla 1')?.[1] ?? 0) - 5); let iB = 0;
  for (const m of marcas) if (/tecla|acorde/.test(m[0]) && bajan[iB]) m[1] = bajan[iB++][1];
  const db = (p) => (p > 1e-5 ? (20 * Math.log10(p)).toFixed(0) : 'nada');
  console.log(`${caso} · ${dura.toFixed(0)} ms · motor al abrir ${D.estado} (${D.t.toFixed(2)} s) y antes de la llave ${antes.estado} (${antes.t.toFixed(2)} s) · patches: ${patches.map(p => `${p.t - llave} ms, motor ${p.motor}, bajado ${p.vez}`).join(' / ') || 'ninguno'} · calor: ${!calor?.empieza ? 'no' : calor.acaba ? `${(calor.acaba - calor.empieza).toFixed(0)} ms` : 'a medias'} · huecos en total ${cuenta} (por la regla, ${t.filter(x => x.perdido).length}) · puesto y quieto ${quieto[quieto.length >> 1]?.toFixed(0)} % (gasta ${gasta.toFixed(1)}: ${(quieto[quieto.length >> 1] / gasta).toFixed(1)} veces más despacio)`);
  for (let i = 0; i + 1 < marcas.length; i++) {
    const [n, de] = marcas[i], a = marcas[i + 1][1], suyos = t.filter(x => x.fin + llave > de && x.fin + llave <= a), malos = suyos.filter(x => x.perdido);
    const suena = suyos.flatMap(x => x.q).find(x => x.t + llave >= de && x.pico > 1e-3);
    console.log(`  ${n.padEnd(8)} a los ${String(de - llave).padStart(5)} ms · ${malos.length} huecos (${malos.filter(x => x.pico > 1e-3).length} con sonido) · peor colchón ${Math.max(0, ...suyos.map(pct)).toFixed(0).padStart(3)} % · llega como mucho ${(Math.max(0, ...suyos.map(x => x.tarde)) / dura).toFixed(2)} colchones tarde · pico ${db(Math.max(0, ...suyos.map(x => x.pico)))} dB, suena a los ${suena ? suena.t + llave - de : '-'}`
      + (malos.length ? ` · huecos: ${malos.map(x => `${x.fin + llave - de} (${db(x.pico)} dB)`).slice(0, 6).join(', ')} … el último, a los ${malos.at(-1).fin + llave - de}` : ''));
  }
  if (errores.length) console.log(`  errores de la página: ${errores.length} · ${errores[0].slice(0, 160)}`);
} catch (e) { console.error(`FALLO: ${e.stack}`); sale = 1; } finally { quitar?.(); await cerrar(); }
process.exit(sale);
