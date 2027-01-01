#!/usr/bin/env node
// Una demo entera, o un trozo, de principio a fin: ¿le llegan al sonido todas las teclas y los pulsadores, sin que quede ninguno puesto? ¿Con cuántos huecos? ¿Y suena como en otra versión? Callado.
//   PUERTO=9791 node design/coste/demo_entera.mjs <demo> [web=../../src] [salida.json]
//   node design/coste/demo_entera.mjs --comparar <antes.json> <después.json>
//   DESDE, HASTA (ms)   un trozo; lo de antes se pone de una vez al empezar    FRENO=4   frena la página, no el sonido (Chromium)
//   DONDE=1             a qué segundo cae cada hueco, y qué hacía entonces el hilo del sonido (calcular, o esperar turno de CPU): va a la salida, y lo lee huecos_donde.mjs
//   APARTE=10           baja esa prioridad a lo demás del navegador: el sonido pasa delante de lo que dibuja
//   NAVEGADOR=firefox | webkit (con WEBKIT=<su pw_run.sh>)    ESPERA=<ms>   lo que se deja acabar tras la última nota
// «retraso»: cuándo le llega la tecla al sonido menos cuándo le tocaba, sobre la más puntual. El nivel, en tres bandas (graves, medios y agudos), cada décima: el ruido y las fases no se repiten, así que la onda no se compara.
// Sale con 1 si falta o sobra una tecla, o si queda alguna puesta.
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { chromium } from 'playwright';
import { abrir } from '../tutoriales/servir.mjs';
import { calentado, VIGIA } from './calor.mjs';
import { apartarse, vigilarHilos } from './hilos.mjs';

const { DESDE = 0, HASTA = 1e9, FRENO = 1, NAVEGADOR = 'chromium', ESPERA = 1000, DONDE = '', APARTE = 0 } = process.env;
const pct = (v, p) => { const o = [...v].sort((a, b) => a - b); return o.length ? o[Math.min(o.length - 1, Math.floor(p * o.length))] : NaN; };
const tres = (v) => `${pct(v, 0.5).toFixed(1)} / ${pct(v, 0.95).toFixed(1)} / ${Math.max(...v).toFixed(1)}`;

if (process.argv[2] === '--comparar') {
  const [a, b] = process.argv.slice(3).map(f => JSON.parse(readFileSync(f)));
  // Cada segundo, y solo donde alguna de las dos suena: por debajo de −70 dB no se oye
  const db = (x) => 10 * Math.log10(x + 1e-12), segundos = (d, k) => { const s = []; for (const [t, ...v] of d.niveles) { const i = Math.floor(t / 1000); if (i >= 0) (s[i] ??= []).push(v[k]); } return s.map(x => x.reduce((p, q) => p + q, 0) / x.length); };
  for (const [k, que] of ['graves', 'medios', 'agudos'].entries()) {
    const x = segundos(a, k), y = segundos(b, k), d = [];
    for (let i = 0; i < Math.min(x.length, y.length); i++) if (Math.max(db(x[i]), db(y[i])) > -70) d.push([Math.abs(db(x[i]) - db(y[i])), i]);
    const peor = d.sort((p, q) => q[0] - p[0])[0];
    console.log(`  ${que}: se desvían ${tres(d.map(q => q[0]))} dB, mediana / p95 / peor${peor ? ` (en el segundo ${peor[1]})` : ''} · en total ${(db(y.reduce((p, q) => p + q, 0)) - db(x.reduce((p, q) => p + q, 0))).toFixed(2)} dB`);
  }
  process.exit(0);
}

const [demo, web = '../../src', salida] = process.argv.slice(2);
if (NAVEGADOR === 'chromium') {
  // El navegador entero, que el recortado no dice los huecos del sonido
  const cache = `${homedir()}/.cache/ms-playwright`, lanzar = chromium.launch.bind(chromium);
  const executablePath = process.env.CHROMIUM ?? readdirSync(cache).filter(d => /^chromium-\d+$/.test(d)).sort((a, b) => b.split('-')[1] - a.split('-')[1]).map(d => `${cache}/${d}/chrome-linux64/chrome`).find(existsSync);
  chromium.launch = (o = {}) => lanzar({ ...o, executablePath, args: [...(o.args ?? []), '--headless=new', '--enable-blink-features=AudioContextPlaybackStats'] });
}

// ── En el hilo del sonido ───────────────────────────────────────────────────
const chivato = (clase, metodos, queda) => `
;{ const de = ${clase}.prototype;
  for (const [m, lee] of Object.entries(${metodos})) { const era = de[m]; de[m] = function (...a) { const q = lee(...a); if (q) (this.__llegan ??= []).push([currentFrame + (this.enMuestra ?? 0), ...q]); return era.apply(this, a); }; }
  const P = de.process;
  de.process = function (...a) { if (!this.__oye) { this.__oye = true; this.port.addEventListener('message', (e) => { if (e.data.type === '__dime') this.port.postMessage({ __llegan: this.__llegan ?? [], __queda: (${queda})(this) }); }); } return P.apply(this, a); }; }
`;
const NIVEL = `registerProcessor('__nivel', class extends AudioWorkletProcessor {
  constructor() { super(); this.van = []; this.tandas = []; this.ya = 0; this.s = [0, 0, 0]; this.n = 0; this.port.onmessage = () => this.port.postMessage([this.van, this.tandas]); }
  process(e) { const ya = Date.now(); if (ya - this.ya >= 2) this.tandas.push([currentTime * 1000, ya, ya - this.ya]); this.ya = ya;
    for (let k = 0; k < 3; k++) for (const c of e[k] ?? []) for (let i = 0; i < c.length; i++) this.s[k] += c[i] * c[i];
    this.n += 128; if (this.n >= sampleRate / 10) { this.van.push([currentFrame / sampleRate, ...this.s.map(x => x / this.n)]); this.s = [0, 0, 0]; this.n = 0; } return true; } });
`;
const parches = {
  'keyboard.worklet.js': (s) => s.replace('registerProcessor(', `${chivato('KeyboardProcessor', '{ _handleNoteOn: (n) => [n, 1], _handleNoteOff: (n) => [n, 0] }', '(y) => y._keysPressed.size + (y._gateOn ? 1 : 0) + (y._cola?.length ?? 0)')}${NIVEL}registerProcessor(`),
  'envelopeShaper.worklet.js': (s) => s.replace(/registerProcessor\('[^']+',\s*(\w+)\)/, (todo, clase) => `${chivato(clase, '{ mensaje: (m) => m.type === "gate" && [0, m.value ? 1 : 0] }', '(y) => (y.boton ? 1 : 0) + (y.cola?.length ?? 0)')}${todo}`)
};

// ── En la página ────────────────────────────────────────────────────────────
const tocar = async ({ demo, DESDE, HASTA, ESPERA, DONDE }) => {
  const s = await (await fetch(`./assets/demos/${demo}.sesion.json`)).json(), app = window._synthApp, r = app.sesiones.reproductor, c = app.engine.audioCtx;
  const antes = new Map(), eventos = [], pulsa = (k) => /^(tecla|gate|boton)\//.test(s.claves[k]), acaba = Math.min(HASTA, s.duracion);
  for (const [t, k, v] of s.eventos) {
    if (t < DESDE) { if (!pulsa(k)) { antes.delete(k); antes.set(k, v); } } else if (t < HASTA) eventos.push([t - DESDE + (DESDE ? 3000 : 0), k, v]);
  }
  // Lo que se queda pulsado al cortar el trozo no cuenta: se suelta al final
  const trozo = HASTA >= s.duracion && !DESDE ? s : { ...s, duracion: acaba - DESDE + 3500, eventos: [...[...antes].map(([k, v]) => [0, k, v]), ...eventos] };

  // Lo que gasta entregar, y dentro de eso recorrer los cables
  const gasto = { entregar: 0, veces: 0, peor: 0, cables: 0, pines: 0 };
  const cronometra = (de, m, apunta) => { const era = de[m]; let dentro = false; de[m] = function (...a) { if (dentro) return era.apply(this, a); dentro = true; const t = performance.now(); try { return era.apply(this, a); } finally { dentro = false; apunta(performance.now() - t); } }; };
  if (r._entregar) {
    cronometra(r, '_entregar', (t) => { gasto.entregar += t; gasto.veces++; gasto.peor = Math.max(gasto.peor, t); });
    const { Espera } = await import(new URL('./assets/js/sesion/cables.js', location.href));
    cronometra(Espera.prototype, 'pin', (t) => { gasto.cables += t; gasto.pines++; });
  }

  // Qué se le pide al sonido en cada décima: automatizaciones, conexiones, desconexiones y mensajes; y lo que tarda cada paso
  const pide = {}, pasos = [], anota = (k) => { (pide[Math.floor(Date.now() / 100)] ??= [0, 0, 0, 0])[k]++; };
  if (DONDE) {
    const cuenta1 = (de, m, k) => { const era = de[m]; de[m] = function (...x) { anota(k); return era.apply(this, x); }; };
    for (const m of ['setValueAtTime', 'linearRampToValueAtTime', 'exponentialRampToValueAtTime', 'setTargetAtTime', 'cancelScheduledValues', 'cancelAndHoldAtTime', 'setValueCurveAtTime']) cuenta1(AudioParam.prototype, m, 0);
    cuenta1(AudioNode.prototype, 'connect', 1); cuenta1(AudioNode.prototype, 'disconnect', 2); cuenta1(MessagePort.prototype, 'postMessage', 3);
    for (const m of ['_avanzar', '_entregar', '_poner']) if (r[m]) { const era = r[m]; r[m] = function (...x) { const t = performance.now(), n = this._entregados?.size ?? 0; try { return era.apply(this, x); } finally { pasos.push([Date.now(), m, +(performance.now() - t).toFixed(2), (this._entregados?.size ?? 0) - n]); } }; }
  }

  const { AudioWorkletNode: N } = window, nivel = new N(c, '__nivel', { numberOfInputs: 3, numberOfOutputs: 1 }), calla = new GainNode(c, { gain: 0 });
  for (const [k, [type, f]] of [['lowpass', 250], ['bandpass', 900], ['highpass', 3000]].entries()) app.engine.merger.connect(new BiquadFilterNode(c, { type, frequency: f })).connect(nivel, 0, k);
  nivel.connect(calla).connect(c.destination);

  const dime = (nodo) => nodo && new Promise(ok => { nodo.port.addEventListener('message', function oye(e) { if (e.data.__llegan) { nodo.port.removeEventListener('message', oye); ok(e.data); } }); nodo.port.start(); nodo.port.postMessage({ type: '__dime' }); });
  const nodos = () => ({ 'tecla/upper': app._keyboardModules.upper.workletNode, 'tecla/lower': app._keyboardModules.lower.workletNode, ...Object.fromEntries(app._envelopeShaperModules.map((e, i) => [`gate/${i + 1}`, e?.workletNode])) });
  const cuenta = () => { const p = c.playbackStats; return { t: performance.now(), reloj: c.currentTime * 1000, huecos: p?.underrunEvents ?? null, mudo: p?.underrunDuration ?? null }; };
  const espera = (ms) => new Promise(ok => setTimeout(ok, ms));
  r.cargar(trozo); r.ponerEspera(Infinity); await r.tocar();
  // A qué hora del sonido (ms) cae el cero de la demo
  const cero = c.currentTime * 1000 - r.posicion, a = cuenta();
  const huecos = []; let van = a.huecos;
  while (r.estado === 'sonando') { await espera(DONDE ? 50 : 100); const h = DONDE && c.playbackStats?.underrunEvents; if (h && h !== van) { huecos.push([Date.now(), h - van]); van = h; } }
  const b = cuenta(); await espera(ESPERA);
  const llegan = {}, queda = {};
  for (const [q, n] of Object.entries(nodos())) { const d = await dime(n); llegan[q] = d?.__llegan ?? []; queda[q] = d?.__queda ?? 0; }
  const [niveles, tandas] = await new Promise(ok => { nivel.port.onmessage = (e) => ok(e.data); nivel.port.postMessage(0); });
  const pedidos = trozo.eventos.map(([t, k, v]) => [t, trozo.claves[k], v]).filter(([, k]) => /^(tecla|gate)\//.test(k));
  return { ...(DONDE && { huecos, tandas, pide, pasos }), llegan, queda, pedidos, gasto, a, b, cero, kHz: c.sampleRate / 1000, niveles: niveles.map(([t, ...v]) => [t * 1000 - cero, ...v]) };
};

const { page, cerrar, errores } = await abrir({ web, parches, antes: { content: VIGIA } });
let mal = 0;
try {
  await page.waitForFunction(() => window._synthApp.engine.audioCtx?.state === 'running', null, { timeout: 30000 });
  console.log(`${demo}, ${web}, ${NAVEGADOR}, freno ${FRENO} · ${await calentado(page)}`);
  if (FRENO > 1) await (await page.context().newCDPSession(page)).send('Emulation.setCPUThrottlingRate', { rate: +FRENO });
  if (+APARTE) console.log(`  ${apartarse(+APARTE)}`);
  const hilos = DONDE ? vigilarHilos() : null;
  const d = await page.evaluate(tocar, { demo, DESDE: +DESDE, HASTA: +HASTA, ESPERA: +ESPERA, DONDE }); if (hilos) d.hilos = hilos();
  const dura = d.b.t - d.a.t, sueltos = [];
  for (const [de, llegan] of Object.entries(d.llegan)) {
    const tocan = d.pedidos.filter(([, k]) => k.startsWith(de)).map(([t, k, v]) => [t, +(k.split('/')[2] ?? 0), v === null ? 0 : 1]);
    if (!tocan.length && !llegan.length) continue;
    // Por tecla, que soltar dos a la vez puede llegar en otro orden; lo que se suelta al parar, de sobra y a cero, no cuenta
    let faltan = 0, sobran = 0;
    for (const nota of new Set([...tocan, ...llegan].map(x => x[1]))) {
      const t = tocan.filter(x => x[1] === nota), l = llegan.filter(x => x[1] === nota && x[0] / d.kHz > d.cero - 5);
      // Un «suelta» de más antes de la primera pulsación (el que se manda al cargar) no es de la demo
      while (l.length && !l[0][2] && t[0]?.[2]) l.shift();
      t.forEach((x, i) => { if (l[i]?.[2] !== x[2]) faltan++; else if (x[2]) sueltos.push([x[0], l[i][0] / d.kHz]); });
      sobran += l.slice(t.length).filter(x => x[2]).length;
    }
    if (faltan || sobran || d.queda[de]) mal = 1;
    console.log(`  ${de}: ${tocan.length} órdenes · faltan ${faltan} · sobran ${sobran} · al acabar quedan ${d.queda[de]}`);
  }
  if (sueltos.length) { sueltos.sort((x, y) => x[0] - y[0]); const r = sueltos.map(([t, l]) => l - t), cero = Math.min(...r); console.log(`  retraso ${tres(r.map(x => x - cero))} ms · hueco ${tres(sueltos.slice(1).map(([t, l], i) => Math.abs(l - sueltos[i][1] - t + sueltos[i][0])))} ms, mediana / p95 / peor`); }
  console.log(`  ${(dura / 1000).toFixed(0)} s · ${d.b.huecos === null ? `huecos: no los dice; el reloj del sonido, al ${(100 * (d.b.reloj - d.a.reloj) / dura).toFixed(1)} %` : `${d.b.huecos - d.a.huecos} huecos, ${Math.round(1000 * (d.b.mudo - d.a.mudo))} ms mudos`}${d.gasto.veces ? ` · entregar: ${(100 * d.gasto.entregar / dura).toFixed(2)} % del tiempo, ${(d.gasto.entregar / d.gasto.veces).toFixed(2)} ms de media y ${d.gasto.peor.toFixed(1)} la peor; los cables de ${d.gasto.pines} pines, ${(100 * d.gasto.cables / dura).toFixed(2)} %` : ''}`);
  const nuestros = errores.filter(e => !/404/.test(e));
  if (nuestros.length) console.log(`  errores de la página: ${nuestros.length} · ${nuestros[0].slice(0, 200)}`);
  if (salida) writeFileSync(salida, JSON.stringify(d));
} catch (e) { console.error(`FALLO: ${e.stack}`); mal = 1; } finally { await cerrar(); }
process.exit(mal);
