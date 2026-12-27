#!/usr/bin/env node
// ¿Chasquea un reparto (canal a altavoz, bus de panorama, envío) al subir de cero y al volver? ¿Y lo que hay detrás sigue en marcha con todo a cero?
//   [NAVEGADOR=firefox|webkit] node design/coste/reparto.mjs [web=../../src]
// Mete una tensión fija en la fuente y otra, que no se toca, en el mismo altavoz, y mira el mayor salto entre dos muestras de lo que sale. Una rampa de 0,03 s, a 44,1 kHz, da 0,00076 por muestra; un bloque perdido, 0,09.
import { abrir } from '../tutoriales/servir.mjs';

const [web = '../../src'] = process.argv.slice(2);
const { page, cerrar, errores } = await abrir({ web });
const r = await page.evaluate(async () => {
  const app = window._synthApp, e = app.engine, espera = (ms) => new Promise(s => setTimeout(s, ms));
  await app.ensureAudio(); await e.audioCtx.resume(); await e.ensureWorkletReady();
  const ctx = e.audioCtx;
  const codigo = `registerProcessor('__salto', class extends AudioWorkletProcessor { constructor() { super(); this.va = null; this.s = this.sd = this.min = 0; this.max = -9;
      this.port.onmessage = () => { this.port.postMessage([this.s, this.sd, this.min, this.max]); this.s = this.sd = 0; this.min = 9; this.max = -9; }; }
    process([[x]]) { if (!x) x = new Float32Array(128); for (const v of x) { if (this.va !== null) { const d = v - this.va; this.s = Math.max(this.s, Math.abs(d)); this.sd = Math.max(this.sd, Math.abs(d - (this.d ?? d))); this.d = d; } this.va = v; this.min = Math.min(this.min, v); this.max = Math.max(this.max, v); } return true; } });
    registerProcessor('__cuenta', class extends AudioWorkletProcessor { constructor() { super(); this.n = 0; this.port.onmessage = () => { this.port.postMessage(this.n); this.n = 0; }; } process(_, [[y]]) { this.n++; y.fill(0.5); return true; } })`;
  await ctx.audioWorklet.addModule(`data:text/javascript,${encodeURIComponent(codigo)}`);
  const pide = (n) => new Promise(s => { n.port.onmessage = (m) => s(m.data); n.port.postMessage(0); });
  const fija = (nodo, v) => { const c = ctx.createConstantSource(); c.offset.value = v; c.connect(nodo); c.start(); return c; };
  const canales = e.masterGains.length, uno = (ch, v) => Array.from({ length: canales }, (_, i) => (i === ch ? v : 0));
  const todoACero = () => { for (let b = 0; b < 8; b++) e.setOutputRouting(b, uno(0, 0)); for (let f = 0; f < 4; f++) e.setStereoBusRouting(f, uno(0, 0)); for (let s = 0; s < 4; s++) e.setTreatmentSendRouting(s, uno(0, 0)); };
  todoACero(); e.outputBuses[2].setDormant?.(false); await espera(1200);
  // Otro sonido, siempre puesto en el mismo altavoz
  const otro = ctx.createGain(); fija(otro, 0.25); otro.connect(e.masterGains[1]);
  const mira = new AudioWorkletNode(ctx, '__salto', { numberOfOutputs: 0, channelCount: 1, channelCountMode: 'explicit' });
  e.masterGains[1].connect(mira);
  const fuentes = {
    canal: [e.outputBuses[2].outputNode, (v) => e.setOutputRouting(2, uno(1, v))],
    panorama: [e.stereoBuses.B.sumaL, (v) => e.setStereoBusRouting(2, uno(1, v))],
    envío: [e.treatmentSendOutputs[1].input, (v) => e.setTreatmentSendRouting(1, uno(1, v))]
  };
  const r = { fs: ctx.sampleRate, estado: ctx.state };
  for (const [cual, [nodo, poner]] of Object.entries(fuentes)) {
    const c = fija(nodo, 0.5);
    await espera(400); await pide(mira); await espera(300);
    const quieto = await pide(mira);
    // De cero a uno y vuelta: despacio (da tiempo a separarse) y deprisa (a medias)
    for (const pausas of [[900, 900], [700, 1100], [120, 60], [40, 90], [450, 520], [900, 900], [333, 505], [900, 900]]) { poner(1); await espera(pausas[0]); poner(0); await espera(pausas[1]); }
    await espera(700);
    const [s, , min, max] = await pide(mira);
    await espera(300);
    const acaba = await pide(mira);
    r[cual] = { salto: +s.toFixed(5), de: +min.toFixed(3), a: +max.toFixed(3), acabaEn: +acaba[3].toFixed(5), quieto: +quieto[0].toFixed(6) };
    c.stop();
  }
  // En marcha con todo a cero, y el visor de lo que pasa por cada enchufe
  todoACero(); await espera(1200);
  const vivos = {};
  for (const [cual, nodo, antes] of [['canal', (e.outputBuses[4].input ?? e.outputBuses[4].channelNode), () => e.outputBuses[4].setDormant?.(false)], ['envío', app._treatmentSendModules?.[0] && (app._treatmentSendModules[0].start(), app._treatmentSendModules[0].getInputNode()), () => { app._treatmentSendModules[0].setDormant?.(false); app._treatmentSendModules[0].setLevel(10); }]]) {
    antes();
    const n = new AudioWorkletNode(ctx, '__cuenta', { numberOfInputs: 0 }); n.connect(nodo);
    await espera(300); await pide(n); const t = ctx.currentTime; await espera(1000);
    vivos[cual] = +(await pide(n) * 128 / ctx.sampleRate / (ctx.currentTime - t)).toFixed(2);
  }
  r.enMarcha = vivos;
  // Y al revés, para saber que la cuenta vale: un envío sin nada enchufado sí se aparta (antes no: daba 1)
  { app._treatmentSendModules[0].setDormant(true); await espera(900); const n = new AudioWorkletNode(ctx, '__cuenta', { numberOfInputs: 0 }); n.connect(app._treatmentSendModules[0].getInputNode());
    await espera(300); await pide(n); const t = ctx.currentTime; await espera(1000); vivos['envío sin uso'] = +(await pide(n) * 128 / ctx.sampleRate / (ctx.currentTime - t)).toFixed(2); app._treatmentSendModules[0].setDormant(false); }
  const visor = (nodo) => { const a = ctx.createAnalyser(); nodo.connect(a); return a; };
  fija(e.outputBuses[2].outputNode, 0.5);
  const vis = { canal: visor(e.outputBuses[2].outputNode), envío: visor(e.treatmentSendOutputs[0].input) };
  await espera(500);
  r.visor = Object.fromEntries(Object.entries(vis).map(([k, a]) => { const d = new Float32Array(a.fftSize); a.getFloatTimeDomainData(d); return [k, +Math.max(...d.map(Math.abs)).toFixed(3)]; }));
  return r;
});
for (const [k, v] of Object.entries(r)) console.log(k.padEnd(10), JSON.stringify(v));
if (errores.length) console.log('errores:', [...new Set(errores)].join(' | ').slice(0, 400));
await cerrar();
process.exit(0);
