// ¿Crece algo sin parar al tocar mucho rato? Repite UN gesto cientos de veces y cuenta, con la basura recogida, qué queda vivo.
// Aquí no se miden tiempos: vale con el ordenador ocupado.
//
//   node design/concierto/crece.mjs <salida.jsonl> <gesto> [vueltas=6] [veces por vuelta=50]
//
// Gestos: girar (el mismo mando) · mandos (cada vez uno) · pin (el mismo) · pines (cada vez uno) · tecla · joystick · ventana · secuencia · sonido · nada
//   PRISA=5       lo que se acortan las esperas de cada gesto        SONIDO=ritmo OTROS=secuencia,viento
//   APAGADO=1     con el Synthi sin encender                         SALA=2   en una sala, con otros tantos aparatos que miran
//   ENCIENDE=1    con APAGADO=1: al acabar, lo enciende y vuelve a contar
//   WEB=<carpeta> lo compilado que se prueba (docs/)                 QUIEN=1  de dónde salen los nodos de audio que nacen desde la tercera vuelta y siguen vivos (QUIEN=todo, desde la primera)
//   EFECTOS=quality  como en un ordenador con gráfica (de fábrica aquí, performance)
import { appendFileSync } from 'node:fs';
import { chromium } from 'playwright';
import { servir } from '../sala/rele_local.mjs';
import { darManos } from './manos_de_sala.mjs';

const [, , SALIDA, GESTO, VUELTAS = 6, VECES = 50] = process.argv, E = process.env, prisa = +(E.PRISA ?? 5), sonido = E.SONIDO ?? 'ritmo', otros = (E.OTROS ?? 'secuencia,viento').split(',');
const espera = (ms) => new Promise(r => setTimeout(r, ms)), enSala = +(E.SALA ?? 0), encendido = !E.APAGADO;
const QUE = { mandos: 'girar', pines: 'pin' }[GESTO] ?? GESTO, FIJO = ['girar', 'pin'].includes(GESTO);

/** Apunta cada nodo de audio al nacer, sin retenerlo: qué es y quién lo ha creado. */
function CENSO() {
  Error.stackTraceLimit = 30; const vivos = window.__censo = [];
  const anota = (n) => { vivos.push({ ref: new WeakRef(n), tipo: n.constructor.name, pila: new Error().stack.split('\n').slice(3, 9).map(l => l.trim().replace(/https?:\S*\//, '')).join(' < ') }); return n; };
  for (const k of Object.getOwnPropertyNames(window)) if (/Node$/.test(k) && window[k]?.prototype instanceof AudioNode) window[k] = new Proxy(window[k], { construct: (T, a, N) => anota(Reflect.construct(T, a, N)) });
  for (const P of [BaseAudioContext.prototype, AudioContext.prototype]) for (const k of Object.getOwnPropertyNames(P)) if (/^create/.test(k) && typeof P[k] === 'function') {
    const real = P[k]; P[k] = function (...a) { const n = real.apply(this, a); return n instanceof AudioNode ? anota(n) : n; };
  }
  window.__quedan = (desde) => { const r = {}; for (const v of vivos.slice(desde)) if (v.ref.deref()) { const k = `${v.tipo} · ${v.pila}`; r[k] = (r[k] ?? 0) + 1; } return r; };
}

async function abrir(nav, web, rele, suena) {
  const ctx = await nav.newContext({ viewport: { width: 1280, height: 720 }, locale: 'es-ES', serviceWorkers: 'block' });
  await ctx.addInitScript(([suena, rele, efectos]) => {
    const pon = { 'synthigme-efectos-forzados': efectos, 'synthigme-telemetry-enabled': 'false', 'synthigme-encender-al-abrir': String(suena), 'synthigme-invitacion-vista': 'true', 'synthigme-language': 'es', 'synthigme-modo-trabajo': 'zoom', 'synthigme-ask-before-restore': 'false', ...(rele && { 'synthigme-sala-reles': rele }) };
    for (const [k, v] of Object.entries(pon)) localStorage.setItem(k, v);
  }, [suena, rele, E.EFECTOS ?? 'performance']);
  if (E.QUIEN) await ctx.addInitScript(CENSO);   // solo entonces: apuntar también ocupa memoria
  const page = await ctx.newPage(); page.on('crash', () => { console.error('PÁGINA CAÍDA'); process.exit(3); }); page.on('pageerror', e => console.error('error en la página:', e.message));
  await page.goto(web, { timeout: 120000 });
  await page.waitForFunction(() => window._synthApp?.largeMatrixControl?.pinesPuestos && document.getElementById('btnSala') && !document.querySelector('.splash, #splash'), null, { timeout: 240000 });
  await espera(2500);
  return page;
}
const entrar = (page, sala, nombre) => page.evaluate(([sala, nombre]) => {
  document.dispatchEvent(new CustomEvent('sala:abrir'));
  document.querySelector('.sala-dialog input[name=sala]').value = sala; document.querySelector('.sala-dialog input[name=aparato]').value = nombre;
  document.querySelector('.sala-dialog button[type=submit]').click();
  document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
}, [sala, nombre]);

async function contar(page) {
  await espera(3000);   // lo que se suelta con retraso
  const cdp = await page.context().newCDPSession(page);
  for (let i = 0; i < 3; i++) { await cdp.send('HeapProfiler.collectGarbage'); await espera(400); }
  await cdp.send('Performance.enable');
  const m = Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map(x => [x.name, x.value])); await cdp.detach();
  // Los módulos que siguen despiertos: los dormidos están fuera del grafo y no gastan sonido
  const despiertos = await page.evaluate(() => window._synthApp.dormancyManager?.getStats().active);
  return { audio: m.AudioHandlers, despiertos, nodos: m.Nodes, puestos: await page.evaluate(() => document.querySelectorAll('*').length), oyentes: m.JSEventListeners, MB: +(m.JSHeapUsedSize / 1048576).toFixed(2) };
}

const nav = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required', '--disable-features=WebRtcHideLocalIpsWithMdns'] });
const srv = await servir(E.WEB ?? new URL('../../docs', import.meta.url).pathname, { puerto: 0 });
try {
  const S = await abrir(nav, srv.web, enSala && srv.rele, encendido);
  const encender = () => S.evaluate(async () => { const app = window._synthApp; await app.ensureAudio(); await app.engine.audioCtx.resume(); await app.engine.ensureWorkletReady(); });
  if (encendido) await encender();
  await S.evaluate((id) => document.dispatchEvent(new CustomEvent('synth:sonidos', { detail: { id } })), sonido); await espera(4000);
  if (enSala) {
    const sala = `crece-${Math.random().toString(36).slice(2, 8)}`; await entrar(S, sala, 'Uno'); await espera(2500);
    for (let i = 1; i <= enSala; i++) await entrar(await abrir(nav, srv.web, srv.rele, false), sala, `Otro ${i}`);
    await S.waitForFunction((n) => document.querySelector('.quickbar-sala-cuenta')?.textContent === String(n), enSala + 1, { timeout: 90000 });
  }
  await darManos(S, { base: sonido, otros, prisa });
  const clave = `${GESTO}${encendido ? '' : ' apagado'}${enSala ? ` sala ${enSala}` : ''}`, filas = [await contar(S)]; let desde = 0;
  console.log(clave, '\n  0', JSON.stringify(filas[0]));
  for (let v = 1; v <= +VUELTAS; v++) {
    if (v === (E.QUIEN === 'todo' ? 1 : 3) && E.QUIEN) desde = await S.evaluate(() => window.__censo.length);   // lo que nace ya en régimen
    for (let hechas = 0; hechas < +VECES; hechas += 10) await S.evaluate(async ({ que, fijo, n }) => {
      for (let i = 0; i < n; i++) { const a = fijo ? [0.31, 0.62, 0.47, 0.5] : [Math.random(), Math.random(), Math.random(), Math.random()]; if (que === 'nada') await new Promise(r => setTimeout(r, 100)); else await window.__manos.hacer[que](a); }
    }, { que: QUE, fijo: FIJO, n: Math.min(10, +VECES - hechas) });
    filas.push(await contar(S)); console.log(String(v * VECES).padStart(3), JSON.stringify(filas.at(-1)));
  }
  // Por cada cien, en la segunda mitad: lo que se estrena al principio ya no cuenta
  const mitad = Math.floor(+VUELTAS / 2), cien = Object.fromEntries(Object.keys(filas[0]).map(k => [k, +((filas.at(-1)[k] - filas[mitad][k]) / ((+VUELTAS - mitad) * VECES) * 100).toFixed(2)]));
  const { fallos, gestos } = await S.evaluate(() => ({ fallos: window.__manos.fallos, gestos: window.__manos.gestos.length }));
  const quien = E.QUIEN ? await S.evaluate((d) => window.__quedan(d), desde) : undefined;
  console.log('por cien, en la segunda mitad:', JSON.stringify(cien), `· ${gestos} gestos, ${fallos.length} fallos`, fallos.slice(0, 3)); if (quien) console.log(Object.entries(quien).sort((a, b) => b[1] - a[1]).slice(0, 12).map(([k, n]) => `${n} × ${k}`).join('\n'));
  let alEncender; if (E.ENCIENDE) { await encender(); alEncender = await contar(S); console.log('ya encendido', JSON.stringify(alEncender)); }
  appendFileSync(SALIDA, JSON.stringify({ clave, veces: +VECES, prisa, filas, cien, alEncender, gestos, fallos: fallos.length, quien }) + '\n');
  if (!gestos && QUE !== 'nada') throw new Error('no se ha hecho ningún gesto');
} catch (e) { console.error('NO VALE:', e.message); process.exitCode = 3; } finally { await nav.close(); await srv.cerrar?.(); }
process.exit();
