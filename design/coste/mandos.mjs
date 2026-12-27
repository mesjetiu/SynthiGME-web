#!/usr/bin/env node
// ¿Salta el sonido al mover un mando? Mueve cada uno de golpe y arrastrando a 60 por segundo, y mira lo que le llega al altavoz.
//   [NAVEGADOR=firefox|webkit] [SOLO=eco|muelle] node design/coste/mandos.mjs [web=../../src]
// Con un seno, el escalón (segunda diferencia), como en chasquidos.mjs; del joystick, su tensión: el mayor salto entre dos muestras.
// `tarda`: del gesto a que el nivel ya va por la mitad del camino (ms), sin contar lo que añade la salida.
import { abrir } from '../tutoriales/servir.mjs';
import { celdaDe } from '../../src/assets/js/tutoriales/filas.js';

const { page, cerrar, errores } = await abrir({ web: process.argv[2] ?? '../../src' }), SOLO = process.env.SOLO ?? '';
const celda = (m, de, a) => { const c = celdaDe([m, de, a]); return [m, c.r, c.c]; };
const P = { canal: celda('audio', 'osc/1/sineSaw', 'salida/1'), aFiltro: celda('audio', 'osc/1/sineSaw', 'lp/1'), deFiltro: celda('audio', 'lp/1', 'salida/1'),
  aEco: celda('audio', 'osc/1/sineSaw', 'eco'), deEco: celda('audio', 'eco', 'salida/1'), aMuelle: celda('audio', 'osc/1/sineSaw', 'reverb'), deMuelle: celda('audio', 'reverb', 'salida/1') };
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
  const casos = {
    'nivel de un canal': [[P.canal], 'salida/1/level', 9, 5, {}],
    'nivel de un filtro': [[P.aFiltro, P.deFiltro], 'lp/1/level', 6, 3, { 'lp/1/frequency': 9 }],
    'nivel del eco': [[P.aEco, P.deEco], 'eco/level', 6, 3, { 'eco/mix': 0 }],
    'nivel del muelle': [[P.aMuelle, P.deMuelle], 'reverb/level', 6, 3, { 'reverb/mix': 0 }]
  };
  poner({ 'osc/1/frequency': 6, 'osc/1/sineLevel': 6, 'salida/1/level': 9, 'salida/1/power': true });
  const res = [];
  const mide = async (nombre, mover) => {
    const [a, b] = [1, 0], pico = (x) => Math.max(...x.slice(-4410).map(Math.abs));
    const peor = { quieto: 0, golpe: 0, arrastre: 0 }, tarda = []; let niveles;
    const escalon = (x) => { let m = 0; for (let i = 1; i < x.length - 1; i++) m = Math.max(m, Math.abs(x[i + 1] - 2 * x[i] + x[i - 1])); return m; };
    await mover(a); await espera(900); await soltar(); await espera(300); peor.quieto = escalon((await soltar())[0]);
    for (let v = 0; v < 10; v++) {
      const antes = v % 2 ? b : a, va = v % 2 ? a : b;
      await espera(60 + 7 * v); const p0 = pico((await soltar())[0].concat(Array(4410).fill(0)).slice(0, -4410));
      const t = ctx.currentTime; await mover(va); await espera(450); const [x, de] = await soltar();
      peor.golpe = Math.max(peor.golpe, escalon(x));
      const p1 = pico(x); niveles = [p0, p1]; const mitad = (p0 + p1) / 2, n = 200;       // el nivel, por tramos de casi 5 ms
      for (let i = 0; i + n < x.length; i += n) { const q = Math.max(...x.slice(i, i + n).map(Math.abs)); if (p1 > p0 ? q > mitad : q < mitad) { tarda.push(((de + i + n / 2) / ctx.sampleRate - t) * 1000); break; } }
    }
    await soltar();
    for (let v = 0; v < 90; v++) { await mover(0.5 + 0.5 * Math.cos(v / 7)); await new Promise(requestAnimationFrame); }
    await espera(300); peor.arrastre = escalon((await soltar())[0]);
    tarda.sort((x, y) => x - y);
    res.push([nombre, peor, Math.round(tarda[tarda.length >> 1]), niveles.map(z => +z.toFixed(2))]);
  };
  for (const [nombre, [pines, mando, alto, bajo, resto]] of Object.entries(casos).filter(([n]) => n.includes(SOLO))) {
    poner(resto); pines.forEach(p => pin(p)); await espera(700);
    await mide(nombre, (f) => poner({ [mando]: bajo + (alto - bajo) * f }));
    poner({ [mando]: alto }); pines.forEach(p => pin(p, false)); await espera(300);
  }
  // El joystick: su tensión, derecha a mirar
  const j = app._joystickModules?.left ?? Object.values(app._joystickModules ?? {})[0];
  const saltos = {};
  if (j) {
    j.start?.(); j.setDormant?.(false); j.setRangeX?.(10); await espera(500);
    e.masterGains[0].disconnect(graba); j.xGain.connect(graba); await espera(200);
    const salto = (x) => { let m = 0; for (let i = 1; i < x.length; i++) m = Math.max(m, Math.abs(x[i] - x[i - 1])); return m; };
    for (const [n, f] of [['joystick, el margen', v => j.setRangeX(v % 2 ? 10 : 4)], ['joystick, la palanca', v => j.setPosition(v % 2 ? 0.8 : 0.2, 0)]]) {
      j.setPosition(0.8, 0); await espera(400); await soltar(); let m = 0;
      for (let v = 0; v < 8; v++) { f(v); await espera(300 + 7 * v); m = Math.max(m, salto((await soltar())[0])); }
      saltos[n] = m;
    }
  }
  return { res, saltos, fs: ctx.sampleRate, salida: ctx.outputLatency };
}, [P, SOLO]);
const pc = (x) => (100 * x).toFixed(2).padStart(6);
for (const [n, p, t, v] of r.res) console.log(`${n.padEnd(24)} quieto ${pc(p.quieto)} %   de golpe ${pc(p.golpe)} %   arrastrando ${pc(p.arrastre)} %   tarda ${t} ms   (nivel ${v.join(' → ')})`);
for (const [n, s] of Object.entries(r.saltos)) console.log(`${n.padEnd(24)} salto ${s.toFixed(5)}`);
if (errores.length) console.log('errores:', [...new Set(errores)].join(' | ').slice(0, 400));
await cerrar(); process.exit(0);
