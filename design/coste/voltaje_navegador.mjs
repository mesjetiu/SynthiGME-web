#!/usr/bin/env node
// En cuánto llega a la nota (y al filtro, al nivel y al ancho de pulso) una tensión que entra de golpe por la matriz, y en cuánto
// cambia HI/LO. En un OfflineAudioContext, con los nodos de la aplicación: ni la carga de la máquina ni la tarjeta cuentan.
//   [NAVEGADOR=firefox|webkit] node design/coste/voltaje_navegador.mjs [web=../../src]
// VIVO=1: además, con el sonido andando, HI/LO de verdad VECES veces (300), y cuántas se desliza la nota; y el interruptor de un
// canal de salida, la décima parte. Firefox, sin tarjeta, necesita una de mentira (pulseaudio) y pantalla (xvfb-run).
import { abrir } from '../tutoriales/servir.mjs';

const { page, cerrar } = await abrir({ web: process.argv[2] ?? '../../src' });
const r = await page.evaluate(async ([vivo, veces]) => {
  const js = (f) => import(`./assets/js/${f}`);
  const [{ AudioEngine }, { ensurePanelNodes }, { oscillatorConfig }, { frecuenciaPedida, limitesDeFrecuencia }, { SynthiFilterModule }] =
    await Promise.all([js('core/engine.js'), js('panelRouting.js'), js('configs/index.js'), js('utils/osciladorD100.js'), js('modules/synthiFilter.js')]);
  const FS = 48000, T = 0.5, MS = FS / 1000;
  /** Un oscilador en un contexto sin tarjeta; `f` lo enchufa y dice qué se escucha. */
  const sonar = async (f, estado = {}) => {
    const ctx = new OfflineAudioContext(1, FS, FS);
    const engine = new AudioEngine(); engine.start({ audioContext: ctx }); await engine.ensureWorkletReady();
    for (const g of engine.masterGains ?? []) g.disconnect();
    const panel = { nodes: [], state: [{ freq: frecuenciaPedida(6, { rangeLow: false }), rangeLow: false, sawLevel: 1, oscLevel: 0, triLevel: 0, pulseLevel: 0, pulseWidth: 0.5, sineSymmetry: 0.5, ...estado }] };
    const n = ensurePanelNodes(3, 0, { engine, ensureAudio() {}, _getPanelAudio: () => panel, _getOscConfig: () => oscillatorConfig.defaults });
    const oye = f({ ctx, engine, n });
    oye[0].connect(ctx.destination, oye[1] ?? 0);
    return (await ctx.startRendering()).getChannelData(0);
  };
  const escalon = (ctx, v, t) => { const c = ctx.createConstantSource(); c.offset.value = t === 0 ? v : 0; if (t) c.offset.setValueAtTime(v, t); c.start(); return c; };
  /** La pendiente de una sierra, por milisegundos: va con su altura. */
  const altura = (x) => Array.from({ length: x.length / MS | 0 }, (_, k) => { const p = Array.from({ length: MS - 1 }, (_, i) => Math.abs(x[k * MS + i + 1] - x[k * MS + i])).sort((a, b) => a - b); return p[p.length >> 1]; });
  /** ms desde T hasta quedarse a menos del 1 % del camino. */
  const llega = (x) => { const y = altura(x), meta = y.at(-2), antes = y[T * 1000 - 5]; let k = y.length - 2; while (k > 0 && Math.abs(y[k] - meta) < 0.01 * Math.abs(meta - antes)) k--; return [Math.max(0, k + 1 - T * 1000), +(meta / antes).toFixed(3)]; };
  /** Lo mismo comparando con quien ya la tenía. */
  const alcanza = async (f, estado) => {
    const [a, b, c] = [await sonar((s) => f(s, T), estado), await sonar((s) => f(s, 0), estado), await sonar((s) => f(s, null), estado)];
    const sep = (p, q) => Array.from({ length: 1000 }, (_, k) => { let m = 0; for (let i = k * MS; i < (k + 1) * MS; i++) m = Math.max(m, Math.abs(p[i] - q[i])); return m; }).slice(T * 1000);
    const falta = sep(a, b), hace = Math.max(...sep(b, c)); let k = falta.length; while (k > 0 && falta[k - 1] < 0.01 * hace) k--;
    return [k, +hace.toFixed(3)];
  };
  const { min, max } = limitesDeFrecuencia(true), baja = frecuenciaPedida(6, { rangeLow: true });
  const o = {};
  o['frecuencia, por la matriz (+1 V)'] = llega(await sonar(({ ctx, n }) => { escalon(ctx, 0.25, T).connect(n.freqCVInput); return [n.multiOsc]; }));
  // La orden de HI/LO, y la misma con el sonido cogiendo la mitad: las dos primeras cosas en un bloque y el resto en el siguiente
  const orden = (tarde) => ({ n }) => {
    const p = n.multiOsc.parameters, uno = T + 128 / FS;
    p.get('minFrequency').setValueAtTime(min, tarde === 'suelo' ? uno : T); p.get('maxFrequency').setValueAtTime(max, tarde === 'suelo' ? uno : T);
    p.get('frequency').setValueAtTime(baja, tarde === 'frecuencia' ? uno : T);
    return [n.multiOsc];
  };
  o['HI/LO'] = llega(await sonar(orden()));
  o['HI/LO, la frecuencia un bloque tarde'] = llega(await sonar(orden('frecuencia')));
  o['HI/LO, el suelo un bloque tarde'] = llega(await sonar(orden('suelo')));
  const con = (enchufar) => ({ ctx, engine, n }, t) => { const e = ctx.createGain(); if (t !== null) escalon(ctx, 1, t).connect(e); return enchufar(e, { ctx, engine, n }); };
  o['ancho de pulso, por la matriz'] = await alcanza(con((e, { n }) => { e.gain.value = 0.2; e.connect(n.multiOsc.parameters.get('pulseWidth')); return [n.multiOsc, 1]; }), { sawLevel: 0, pulseLevel: 1 });
  o['nivel de un canal, por la matriz'] = await alcanza(con((e, { engine, n }) => { engine.setOutputLevel(0, 0.3); e.gain.value = 0.25; engine.connectOutputLevelCV(0, e); n.sineSawOut.connect(engine.getOutputBusNode(0)); return [engine.outputBuses[0].channelNode]; }));
  o['corte de un filtro, por la matriz'] = await alcanza(con((e, { engine, n }) => {
    const f = new SynthiFilterModule(engine, 'lp', { mode: 'lowpass' }); f.start(); f.setDormant?.(false); f.setLevel(10); f.setFrequency(5); f.setResponse(0);
    n.sineSawOut.connect(f.getInputNode()); e.gain.value = 0.25; e.connect(f.getCutoffCVParam()); return [f.getOutputNode()];
  }));
  if (!vivo) return o;
  // Con el sonido andando: el conmutador de la aplicación, muchas veces
  const app = window._synthApp, espera = (ms) => new Promise(s => setTimeout(s, ms));
  await app.ensureAudio(); await app.engine.audioCtx.resume(); await app.engine.ensureWorkletReady();
  const ctx = app.engine.audioCtx, mandos = (await js('sala/mandos.js')).mandosDe(app);
  for (const [k, v] of Object.entries({ 'osc/1/frequency': 7, 'osc/1/sineLevel': 0, 'osc/1/sawtoothLevel': 1 })) mandos.get(k).poner(v);
  const codigo = `registerProcessor('__graba', class extends AudioWorkletProcessor { constructor() { super(); this.x = []; this.port.onmessage = () => { this.port.postMessage(this.x); this.x = []; }; }
    process([[x]]) { if (x) this.x.push(...x); return true; } })`;
  await ctx.audioWorklet.addModule(`data:text/javascript,${encodeURIComponent(codigo)}`);
  const graba = new AudioWorkletNode(ctx, '__graba', { numberOfOutputs: 0 });
  const nodos = app._ensurePanel3Nodes(0); nodos.multiOsc.port.postMessage({ type: 'setDormant', dormant: false });
  nodos.sineSawOut.connect(graba);
  const soltar = () => new Promise(s => { graba.port.onmessage = (m) => s(m.data); graba.port.postMessage(0); });
  /** Cambia algo y dice cuántos ms tarda la sierra en ir de como estaba a como se queda. */
  const cambio = async (i, f) => {
    await soltar(); await espera(1 + (i * 7) % 11);
    f(); await espera(230);
    const y = altura(await soltar()), a = y[0], b = y.at(-1); let k = y.length - 1; while (k > 0 && Math.abs(y[k] - b) < 0.03 * Math.abs(a - b)) k--;
    let q = k; while (q > 0 && Math.abs(y[q] - a) > 0.03 * Math.abs(a - b)) q--;
    return k - q;
  };
  await espera(500); let desliza = 0; const ms = [];
  for (let i = 0; i < veces; i++) { ms.push(await cambio(i, () => mandos.get('osc/1/range').poner(i % 2 ? 'hi' : 'lo'))); if (ms.at(-1) > 5) desliza++; }
  o[`HI/LO en vivo, ${veces} veces: se desliza`] = [desliza, `lo que más, ${Math.max(...ms)} ms`];
  nodos.sineSawOut.disconnect(graba);
  const pin = (await js('tutoriales/filas.js')).celdaDe(['audio', 'osc/1/sineSaw', 'salida/1']);
  mandos.get('salida/1/level').poner(9); mandos.get('salida/1/power').poner(true); mandos.get('osc/1/range').poner('hi');
  app.largeMatrixAudio.ponerPin(pin.r, pin.c, 'GREY'); app.engine.outputBuses[0].channelNode.connect(graba, 1);
  await espera(1000); const corta = [];
  for (let i = 0; i < veces / 10; i++) corta.push(await cambio(i, () => mandos.get('salida/1/power').poner(!!(i % 2))));
  corta.sort((a, b) => a - b);
  o[`el interruptor de un canal, ${corta.length} veces: ms`] = [corta[corta.length >> 1], `de ${corta[0]} a ${corta.at(-1)}`];
  return o;
}, [!!process.env.VIVO, Number(process.env.VECES ?? 300)]);
for (const [k, v] of Object.entries(r)) console.log(k.padEnd(44), String(v[0]).padStart(5), ' ', v[1]);
await cerrar();
