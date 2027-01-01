#!/usr/bin/env node
// ¿Salen a su hora las notas de una demo con la página cargada? Toca un trozo de notas rápidas y mira, de cada tecla, cuándo le tocaba y en qué muestra le llega al teclado en el hilo del sonido. Callado.
//   PUERTO=9791 node design/coste/notas_a_su_hora.mjs [web=../../src] [frenos=1,4,6] [vueltas=3]
//   DEMO=ich-ruf-zu-dir  DESDE=108000 HASTA=121600   el trozo (ms); lo de antes se pone de una vez al empezar
//   TRAZA=1     además, en qué estaba la página mientras las teclas atrasadas esperaban. Trazar pesa: esas cifras de retraso no se citan
//   ADELANTO=200   cuánto antes entrega el sonido el reproductor (ms), donde lo haga
//   ANCHO, ALTO, DPR   la pantalla    GUARDA=<carpeta>   los datos de cada vuelta
// El freno es el del navegador (Emulation.setCPUThrottlingRate): va despacio la página, no el hilo del sonido.
// «retraso»: sobre la tecla más puntual de la vuelta, que el cero común de los dos relojes no se sabe. «hueco»: lo que se desvía la distancia entre una tecla y la siguiente.
import { existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { chromium } from 'playwright';
import { abrir } from '../tutoriales/servir.mjs';
import { calentado, VIGIA } from './calor.mjs';

const { DEMO = 'ich-ruf-zu-dir', DESDE = 108000, HASTA = 121600, TRAZA, ANCHO = 1280, ALTO = 720, DPR = 1, GUARDA, ADELANTO } = process.env;
const [web = '../../src', frenos = '1,4,6', vueltas = '3'] = process.argv.slice(2);
/** Lo que se deja antes del trozo para que se asiente (ms). */
const ENTRADA = 3000;
/** Desde cuánto retraso de la página se mira en qué estaba (ms). */
const TARDE = 10;

// El navegador entero, que el recortado no dice los huecos del sonido. CHROMIUM=<ruta>, otro
const cache = `${homedir()}/.cache/ms-playwright`;
const executablePath = process.env.CHROMIUM ?? readdirSync(cache).filter(d => /^chromium-\d+$/.test(d)).sort((a, b) => b.split('-')[1] - a.split('-')[1])
  .map(d => `${cache}/${d}/chrome-linux64/chrome`).find(existsSync);
const lanzar = chromium.launch.bind(chromium);
chromium.launch = (o = {}) => lanzar({ ...o, executablePath, args: [...(o.args ?? []), '--headless=new', '--enable-blink-features=AudioContextPlaybackStats'] });

// ── En el hilo del sonido ───────────────────────────────────────────────────
// La muestra en que el procesador atiende la tecla. `enMuestra`: por cuál del bloque va, si sabe partirlo
const chivato = (clase, metodo, cual) => `
;{ const de = ${clase}.prototype, era = de.${metodo};
  de.${metodo} = function (...a) { if (${cual}) (this.__llegan ??= []).push([currentFrame + (this.enMuestra ?? 0), ...a.slice(0, 1)]); return era.apply(this, a); };
  const P = de.process;
  de.process = function (...a) { if (!this.__oye) { this.__oye = true; this.port.addEventListener('message', (e) => { if (e.data.type === '__dime') { this.port.postMessage({ __llegan: this.__llegan ?? [] }); this.__llegan = []; } }); } return P.apply(this, a); }; }
`;
const parches = {
  'keyboard.worklet.js': (s) => s.replace('registerProcessor(', `${chivato('KeyboardProcessor', '_handleNoteOn', 'true')}registerProcessor(`),
  'envelopeShaper.worklet.js': (s) => s.replace(/registerProcessor\('[^']+',\s*(\w+)\)/, (todo, clase) => `${chivato(clase, 'mensaje', "a[0].type === 'gate' && a[0].value")}${todo}`)
};

// ── En la página ────────────────────────────────────────────────────────────

const preparar = async ({ DEMO, DESDE, HASTA, ENTRADA }) => {
  const s = await (await fetch(`./assets/demos/${DEMO}.sesion.json`)).json();
  const antes = new Map(), eventos = [], pulsa = (k) => /^(tecla|gate|boton)\//.test(s.claves[k]);
  for (const [t, k, v] of s.eventos) {
    if (t < DESDE) { if (s.claves[k] === 'patch') throw new Error('hay un patch antes del trozo'); if (!pulsa(k)) { antes.delete(k); antes.set(k, v); } }
    else if (t < HASTA) eventos.push([t - DESDE + ENTRADA, k, v]);
  }
  window.__trozo = { ...s, duracion: HASTA - DESDE + ENTRADA + 500, eventos: [...[...antes].map(([k, v]) => [0, k, v]), ...eventos] };
  const r = window._synthApp.sesiones.reproductor, pulsar = r._pulsar, avanzar = r._avanzar, puestas = window.__puestas = [];
  r._pulsar = function (clave, valor, ...x) {
    if (valor !== null) { puestas.push([clave, performance.now()]); performance.mark(`tecla:${puestas.length - 1}`); }
    return pulsar.call(this, clave, valor, ...x);
  };
  window.__poniendo = 0;
  r._avanzar = function () { const t = performance.now(); performance.mark('avanzar-'); try { return avanzar.call(this); } finally { performance.mark('avanzar+'); window.__poniendo += performance.now() - t; } };
  return { eventos: eventos.length, antes: antes.size };
};

const tocar = async () => {
  const { sesiones: { reproductor: r }, engine: { audioCtx: c }, _keyboardModules: K, _envelopeShaperModules: E } = window._synthApp;
  const cuenta = () => { const p = c.playbackStats; return { t: performance.now(), huecos: p?.underrunEvents ?? null, mudo: p?.underrunDuration ?? null, poniendo: window.__poniendo }; };
  const hastaQue = (fn) => new Promise(ok => { const m = setInterval(() => { if (fn()) { clearInterval(m); ok(); } }, 50); });
  const dime = (nodo) => (nodo ? new Promise(ok => { nodo.port.addEventListener('message', function oye(e) { if (e.data.__llegan) { nodo.port.removeEventListener('message', oye); ok(e.data.__llegan); } }); nodo.port.start(); nodo.port.postMessage({ type: '__dime' }); }) : []);
  // Nacen con la primera tecla o el primer pin: se buscan cada vez
  const nodos = () => ({ 'tecla/upper': K.upper.workletNode, 'tecla/lower': K.lower.workletNode, 'gate/3': E[2]?.workletNode });
  r.cargar(window.__trozo); r.ponerEspera(Infinity);
  for (const n of Object.values(nodos())) await dime(n);
  window.__puestas.length = 0;
  await r.tocar();
  // La hora de la página que le tocaba a cada una: de empezar a contar
  const cero = performance.now() - r.posicion, kHz = c.sampleRate / 1000;
  await hastaQue(() => r.posicion > 2500);
  const a = cuenta();
  await hastaQue(() => r.estado === 'parado');
  const b = cuenta(), llegan = {};
  for (const [q, n] of Object.entries(nodos())) llegan[q] = await dime(n);
  return { llegan, puestas: [...window.__puestas], cero, kHz, a, b, origen: performance.timeOrigin };
};

// ── La cuenta ───────────────────────────────────────────────────────────────

const pct = (v, p) => { const o = [...v].sort((a, b) => a - b); return o.length ? o[Math.min(o.length - 1, Math.floor(p * o.length))] : NaN; };
const tres = (v) => `${pct(v, 0.5).toFixed(1)} / ${pct(v, 0.95).toFixed(1)} / ${Math.max(...v).toFixed(1)}`;

/** De cada tecla: cuándo tocaba, cuándo le llega al sonido y cuándo la puso la página (ms). */
function cruzar(trozo, d, tipo) {
  const salen = [], por = {};
  let n = 0;
  for (const [t, k, v] of trozo.eventos) {
    const clave = trozo.claves[k];
    if (!/^(tecla|gate)\//.test(clave) || v === null) continue;
    const de = clave.startsWith('tecla') ? clave.split('/').slice(0, 2).join('/') : clave;
    const i = por[de] = (por[de] ?? -1) + 1, llega = d.llegan[de]?.[i], puesta = d.puestas[n++];
    if (!llega || puesta?.[0] !== clave || (de !== clave && llega[1] !== Number(clave.split('/')[2]))) throw new Error(`no cuadra ${clave} nº ${i}: ${llega} / ${puesta}`);
    if (clave.startsWith(tipo)) salen.push({ clave, toca: t, llega: llega[0] / d.kHz, puesta: puesta[1] - d.cero, n: n - 1 });
  }
  for (const [de, l] of Object.entries(d.llegan)) if (l.length !== (por[de] ?? -1) + 1) throw new Error(`en ${de} llegan ${l.length} y tocaban ${(por[de] ?? -1) + 1}`);
  return salen;
}

function cifras(teclas) {
  const suelto = teclas.map(t => t.llega - t.toca), cero = Math.min(...suelto);
  const huecos = teclas.slice(1).map((t, i) => ({ toca: t.toca - teclas[i].toca, d: Math.abs(t.llega - teclas[i].llega - t.toca + teclas[i].toca) }));
  return { retraso: suelto.map(x => x - cero), huecos: huecos.map(h => h.d), rapidas: huecos.filter(h => h.toca > 0 && h.toca <= 120).map(h => h.d), pagina: teclas.map(t => t.puesta - t.toca) };
}

// ── La traza ────────────────────────────────────────────────────────────────

const NAVEGADOR = /^(UpdateLayoutTree|Layout|PrePaint|Paint|Layerize|Commit|UpdateLayer|CompositeLayers|ScheduleStyleRecalculation|HitTest|IntersectionObserverController::computeIntersections|Decode Image|ImageDecodeTask)$/;
const QUE = [
  ['poner eventos', (e) => e.name === 'avanzar'],
  ['basura', (e) => /GC|V8\.GC/.test(e.name)],
  ['dibujar: el navegador', (e) => NAVEGADOR.test(e.name)],
  ['dibujar: nuestro', (e) => e.name === 'FireAnimationFrame'],
  ['otros temporizadores', (e) => e.name === 'TimerFire'],
  ['otros guiones', (e) => /^(FunctionCall|EvaluateScript|RunMicrotasks|EventDispatch)$/.test(e.name)],
  ['otra tarea', (e) => /RunTask/.test(e.name)]
];
/** Reparte cada ventana [de, a] (µs) entre lo que tenía la página; lo que no cubre nada, es que estaba libre. */
function reparto(traza, ventanas) {
  const marcas = traza.filter(e => e.name === 'avanzar-' || e.name === 'avanzar+').sort((a, b) => a.ts - b.ts), { pid, tid } = marcas[0];
  const ev = traza.filter(e => e.pid === pid && e.tid === tid && e.ph === 'X' && e.dur > 0);
  for (let i = 0; i + 1 < marcas.length; i++) if (marcas[i].name === 'avanzar-') ev.push({ name: 'avanzar', ts: marcas[i].ts, dur: marcas[i + 1].ts - marcas[i].ts });
  const total = {};
  for (const [de, a] of ventanas) {
    let libre = [[de, a]];
    for (const [nombre, es] of QUE) for (const e of ev) {
      if (e.ts >= a || e.ts + e.dur <= de || !es(e)) continue;
      const queda = [];
      for (const [x, y] of libre) {
        const p = Math.max(x, e.ts), q = Math.min(y, e.ts + e.dur);
        if (p >= q) { queda.push([x, y]); continue; }
        total[nombre] = (total[nombre] ?? 0) + q - p;
        if (x < p) queda.push([x, p]); if (q < y) queda.push([q, y]);
      }
      libre = queda;
    }
    total.libre = (total.libre ?? 0) + libre.reduce((s, [x, y]) => s + y - x, 0);
  }
  const todo = Object.values(total).reduce((x, y) => x + y, 0);
  return Object.entries(total).sort((x, y) => y[1] - x[1]).map(([q, t]) => `${q} ${(100 * t / todo).toFixed(0)} %`).join(' · ');
}

// ── Una página por freno ────────────────────────────────────────────────────

let sale = 0;
if (GUARDA) mkdirSync(GUARDA, { recursive: true });
console.log(`${DEMO}, de ${DESDE / 1000} a ${HASTA / 1000} s · mediana / p95 / peor, en ms`);
for (const freno of frenos.split(',').map(Number)) {
  const { page, cerrar, errores } = await abrir({ web, parches, ancho: +ANCHO, alto: +ALTO, dpr: +DPR, antes: { content: VIGIA + (ADELANTO ? `window.__adelantoDeSesion = ${+ADELANTO};` : '') }, almacen: {} });
  try {
    await page.waitForFunction(() => window._synthApp.engine.audioCtx?.state === 'running', null, { timeout: 30000 });
    console.log(`\nfreno ${freno} · ${await calentado(page)}`);
    const hay = await page.evaluate(preparar, { DEMO, DESDE: +DESDE, HASTA: +HASTA, ENTRADA });
    const trozo = await page.evaluate(() => ({ claves: window.__trozo.claves, eventos: window.__trozo.eventos }));
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: freno });
    for (let v = 1; v <= +vueltas; v++) {
      if (TRAZA) await page.context().browser().startTracing(page, { categories: ['-*', 'devtools.timeline', 'blink.user_timing', 'disabled-by-default-devtools.timeline', 'toplevel', 'v8'] });
      const d = await page.evaluate(tocar), traza = TRAZA ? JSON.parse(String(await page.context().browser().stopTracing())).traceEvents : null;
      const teclas = cruzar(trozo, d, 'tecla'), c = cifras(teclas), g = cifras(cruzar(trozo, d, 'gate')), dura = d.b.t - d.a.t;
      console.log(`  ${v}: ${teclas.length} teclas · retraso ${tres(c.retraso)} · hueco ${tres(c.huecos)} · el de las rápidas (${c.rapidas.length}) ${tres(c.rapidas)}`);
      console.log(`     gate/3: hueco ${tres(g.huecos)} · la página las pone ${tres(c.pagina)} tarde · poner eventos ocupa el ${(100 * (d.b.poniendo - d.a.poniendo) / dura).toFixed(0)} % (${hay.eventos} en ${(dura / 1000).toFixed(0)} s) · ${d.b.huecos === null ? 'huecos del sonido: no los dice' : `${d.b.huecos - d.a.huecos} huecos del sonido, ${Math.round(1000 * (d.b.mudo - d.a.mudo))} ms mudos`}`);
      if (GUARDA) writeFileSync(`${GUARDA}/f${freno}-v${v}${TRAZA ? '-traza' : ''}.json`, JSON.stringify({ teclas, a: d.a, b: d.b }));
      if (traza) {
        const m = new Map(traza.filter(e => /^tecla:/.test(e.name)).map(e => [+e.name.slice(6), e.ts])), tarde = teclas.filter(t => t.puesta - t.toca > TARDE && m.has(t.n));
        const marca = traza.filter(e => /^avanzar/.test(e.name)).map(e => e.ts);
        console.log(`     todo el trozo: ${reparto(traza, [[Math.min(...marca) + 3e6, Math.max(...marca)]])}`);
        if (tarde.length) console.log(`     ${tarde.length} teclas más de ${TARDE} ms tarde; mientras esperaban: ${reparto(traza, tarde.map(t => [m.get(t.n) - 1000 * (t.puesta - t.toca), m.get(t.n)]))}`);
      }
    }
    if (errores.length) console.log(`  errores de la página: ${errores.length} · ${errores[0].slice(0, 200)}`);
  } catch (e) { console.error(`FALLO: ${e.stack}`); sale = 1; } finally { await cerrar(); }
}
process.exit(sale);
