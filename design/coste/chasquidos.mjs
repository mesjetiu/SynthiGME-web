#!/usr/bin/env node
// Los chasquidos: el mayor escalón que sale por los altavoces en cada gesto, con un seno de 250 Hz sonando.
//   [SOLO=patch,reiniciar] [DETALLE=1] node design/coste/chasquidos.mjs [web=../../src]
// SOLO, los gestos que lleven esas palabras. DETALLE, de cada vez, el escalón, a cuántos ms del gesto, lo alta que iba la onda en la vuelta de antes y en la de después (%), las rampas del volumen general (cuándo se piden, para cuándo, y cuánto se atrasaba el reloj de la página), y cuándo está puesto, contesta un worklet y deja de estar callado lo que hay debajo del volumen.
// Un escalón es la segunda diferencia (x[n+1] − 2x[n] + x[n−1]): un seno limpio casi no tiene, y un corte da el corte entero.
import { abrir } from '../tutoriales/servir.mjs';
import { celdaDe } from '../../src/assets/js/tutoriales/filas.js';

const { page, cerrar } = await abrir({ web: process.argv[2] ?? '../../src' });
const celda = (m, de, a) => { const c = celdaDe([m, de, a]); return [m, c.r, c.c]; };
await page.evaluate(async (detallado) => {
  window.__color = (await import('./assets/js/panelRouting.js')).cambiarColorPin;
  const app = window._synthApp, { mandosDe } = await import('./assets/js/sala/mandos.js');
  await app.ensureAudio(); await app.engine.audioCtx.resume(); await app.engine.ensureWorkletReady();
  const mandos = mandosDe(app), ctx = app.engine.audioCtx;
  const codigo = `registerProcessor('graba', class extends AudioWorkletProcessor {
    constructor() { super(); this.x = []; this.g = []; this.port.onmessage = ({ data }) => { if (data === 'ya') { this.port.postMessage(currentTime); return; } this.port.postMessage([this.x, this.de, this.g]); this.x = []; this.g = []; this.de = undefined; }; }
    process([e, f]) { this.g.push(...(f[0] ?? new Float32Array(128))); this.de ??= currentFrame; this.x.push(...(e[0] ?? new Float32Array(128))); return true; } });`;
  await ctx.audioWorklet.addModule(URL.createObjectURL(new Blob([codigo], { type: 'text/javascript' })));
  const graba = new AudioWorkletNode(ctx, 'graba', { numberOfInputs: 2 });
  app.engine.merger.connect(graba);
  const espera = (ms) => new Promise(r => setTimeout(r, ms));
  const soltar = () => new Promise(r => { graba.port.onmessage = (e) => r(e.data); graba.port.postMessage(0); });
  // En el prototipo: en WebKit, lo que se le cambia a un AudioParam se pierde
  const rampas = [], g0 = app.engine.masterGains[0].gain, A = AudioParam.prototype, deSerie = A.setTargetAtTime;
  A.setTargetAtTime = function (v, t, tau) {
    if (this === app.engine.masterGains[0].gain) { mirar(); rampas.push([v, ctx.currentTime, t, performance.now() / 1000]); deSerie.call(espejo.gain, v, t, tau); }
    return deSerie.call(this, v, t, tau);
  };
  // Un volumen gemelo, con una tensión fija de 1: dice si lo que salta es el volumen o lo que pasa por él
  const espejo = new GainNode(ctx, { gain: g0.value }), fija = new ConstantSourceNode(ctx); fija.connect(espejo).connect(graba, 0, 1); fija.start();
  // En Firefox `currentTime` se atrasa si la página está ocupada: lo más cerca que está del reloj del ordenador es cuando va en hora
  let dif = -Infinity; const mirar = () => { dif = Math.max(dif, ctx.currentTime - performance.now() / 1000); };
  if (detallado) setInterval(mirar, 10);
  // Al acabar de poner el patch, aún con el volumen bajado, se le pregunta a un worklet si ya está
  let hecho = NaN, ya = NaN; const bajado = app.engine.conElSonidoBajado;
  app.engine.conElSonidoBajado = function (cambiar, o) {
    return bajado.call(this, async () => { const q = await cambiar(); hecho = ctx.currentTime; graba.port.onmessage = (e) => { ya = e.data; }; graba.port.postMessage('ya'); return q; }, o);
  };
  window.__c = {
    app, espera,
    poner: (o) => { for (const [k, v] of Object.entries(o)) mandos.get(k).poner(v); },
    pin: ([m, r, c], si = true, color = 'GREY') => app[m === 'audio' ? 'largeMatrixAudio' : 'largeMatrixControl'].ponerPin(r, c, si ? color : null),
    /** Hace algo y mide: el escalón más grande y el pico, en tanto por uno del máximo. */
    async medir(f) {
      let peor = 0, pico = 0; const detalle = [];
      for (let v = 0; v < 6; v++) {          // cae en distinto punto de la onda cada vez
        const [si, no] = f;
        await no(); await espera(350); await soltar(); rampas.length = 0; dif = -Infinity;
        const t0 = ctx.currentTime; hecho = ya = NaN; await si(); await espera(450 + 7 * v);
        const [x, de, g] = await soltar(); let mio = 0, donde = 0;
        for (let i = 1; i < x.length - 1; i++) { const q = Math.abs(x[i + 1] - 2 * x[i] + x[i - 1]); if (q > mio) [mio, donde] = [q, i]; pico = Math.max(pico, Math.abs(x[i])); }
        peor = Math.max(peor, mio); const ms = (t) => Math.round((t - t0) * 1000);
        const alto = (i, j) => { let m = 0; for (; i < j; i++) m = Math.max(m, Math.abs(x[i] ?? 0)); return (100 * m).toFixed(0); }, vuelta = Math.round(ctx.sampleRate / 250);
        // Lo que hay debajo del volumen: hasta cuándo sigue callado lo que se acaba de conectar. El volumen bajado no llega a cero, y se puede dividir
        let calla = 0, calló = 0, seguidos = 0; for (let i = 0; i < x.length; i++) { seguidos = Math.abs(x[i]) < 0.01 * g[i] ? seguidos + 1 : 0; if (seguidos > ctx.sampleRate / 250) { calla = i; calló ||= i - seguidos; } }
        detalle.push(`${(100 * mio).toFixed(1)} % a ${ms((de + donde) / ctx.sampleRate)} ms, de ${alto(donde - vuelta, donde)} a ${alto(donde + 1, donde + 1 + vuelta)} de alto, el volumen de ${(g[donde - 1] ?? 0).toFixed(2)} a ${(g[donde + 1] ?? 0).toFixed(2)} [${rampas.map(([v, a, b, p]) => `${v.toFixed(2)}: ${ms(a)}→${ms(b)}, reloj ${Math.round((p + dif - a) * 1000)} atrás`).join(', ')}]; puesto a ${ms(hecho)}, contesta a ${ms(ya)}, callado ${calla ? `de ${ms((de + calló) / ctx.sampleRate)} a ${ms((de + calla) / ctx.sampleRate)}` : 'nunca'}`);
      }
      return [peor, pico, detalle];
    }
  };
  window.__c.poner({ 'osc/1/frequency': 6, 'osc/1/sineLevel': 1, 'osc/2/frequency': 6, 'osc/2/sineLevel': 1, 'lp/1/frequency': 9, 'lp/1/level': 5, 'reverb/mix': 0, 'reverb/level': 6, 'salida/1/level': 9, 'salida/2/level': 9, 'salida/3/level': 9, 'salida/1/power': true, 'salida/2/power': true, 'salida/3/power': true });
}, !!process.env.DETALLE);
const P = { directo: celda('audio', 'osc/1/sineSaw', 'salida/1'), otro: celda('audio', 'osc/2/sineSaw', 'salida/2'), aFiltro: celda('audio', 'osc/1/sineSaw', 'lp/1'), deFiltro: celda('audio', 'lp/1', 'salida/2'),
  callado: celda('audio', 'osc/3/sineSaw', 'salida/1'), calladoFiltro: celda('audio', 'osc/3/sineSaw', 'lp/1'),
  aReverb: celda('audio', 'osc/1/sineSaw', 'reverb'), deReverb: celda('audio', 'reverb', 'salida/3') };
const SOLO = (process.env.SOLO ?? '').split(',');
const fila = async (que, si, no) => {
  if (!SOLO.some(s => que.includes(s))) return;
  const [peor, pico, detalle] = await page.evaluate(`((P) => __c.medir([async () => { ${si} }, async () => { ${no} }]))(${JSON.stringify(P)})`);
  console.log(`${que.padEnd(52)} escalón ${(100 * peor).toFixed(1).padStart(5)} %   pico ${(100 * pico).toFixed(0).padStart(3)} %`);
  if (process.env.DETALLE) console.log(`    ${detalle.join('\n    ')}`);
};
await page.evaluate((P) => __c.pin(P.directo), P);
await fila('un oscilador sonando, sin tocar nada', '', '');
await fila('poner un pin (el oscilador dormía)', '__c.pin(P.otro)', '__c.pin(P.otro, false)');
await fila('quitar un pin (y duerme)', '__c.pin(P.otro, false)', '__c.pin(P.otro)');
await fila('poner el primer pin del canal, el oscilador despierto', '__c.pin(P.directo)', '__c.pin(P.aFiltro); __c.pin(P.directo, false)');
await fila('quitarlo', '__c.pin(P.directo, false)', '__c.pin(P.directo)');
await page.evaluate((P) => { __c.pin(P.directo); __c.pin(P.aFiltro, false); }, P);
await fila('cambiar el color de un pin, de gris a verde', 'window.__color(...P.directo, "GREEN", __c.app)', 'window.__color(...P.directo, "GREY", __c.app)');
await fila('apagar un canal con su interruptor', "__c.poner({ 'salida/1/power': false })", "__c.poner({ 'salida/1/power': true })");
await fila('encenderlo', "__c.poner({ 'salida/1/power': true })", "__c.poner({ 'salida/1/power': false })");
await page.evaluate(() => __c.poner({ 'salida/1/power': true }));
await fila('silenciar todo', '__c.app.engine.setMute(true)', '__c.app.engine.setMute(false)');
await fila('volver a oír', '__c.app.engine.setMute(false)', '__c.app.engine.setMute(true)');
await fila('despertar un filtro', '__c.pin(P.aFiltro); __c.pin(P.deFiltro)', '__c.pin(P.aFiltro, false); __c.pin(P.deFiltro, false)');
await fila('dormirlo', '__c.pin(P.aFiltro, false); __c.pin(P.deFiltro, false)', '__c.pin(P.aFiltro); __c.pin(P.deFiltro)');
// Un pin que no lleva nada, donde ya suena otro: la entrada no ha de notarlo
await fila('un pin callado, a un canal que suena', '__c.pin(P.callado)', '__c.pin(P.callado, false)');
await fila('quitarlo', '__c.pin(P.callado, false)', '__c.pin(P.callado)');
await page.evaluate((P) => { __c.pin(P.directo, false); __c.pin(P.aFiltro); __c.pin(P.deFiltro); }, P);
await fila('un pin callado, a un filtro que suena', '__c.pin(P.calladoFiltro)', '__c.pin(P.calladoFiltro, false)');
await fila('quitarlo', '__c.pin(P.calladoFiltro, false)', '__c.pin(P.calladoFiltro)');
await page.evaluate((P) => { __c.pin(P.calladoFiltro, false); __c.pin(P.aFiltro, false); __c.pin(P.deFiltro, false); __c.pin(P.directo); }, P);
await fila('despertar la reverberación', '__c.pin(P.aReverb); __c.pin(P.deReverb)', '__c.pin(P.aReverb, false); __c.pin(P.deReverb, false)');
await page.evaluate(async (P) => { __c.pin(P.aFiltro, false); __c.pin(P.deFiltro, false); __c.pin(P.aReverb, false); __c.pin(P.deReverb, false); await __c.espera(300);
  const s = () => JSON.parse(JSON.stringify(__c.app._serializeCurrentState())); __c.uno = s(); __c.pin(P.otro); __c.poner({ 'osc/1/frequency': 6.5, 'salida/1/level': 7 }); await __c.espera(300); __c.dos = s(); }, P);
await fila('cargar un patch', '__c.app._applyPatch(__c.dos)', 'await __c.app._applyPatch(__c.uno)');
await fila('cargar un patch con un pin menos', '__c.app._applyPatch(__c.uno)', 'await __c.app._applyPatch(__c.dos)');
await fila('reiniciar', '__c.app._resetToDefaults()', 'await __c.app._applyPatch(__c.dos)');
await fila('cargar el mismo que hay', '__c.app._applyPatch(__c.uno)', 'await __c.app._applyPatch(__c.uno)');
await cerrar(); process.exit(0);
