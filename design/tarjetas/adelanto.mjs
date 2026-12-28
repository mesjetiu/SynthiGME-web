#!/usr/bin/env node
// Con cuánto adelanto hay que pedir una rampa en Firefox para que no salte (`adelanto()`, en core/engine.js), en el ordenador que sea.
//   ssh -N -L 9334:127.0.0.1:9334 -R 8791:127.0.0.1:8791 <ordenador>       (allí, abrir.ps1 firefox 9334 [salida])
//   [VECES=60] [TAREAS=0,30] [ADELANTOS=0,10,20,30,40,50] [PUERTO=9334] [MIO=8791] node design/tarjetas/adelanto.mjs            → una página mínima, servida desde aquí
//   WEB=https://…/ [VECES=20] [QUE=palanca,filtro] node design/tarjetas/adelanto.mjs                      → el Synthi: la palanca del joystick y un filtro
// No suena nada: el grabador no tiene salida. Tres cosas:
//   - la vuelta: cada cuánto avanza el hilo del sonido, cada cuánto salta `currentTime` y cuánto va por detrás (con memoria compartida);
//   - lo que tarda en llegar una rampa pedida para `currentTime`: es el adelanto que habría hecho falta esa vez;
//   - el mayor salto con cada adelanto, en % del recorrido (una rampa bien hecha, 0,07). Con el hilo principal libre y con tareas de 30 ms seguidas.
import { createServer } from 'node:http';
import { manejar } from './navegador.mjs';

const { WEB, VECES = WEB ? 20 : 60, PUERTO = 9334, MIO = 8791, ADELANTOS = '0,10,20,30,40,50', TAREAS = '0,30', CUAL = 'firefox', QUE = 'palanca,filtro' } = process.env;
const adelantos = ADELANTOS.split(',').map(Number);
const cifra = (x, n = 1) => x.toFixed(n).replace('.', ',');
const resumen = (a) => { if (!a.length) return 'nada'; const o = [...a].sort((x, y) => x - y), q = (p) => o[Math.min(o.length - 1, Math.floor(p * o.length))]; return `mediana ${cifra(q(0.5))}, 95 % ${cifra(q(0.95))}, mayor ${cifra(o.at(-1))}`; };

/** La página mínima: una tensión fija de 1, una ganancia y un grabador. */
async function montar() {
  const ctx = window.ctx = new AudioContext(), espera = (ms) => new Promise(s => setTimeout(s, ms));
  const memoria = globalThis.crossOriginIsolated ? new SharedArrayBuffer(8) : null;
  const codigo = `registerProcessor('graba', class extends AudioWorkletProcessor {
    constructor({ processorOptions: { m } }) { super(); this.m = m && new Int32Array(m); this.x = []; this.port.onmessage = () => { this.port.postMessage([this.x, this.de]); this.x = []; this.de = undefined; }; }
    process([[x]]) { this.de ??= currentFrame; for (const v of x ?? new Float32Array(128)) this.x.push(v); if (this.m) Atomics.store(this.m, 0, currentFrame + 128); return true; } })`;
  await ctx.audioWorklet.addModule(URL.createObjectURL(new Blob([codigo], { type: 'text/javascript' })));
  const graba = new AudioWorkletNode(ctx, 'graba', { numberOfOutputs: 0, channelCount: 1, channelCountMode: 'explicit', processorOptions: { m: memoria } });
  const uno = new ConstantSourceNode(ctx, { offset: 1 }), g = new GainNode(ctx, { gain: 0 });
  uno.connect(g).connect(graba); uno.start(); await ctx.resume(); await espera(1500);
  const canal = new MessageChannel(), turno = () => new Promise(s => { canal.port1.onmessage = s; canal.port2.postMessage(0); });
  Object.assign(window, { espera, turno, uno, g, graba, reloj: memoria && new Int32Array(memoria), soltar: () => new Promise(s => { graba.port.onmessage = (m) => s(m.data); graba.port.postMessage(0); }) });
  return { fs: ctx.sampleRate, base: ctx.baseLatency * 1000, salida: ctx.outputLatency * 1000, canales: ctx.destination.maxChannelCount, aislada: !!memoria };
}

/** Cada cuánto avanza el sonido (parando la página para mirarlo de seguido), y cada cuánto lo hace `currentTime`, con lo que va por detrás. */
async function vuelta() {
  const fs = ctx.sampleRate, ms = (n) => n / fs * 1000, hilo = [], bloque = [];
  await soltar();
  for (let t0 = performance.now(), antes = Atomics.load(reloj, 0), t = 0, ta; (t = performance.now()) - t0 < 3000;) {
    const f = Atomics.load(reloj, 0);
    if (f === antes) continue;
    // Los bloques de 128 de una misma vuelta salen casi juntos: vuelta nueva si han pasado más de 2 ms sin ninguno
    if (ta === undefined || t - ta > 2) { hilo.push(t); bloque.push(f); }
    ta = t; antes = f;
  }
  await espera(300);
  const cada = [], salto = [], detras = [];
  for (let t0 = performance.now(), v = ctx.currentTime, tv = t0, t; (t = performance.now()) - t0 < 6000; await turno()) {
    const c = ctx.currentTime;
    detras.push(ms(Atomics.load(reloj, 0)) - c * 1000);
    if (c !== v) { cada.push(t - tv); salto.push((c - v) * 1000); v = c; tv = t; }
  }
  const dif = (a) => a.slice(1).map((x, i) => x - a[i]);
  return { hilo: dif(hilo), avanza: dif(bloque).map(ms), cada: cada.slice(1), salto: salto.slice(1), detras };
}

/** Pide rampas de 0 a 1 y de 1 a 0 (tau de 30 ms), y da el mayor salto de cada una y lo que tarda en llegar. */
async function rampas([adelanto, tarea, veces]) {
  const fs = ctx.sampleRate, saltos = [], tardan = [];
  const ocupar = (t) => { for (const t0 = performance.now(); performance.now() - t0 < t;); };
  let seguir = true;
  // Tareas seguidas, y el gesto dentro de una: a mitad, como el que llega cuando se estaba pintando
  let gesto = null;
  const carga = tarea && (async () => { while (seguir) { ocupar(tarea / 2); gesto?.(); gesto = null; ocupar(tarea / 2); await turno(); } })();
  for (let v = 0; v < veces; v++) {
    await espera(250 + (v * 7.3) % 23); await soltar(); await espera(30);
    let c;
    const pedir = () => { c = ctx.currentTime; g.gain.setTargetAtTime(v % 2 ? 0 : 1, c + adelanto / 1000, 0.03); };
    if (tarea) await new Promise(s => { gesto = () => { pedir(); s(); }; }); else pedir();
    await espera(300);
    const [x, de] = await soltar();
    let m = 0, i = 1; for (let k = 1; k < x.length; k++) m = Math.max(m, Math.abs(x[k] - x[k - 1]));
    while (i < x.length && Math.abs(x[i] - x[0]) < 1e-3) i++;
    saltos.push(100 * m); tardan.push(((de + i) / fs - c) * 1000);
  }
  seguir = false; await carga;
  g.gain.setTargetAtTime(0, ctx.currentTime + 0.1, 0.01); await espera(400);
  return { saltos, tardan };
}

/**
 * El Synthi, mudo: un seno puesto a la entrada del filtro 1, y la palanca izquierda. Cada rampa que pida se apunta también en una sonda, que dice cuánto tarda en llegar
 * (el número de orden, pedido para `currentTime`, aparece en la primera muestra a la que llega), y `quitar` le resta segundos al adelanto que lleva.
 */
async function montarSynthi(P) {
  const app = window._synthApp, e = app.engine, espera = (ms) => new Promise(s => setTimeout(s, ms));
  await app.ensureAudio(); await e.audioCtx.resume(); await e.ensureWorkletReady();
  e.masterBaseGain = 0; for (const m of e.masterGains) m.gain.value = 0;
  const ctx = window.ctx = e.audioCtx;
  const codigo = `registerProcessor('__graba', class extends AudioWorkletProcessor { constructor() { super(); this.x = []; this.port.onmessage = () => { this.port.postMessage(this.x); this.x = []; }; }
    process([[x]]) { for (const v of x ?? new Float32Array(128)) this.x.push(v); return true; } });
    registerProcessor('__sonda', class extends AudioWorkletProcessor { constructor() { super(); this.v = 0; this.x = []; this.port.onmessage = () => { this.port.postMessage(this.x); this.x = []; }; }
    process([[x]]) { if (x) for (let i = 0; i < 128; i++) if (x[i] !== this.v) { this.v = x[i]; this.x.push([this.v, currentFrame + i]); } return true; } })`;
  await ctx.audioWorklet.addModule(`data:text/javascript,${encodeURIComponent(codigo)}`);
  const nodo = (n) => new AudioWorkletNode(ctx, n, { numberOfOutputs: 0, channelCount: 1, channelCountMode: 'explicit' });
  const pedir = (w) => new Promise(s => { w.port.onmessage = (m) => s(m.data); w.port.postMessage(0); });
  const graba = nodo('__graba'), sonda = nodo('__sonda'), uno = new ConstantSourceNode(ctx, { offset: 1 }), orden = new GainNode(ctx, { gain: 0 });
  uno.connect(orden).connect(sonda); uno.start();
  const de = AudioParam.prototype.setTargetAtTime; let k = 0, pedidas = [];
  window.quitar = 0;
  AudioParam.prototype.setTargetAtTime = function (v, t, r) {
    const c = ctx.currentTime;
    if (++k && pedidas.at(-1)?.[1] !== c) { pedidas.push([k, c]); orden.gain.setValueAtTime(k, c); }      // una por tarea basta
    return de.call(this, v, Math.max(0, t - window.quitar), r);
  };
  const tardan = async () => {
    await espera(250); const x = await pedir(sonda), p = pedidas; pedidas = [];
    return p.map(([n, c]) => { const l = x.find(([v]) => v >= n); return l && (l[1] / ctx.sampleRate - c) * 1000; }).filter(z => z !== undefined);
  };
  const j = app._joystickModules.left, f = app._panel1FilterModules.flp1, nivel = app._panel1FilterUIs['flp1-module'].knobs.level;
  for (const [r, c] of P) app.largeMatrixAudio.ponerPin(r, c, 'GREY');
  j.start?.(); j.setDormant(false); j.setDormant = () => {};          // sin pines, la volverían a dormir
  j.setRangeX(10); f.setFrequency(9); f.setLevel(6); await espera(1500);
  const seno = new OscillatorNode(ctx, { frequency: 220 }), flojo = new GainNode(ctx, { gain: 0.3 }); seno.connect(flojo).connect(f.getOutputNode()); seno.start();
  Object.assign(window, { espera, graba, tardan, soltar: () => pedir(graba), j, f, nivel });
  await tardan();
  return { firefox: !!window.__synthIsFirefox, fs: ctx.sampleRate, salida: ctx.outputLatency * 1000, canales: ctx.destination.channelCount, filtro: !f._isDormant };
}

/** Una tanda de gestos sobre `que`, con el adelanto que se diga: lo que tarda cada rampa en llegar y el mayor salto. */
async function gestosSynthi([que, como, adelanto, veces]) {
  window.quitar = 0.05 - adelanto / 1000;
  const palanca = que === 'palanca', sale = palanca ? j.xGain : f.getOutputNode();
  const mover = palanca ? (v) => j.setPosition(2 * v - 1, 1 - 2 * v) : (v) => nivel.setValue(0.3 + 0.3 * v);
  const salto = (x) => {            // de la palanca, la tensión (de -2 a 2: en % del recorrido); del filtro, un seno: la segunda diferencia, en % del pico
    let m = 0, p = 0; for (let i = 1; i < x.length - 1; i++) { p = Math.max(p, Math.abs(x[i])); m = Math.max(m, palanca ? Math.abs(x[i] - x[i - 1]) / 4 : Math.abs(x[i + 1] - 2 * x[i] + x[i - 1])); }
    return 100 * m / (palanca ? 1 : p || 1);
  };
  sale.connect(graba); mover(1); await espera(700); await soltar(); await tardan();
  const saltos = [], frenos = [];
  if (como === 'quieto') await espera(600);
  if (como === 'de golpe') for (let v = 0; v < veces; v++) { mover(v % 2); await espera(330 + (v * 7.3) % 23); saltos.push(salto(await soltar())); }
  if (como === 'arrastrando') for (let v = 0, t = performance.now(); v < 12 * veces; v++) { mover(0.5 + 0.5 * Math.cos(v / 7)); await new Promise(requestAnimationFrame); frenos.push(performance.now() - t); t = performance.now(); }
  await espera(300); const resto = await soltar(); if (resto.length > 3) saltos.push(salto(resto));
  sale.disconnect(graba);
  return { saltos, tardan: await tardan(), frenos };
}

async function sirve() {
  const s = createServer((_, r) => { r.writeHead(200, { 'content-type': 'text/html', 'Cross-Origin-Opener-Policy': 'same-origin', 'Cross-Origin-Embedder-Policy': 'require-corp' }); r.end('<!doctype html><title>adelanto</title><button style="font-size:40px">Empezar</button>'); });
  await new Promise(r => s.listen(MIO, '127.0.0.1', r)); return s;
}

if (!WEB) {
  const s = await sirve(), n = await manejar(CUAL, PUERTO);
  await n.ir(`http://127.0.0.1:${MIO}/`); await n.clic('button');
  console.log(n.version, JSON.stringify(await n.evaluar(montar)));
  const v = await n.evaluar(vuelta);
  console.log(`el hilo del sonido: una vuelta cada (ms) ${resumen(v.hilo)}; en cada una avanza ${resumen(v.avanza)}`);
  console.log(`currentTime: salta cada (ms) ${resumen(v.cada)}; de ${resumen(v.salto)}; va por detrás ${resumen(v.detras)}`);
  for (const tarea of TAREAS.split(',').map(Number)) for (const a of adelantos) {
    const { saltos, tardan } = await n.evaluar(rampas, [a, tarea, +VECES]);
    console.log(`${(tarea ? `tareas de ${tarea}` : 'tranquila').padEnd(12)}  adelanto ${String(a).padStart(2)}: mayor salto ${cifra(Math.max(...saltos), 2)} %, saltan ${saltos.filter(x => x > 0.2).length} de ${saltos.length}${a ? '' : `; llega (ms) ${resumen(tardan)}`}`);
  }
  await n.cerrar(); s.close();
} else {
  const { celdaDe } = await import('../../src/assets/js/tutoriales/filas.js');
  const P = [['osc/1/sineSaw', 'lp/1'], ['lp/1', 'salida/1']].map(([de, a]) => { const c = celdaDe(['audio', de, a]); return [c.r, c.c]; });
  const n = await manejar(CUAL, PUERTO);
  await n.ir(WEB); await n.hasta(() => !!window._synthApp?.engine, null, 120000); await n.espera(8000); await n.punto(5, 5);
  console.log(n.version, JSON.stringify(await n.evaluar(montarSynthi, P)));
  const dice = (r) => `${r.saltos.length ? `mayor salto ${cifra(Math.max(...r.saltos), 2)} %` : ''}; llegan (ms) ${resumen(r.tardan)}; de ${r.tardan.length}, tarde ${adelantos.map(a => `${r.tardan.filter(t => t > a + 0.5).length} con ${a}`).join(', ')}`;
  for (const que of QUE.split(',')) {
    console.log(`${que}, quieto: mayor salto ${cifra(Math.max(...(await n.evaluar(gestosSynthi, [que, 'quieto', 50, 0])).saltos), 2)} %`);
    for (const como of ['de golpe', 'arrastrando']) for (const a of adelantos) {
      const r = await n.evaluar(gestosSynthi, [que, como, a, +VECES]);
      console.log(`${que}, ${como}, adelanto ${a}: ${dice(r)}${r.frenos.length ? `; fotograma (ms) ${resumen(r.frenos)}` : ''}`);
    }
  }
  if (n.errores.length) console.log('errores:', [...new Set(n.errores)].join(' | ').slice(0, 400));
  await n.cerrar();
}
process.exit(0);
