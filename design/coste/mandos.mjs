#!/usr/bin/env node
// ¿Salta el sonido al mover un mando? Mueve cada uno de golpe y arrastrando a 60 por segundo, y mira lo que le llega al altavoz.
//   [NAVEGADOR=firefox|webkit] [SOLO=eco,muelle,tensiones,worklet] node design/coste/mandos.mjs [web=../../src]
// Con un seno, el escalón (segunda diferencia), como en chasquidos.mjs; del joystick, su tensión: el mayor salto entre dos muestras.
// De la altura, `tarda` es hasta quedarse a menos de 17 cents (1 %) de la nota, subiendo y bajando una octava y media.
// `tarda`: del gesto a que el nivel ya va por la mitad del camino (ms), sin contar lo que añade la salida. `llega`: a que no se aparta ya más de un 2 % del camino.
import { abrir } from '../tutoriales/servir.mjs';
import { celdaDe } from '../../src/assets/js/tutoriales/filas.js';

const { page, cerrar, errores } = await abrir({ web: process.argv[2] ?? '../../src' }), SOLO = (process.env.SOLO ?? '').split(',');
const celda = (m, de, a) => { const c = celdaDe([m, de, a]); return [m, c.r, c.c]; };
const P = { canal: celda('audio', 'osc/1/sineSaw', 'salida/1'), aFiltro: celda('audio', 'osc/1/sineSaw', 'lp/1'), deFiltro: celda('audio', 'lp/1', 'salida/1'),
  aEco: celda('audio', 'osc/1/sineSaw', 'eco'), deEco: celda('audio', 'eco', 'salida/1'), aMuelle: celda('audio', 'osc/1/sineSaw', 'reverb'), deMuelle: celda('audio', 'reverb', 'salida/1'),
  aEnv: celda('audio', 'osc/1/sineSaw', 'env/1'), deEnv: celda('audio', 'env/1', 'salida/1'), aSeguidor: celda('audio', 'osc/1/sineSaw', 'seguidor/1') };
const r = await page.evaluate(async ([P, SOLO]) => {
  const app = window._synthApp, e = app.engine, espera = (ms) => new Promise(s => setTimeout(s, ms));
  const mandos = (await import('./assets/js/sala/mandos.js')).mandosDe(app);
  await app.ensureAudio(); await e.audioCtx.resume(); await e.ensureWorkletReady();
  const ctx = e.audioCtx;
  const codigo = `registerProcessor('__graba', class extends AudioWorkletProcessor { constructor() { super(); this.x = []; this.port.onmessage = () => { this.port.postMessage([this.x, this.de]); this.x = []; this.de = undefined; }; }
    process([[x]]) { this.de ??= currentFrame; this.x.push(...(x ?? new Float32Array(128))); return true; } })`;
  await ctx.audioWorklet.addModule(`data:text/javascript,${encodeURIComponent(codigo)}`);
  const graba = new AudioWorkletNode(ctx, '__graba', { numberOfOutputs: 0, channelCount: 1, channelCountMode: 'explicit' });
  e.masterGains[0].connect(graba);
  const soltar = () => new Promise(s => { graba.port.onmessage = (m) => s(m.data); graba.port.postMessage(0); });
  const poner = (o) => { for (const [k, v] of Object.entries(o)) { if (!mandos.get(k)) throw new Error(`no hay ${k}: ${[...mandos.keys()].filter(x => x.startsWith(k.split('/')[0])).join(' ')}`); mandos.get(k).poner(v); } };
  const pin = ([m, f, c], si = true) => app[m === 'audio' ? 'largeMatrixAudio' : 'largeMatrixControl'].ponerPin(f, c, si ? 'GREY' : null);
  const panelRouting = await import('./assets/js/panelRouting.js');
  const { setRoutingRowGains } = await import('./assets/js/audioSetup.js'), { RecordingEngine } = await import('./assets/js/core/recordingEngine.js');
  const casos = {
    'altura': [[P.canal], 'osc/1/frequency', 7, 6, {}],
    'nivel del seno': [[P.canal], 'osc/1/sineLevel', 1, 0.5, {}],
    'simetría del seno': [[P.canal], 'osc/1/sineSymmetry', 0.8, 0.5, {}],
    'nivel de un canal': [[P.canal], 'salida/1/level', 9, 5, {}],
    'filtro de una salida': [[P.canal], 'salida/1/filter', 5, -5, {}],
    'pan de una salida': [[P.canal], 'salida/1/pan', 1, -1, {}],
    'corte de un filtro': [[P.aFiltro, P.deFiltro], 'lp/1/frequency', 9, 5, { 'lp/1/level': 6 }],
    'respuesta de un filtro': [[P.aFiltro, P.deFiltro], 'lp/1/response', 5, 0, { 'lp/1/frequency': 6, 'lp/1/level': 6 }],
    'nivel de un filtro': [[P.aFiltro, P.deFiltro], 'lp/1/level', 6, 3, { 'lp/1/frequency': 9 }],
    'nivel del eco': [[P.aEco, P.deEco], 'eco/level', 6, 3, { 'eco/mix': 0 }],
    'retardo del eco': [[P.aEco, P.deEco], 'eco/delay', 6, 4, { 'eco/mix': 8, 'eco/level': 5 }],
    'mezcla del eco': [[P.aEco, P.deEco], 'eco/mix', 8, 2, { 'eco/level': 5 }],
    'realimentación del eco': [[P.aEco, P.deEco], 'eco/feedback', 5, 1, { 'eco/mix': 8, 'eco/level': 5 }],
    'señal de una envolvente': [[P.aEnv, P.deEnv], 'env/1/signalLevel', 7, 4, {}],
    'nivel del muelle': [[P.aMuelle, P.deMuelle], 'reverb/level', 6, 3, { 'reverb/mix': 0 }]
  };
  poner({ 'osc/1/frequency': 6, 'osc/1/sineLevel': 1, 'salida/1/level': 9, 'salida/1/power': true });
  const env = app._envelopeShaperModules[0], abrirEnv = () => { env.start?.(); env.setDormant?.(false); env.setMode(2); poner({ 'env/1/sustain': 10, 'env/1/attack': 0 }); env.setGate(true); };
  const res = [];
  /** Muestra en la que la nota deja de moverse: la última vuelta de la onda a más de un 1 % de la final. */
  const quieta = (x) => {
    const cruces = []; for (let i = 1; i < x.length; i++) if (x[i - 1] < 0 && x[i] >= 0) cruces.push(i - x[i] / (x[i] - x[i - 1]));
    const vueltas = cruces.slice(1).map((c, i) => c - cruces[i]), fin = (cruces.at(-1) - cruces.at(-21)) / 20;
    const i = vueltas.findLastIndex(v => Math.abs(v / fin - 1) > 0.01); return i < 0 ? 0 : cruces[i + 1];
  };
  const mide = async (nombre, mover) => {
    const [a, b] = [1, 0], pico = (x) => Math.max(...x.slice(-4410).map(Math.abs));
    const peor = { quieto: 0, golpe: 0, arrastre: 0 }, tarda = [], llega = []; let niveles;
    const escalon = (x) => { let m = 0; for (let i = 1; i < x.length - 1; i++) m = Math.max(m, Math.abs(x[i + 1] - 2 * x[i] + x[i - 1])); return m; };
    await mover(a); await espera(900); await soltar(); await espera(300); peor.quieto = escalon((await soltar())[0]);
    for (let v = 0; v < 10; v++) {
      const antes = v % 2 ? b : a, va = v % 2 ? a : b;
      await espera(60 + 7 * v); const p0 = pico((await soltar())[0].concat(Array(4410).fill(0)).slice(0, -4410));
      const t = ctx.currentTime; await mover(va); await espera(nombre === 'altura' ? 450 : 1300); const [x, de] = await soltar();
      peor.golpe = Math.max(peor.golpe, escalon(x));
      if (nombre === 'altura') { tarda.push([v % 2, ((de + quieta(x)) / ctx.sampleRate - t) * 1000]); niveles = [0, 0]; continue; }
      const p1 = pico(x); niveles = [p0, p1]; const mitad = (p0 + p1) / 2, n = 200;       // el nivel, por tramos de casi 5 ms
      for (let i = x.length - n; i >= 0; i -= n) { const q = Math.max(...x.slice(i, i + n).map(Math.abs)); if (Math.abs(q - p1) > 0.02 * Math.abs(p1 - p0)) { llega.push(((de + i + n) / ctx.sampleRate - t) * 1000); break; } }
      for (let i = 0; i + n < x.length; i += n) { const q = Math.max(...x.slice(i, i + n).map(Math.abs)); if (p1 > p0 ? q > mitad : q < mitad) { tarda.push(((de + i + n / 2) / ctx.sampleRate - t) * 1000); break; } }
    }
    await soltar();
    for (let v = 0; v < 90; v++) { await mover(0.5 + 0.5 * Math.cos(v / 7)); await new Promise(requestAnimationFrame); }
    await espera(300); peor.arrastre = escalon((await soltar())[0]);
    const medio = (l) => Math.round(l.sort((x, y) => x - y)[l.length >> 1]);
    if (nombre === 'altura') { res.push([nombre, peor, [1, 0].map(s => medio(tarda.filter(([q]) => q === s).map(([, ms]) => ms))).join(' / '), ['subiendo', 'bajando']]); return; }
    res.push([nombre, peor, `${medio(tarda)}, llega ${medio(llega)}`, niveles.map(z => +z.toFixed(2))]);
  };
  for (const [nombre, [pines, mando, alto, bajo, resto]] of Object.entries(casos).filter(([n]) => SOLO.some(s => n.includes(s)))) {
    const antes = [mando, ...Object.keys(resto)].map(k => [k, mandos.get(k).leer()]);
    poner(resto); pines.forEach(p => pin(p)); if (mando.startsWith('env/')) abrirEnv(); await espera(700);
    await mide(nombre, (f) => poner({ [mando]: bajo + (alto - bajo) * f }));
    poner(Object.fromEntries(antes)); pines.forEach(p => pin(p, false)); await espera(300);
  }
  // Lo que mueve una ganancia: con una tensión fija de 1 entrando en ella, el mayor salto entre dos muestras
  const j = app._joystickModules?.left ?? Object.values(app._joystickModules ?? {})[0];
  const saltos = {};
  const salto = (x) => { let m = 0; for (let i = 1; i < x.length; i++) m = Math.max(m, Math.abs(x[i] - x[i - 1])); return m; };
  const uno = new ConstantSourceNode(ctx, { offset: 1 }); uno.start();
  const mirar = async (nombre, nodo, f, veces = 8) => {       // f(v), con v par e impar
    nodo.connect(graba); f(0); await espera(700); f(1); await espera(700); await soltar(); let m = 0; const niveles = [];
    for (let v = 0; v < veces; v++) { f(v); await espera(400 + 7 * v); const [x] = await soltar(); m = Math.max(m, salto(x)); niveles[v % 2] = x.at(-1); }
    nodo.disconnect(graba); saltos[nombre] = [m, niveles.map(z => +z.toFixed(2)).join(' ↔ ')];
  };
  if (SOLO.some(s => 'en su worklet'.includes(s))) {   // los que dan una tensión
    e.masterGains[0].disconnect(graba);
    abrirEnv(); await mirar('envolvente, su nivel', env.envGain, v => poner({ 'env/1/envelopeLevel': v % 2 ? 4 : 1 }));
    const seg = app._envelopeFollowerModules[0]; pin(P.aSeguidor); await espera(300);
    await mirar('seguidor, el nivel', seg.outputGain, v => poner({ 'seguidor/1/level': v % 2 ? 8 : 2 })); pin(P.aSeguidor, false);
    e.masterGains[0].connect(graba);
  }
  if (SOLO.some(s => 'tensiones'.includes(s) || s.includes('joystick'))) {
    e.masterGains[0].disconnect(graba);
    if (j) {
      j.start?.(); j.setDormant?.(false); j.setRangeX?.(10); j.setPosition(0.8, 0); await espera(500);
      await mirar('joystick, el margen', j.xGain, v => j.setRangeX(v % 2 ? 10 : 4));
      j.setRangeX(10); await mirar('joystick, la palanca', j.xGain, v => j.setPosition(v % 2 ? 0.8 : 0.2, 0));
      j.xGain.connect(graba); await espera(200); await soltar();
      for (let v = 0; v < 240; v++) { j.setPosition(Math.cos(v / 7), Math.sin(v / 7)); await new Promise(requestAnimationFrame); }
      await espera(200); const x = (await soltar())[0]; j.xGain.disconnect(graba);
      saltos['joystick, arrastrando'] = [salto(x), `de ${x.reduce((a, b) => Math.min(a, b)).toFixed(2)} a ${x.reduce((a, b) => Math.max(a, b)).toFixed(2)}`];
      const t = []; j.setPosition(0.2, 0); j.xGain.connect(graba); await espera(500);
      for (let v = 0; v < 10; v++) { await soltar(); const va = v % 2 ? 0.2 : 0.8, t0 = ctx.currentTime; j.setPosition(va, 0); await espera(200 + 7 * v); const [y, de] = await soltar(); const i = y.findIndex(z => v % 2 ? z < 1 : z > 1); t.push(((de + i) / ctx.sampleRate - t0) * 1000); }
      j.xGain.disconnect(graba); t.sort((p, q) => p - q); saltos['joystick, la palanca'][1] += `, tarda ${t[5].toFixed(0)} ms`;
      j.setPosition(0.8, 0); await mirar('joystick, dormir y despertar', j.xGain, v => j.setDormant(v % 2 === 0)); j.setDormant(false);
    }
    const ganancia = () => { const g = new GainNode(ctx, { gain: 0 }); uno.connect(g); return g; };
    const fila = ganancia(); await mirar('entradas, una fila', fila, v => setRoutingRowGains(ctx, [fila], [v % 2]));
    const antes = app._inputRoutingGains, sis = ganancia(); app._inputRoutingGains = [[sis]];
    await mirar('entradas, la del sistema', sis, v => app._applyInputRouting(0, [v % 2])); app._inputRoutingGains = antes;
    const graba1 = ganancia(), falsa = Object.assign(Object.create(RecordingEngine.prototype), { engine: e, trackCount: 1, _routingMatrix: [[0]], _outputGains: [[graba1]], _saveRoutingMatrix() {} });
    await mirar('grabación, una pista', graba1, v => falsa.setRouting(0, 0, v % 2));
    const pinG = ganancia(), dePega = (v) => ({ engine: e, _panel3Routing: { connections: { '0:0': { gain: pinG, pinColor: v % 2 ? 'GREY' : 'RED' } }, destMap: new Map() } });
    await mirar('pines, la tolerancia', pinG, v => { try { panelRouting.refrescarGananciaDePines(dePega(v)); } catch (x) { if (!/scope|osc/i.test(x.stack)) throw x; } });
    const { setEncendido } = await import('./assets/js/utils/corriente.js'), mg = e.masterGains, llave = ganancia();
    if (setEncendido) { e.masterGains = [llave]; await mirar('la llave, apagar y encender', llave, v => { setEncendido(v % 2 === 1); e.seguirLaLlave(); }, 4); e.masterGains = mg; setEncendido(true); }
  }
  return { res, saltos, fs: ctx.sampleRate, salida: ctx.outputLatency };
}, [P, SOLO]);
const pc = (x) => (100 * x).toFixed(2).padStart(6);
for (const [n, p, t, v] of r.res) console.log(`${n.padEnd(24)} quieto ${pc(p.quieto)} %   de golpe ${pc(p.golpe)} %   arrastrando ${pc(p.arrastre)} %   tarda ${t} ms   (nivel ${v.join(' → ')})`);
for (const [n, [s, v]] of Object.entries(r.saltos)) console.log(`${n.padEnd(30)} salto ${s.toFixed(5)}   (${v})`);
if (errores.length) console.log('errores:', [...new Set(errores)].join(' | ').slice(0, 400));
await cerrar(); process.exit(0);
