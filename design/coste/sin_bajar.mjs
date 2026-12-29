#!/usr/bin/env node
// Lo que cambia valores sin bajar el volumen: cuánto tarda un salto grande en llegar, y el mayor escalón que suena por el camino.
// Cada caso, como lo hace deshacer (y rehacer, y un paso de un tutorial) y como lo hace una mano; y al final, los reinicios.
//   [SOLO=altura,eco] [NAVEGADOR=firefox] node design/coste/sin_bajar.mjs [web=../../src]
// Donde el nivel solo engaña (el pan, el banco, el anillo y reiniciar el oscilador) se graba también lo que aplica el mando: un ConstantSource
// por una ganancia con las mismas órdenes que el AudioParam, o la salida del propio oscilador. «mando», muestra a muestra desde que se mueve hasta
// quedarse a 0,5 dB del final (si acaba en nada, bajo el mismo suelo que el sonido); «limpio», el sonido sin su continua, por vueltas enteras cada
// milisegundo, desde el mismo momento; «continua», la que queda a los 20 y a los 100 ms, en % de lo que sonaba.
// Llegar: la altura, a 17 cents (1 %) de la final; los niveles, a 0,5 dB. El escalón, como en chasquidos.mjs; «quieto», el que ya tiene la onda antes y después.
import { abrir } from '../tutoriales/servir.mjs';
import { celdaDe } from '../../src/assets/js/tutoriales/filas.js';

const { page, cerrar } = await abrir({ web: process.argv[2] ?? '../../src' });
const F = 'osc/1/frequency', S = 'salida/1', O = 'osc/1/sineSaw', T = 'osc/1/triPulse';
// Qué, por dónde pasa el sonido, de cómo a cómo, y si se mira la altura (A), el nivel (N) o solo el escalón (-)
const CASOS = [
  ['altura, 8 a 6', [[O, S]], { [F]: 8 }, { [F]: 6 }, 'A'], ['altura, 6 a 8', [[O, S]], { [F]: 6 }, { [F]: 8 }, 'A'],
  ['corte del filtro, 9 a 5', [[O, 'lp/1'], ['lp/1', S]], {}, { 'lp/1/frequency': 5 }, 'N'],
  ['joystick, la altura', [[O, S], ['joystick/left/y', F]], { 'joystick/left/rangeY': 5, 'joystick/left/y': 0 }, { 'joystick/left/rangeY': 5, 'joystick/left/y': 0.5 }, 'A'],
  ['nivel del oscilador, 1 a 0,4', [[O, S]], {}, { 'osc/1/sineLevel': 0.4 }, 'N'],
  ['simetría del seno', [[O, S]], { 'osc/1/sineSymmetry': 0.5 }, { 'osc/1/sineSymmetry': 0.1 }, '-'],
  ['ancho del pulso', [[T, S]], { 'osc/1/pulseLevel': 0.6, 'osc/1/pulseWidth': 0.5 }, { 'osc/1/pulseLevel': 0.6, 'osc/1/pulseWidth': 0.2 }, '-'],
  ['nivel de la salida, 10 a 5', [[O, S]], { 'salida/1/level': 10 }, { 'salida/1/level': 5 }, 'N'],
  ['filtro de la salida, 0 a 5', [[O, S]], {}, { 'salida/1/filter': 5 }, 'N'], ['pan de la salida, 0 a 5', [[O, S]], {}, { 'salida/1/pan': 5 }, 'N'],
  ['nivel del filtro, 6 a 4', [[O, 'lp/1'], ['lp/1', S]], {}, { 'lp/1/level': 4 }, 'N'], ['respuesta del filtro, 0 a 4', [[O, 'lp/1'], ['lp/1', S]], { 'lp/1/frequency': 5 }, { 'lp/1/frequency': 5, 'lp/1/response': 4 }, '-'],
  ['anillo, nivel 8 a 5', [[O, 'anillo/1/a'], [O, 'anillo/1/b'], ['anillo/1', S]], { 'anillo/1/level': 8 }, { 'anillo/1/level': 5 }, 'N'],
  ['reverberación, nivel 8 a 5', [[O, 'reverb'], ['reverb', S]], { 'reverb/mix': 0, 'reverb/level': 8 }, { 'reverb/mix': 0, 'reverb/level': 5 }, 'N'],
  ['reverberación, mezcla 0 a 10', [[O, 'reverb'], ['reverb', S]], { 'reverb/mix': 0, 'reverb/level': 6 }, { 'reverb/mix': 10, 'reverb/level': 6 }, '-'],
  ['eco, nivel 8 a 5', [[O, 'eco'], ['eco', S]], { 'eco/mix': 0, 'eco/level': 8 }, { 'eco/mix': 0, 'eco/level': 5 }, 'N'],
  ['eco, mezcla 0 a 10', [[O, 'eco'], ['eco', S]], { 'eco/mix': 0, 'eco/level': 6 }, { 'eco/mix': 10, 'eco/level': 6 }, '-'],
  ['eco, retardo 2 a 6', [[O, 'eco'], ['eco', S]], { 'eco/mix': 10, 'eco/level': 6, 'eco/delay': 2 }, { 'eco/mix': 10, 'eco/level': 6, 'eco/delay': 6 }, '-'],
  ['banco, todo de 7 a 4', [[O, 'octava'], ['octava', S]], ...[7, 4].map(v => Object.fromEntries([1, 2, 3, 4, 5, 6, 7, 8].map(i => [`octava/${i}`, v]))), 'N'],
].map(([que, pines, a, b, mira]) => [que, pines.map(([x, y]) => { const m = x.startsWith('joystick') ? 'control' : 'audio', c = celdaDe([m, x, y]); return [m, c.r, c.c]; }), a, b, mira])
  .filter(([que]) => !process.env.SOLO || process.env.SOLO.split(',').some(q => que.includes(q)));
const filas = await page.evaluate(async ([CASOS, solo]) => {
  const app = window._synthApp, { mandosDe } = await import('./assets/js/sala/mandos.js');
  await app.ensureAudio(); await app.engine.audioCtx.resume(); await app.engine.ensureWorkletReady();
  const mandos = mandosDe(app), ctx = app.engine.audioCtx, fs = ctx.sampleRate, espera = (ms) => new Promise(r => setTimeout(r, ms));
  await ctx.audioWorklet.addModule(URL.createObjectURL(new Blob([`registerProcessor('graba', class extends AudioWorkletProcessor {
    constructor() { super(); this.x = []; this.port.onmessage = () => { this.port.postMessage(this.x); this.x = []; }; }
    process([e, s]) { const n = this.x; n.push([e[0]?.slice() ?? new Float32Array(128), ...s.map(c => c.slice())]); return true; } });`], { type: 'text/javascript' })));
  const graba = new AudioWorkletNode(ctx, 'graba', { numberOfInputs: 2 }); app.engine.merger.connect(graba);
  const pistas = ctx.createChannelMerger(9); pistas.connect(graba, 0, 1);
  const uno = new ConstantSourceNode(ctx, { offset: 1 }); uno.start();
  /** Una ganancia que recibe las mismas órdenes que `param`. */
  const copia = (param, pista) => {
    const g = new GainNode(ctx, { gain: param.value }); uno.connect(g).connect(pistas, 0, pista);
    for (const m of ['setTargetAtTime', 'setValueAtTime', 'linearRampToValueAtTime', 'cancelScheduledValues']) param[m] = (...a) => { g.gain[m](...a); return AudioParam.prototype[m].apply(param, a); };
    return () => { for (const m of ['setTargetAtTime', 'setValueAtTime', 'linearRampToValueAtTime', 'cancelScheduledValues']) delete param[m]; g.disconnect(); };
  };
  const { outputChannelConfig: { circuito: { pan: P } } } = await import('./assets/js/configs/modules/outputChannel.config.js').then(m => ({ outputChannelConfig: m.outputChannelConfig ?? m.default }));
  const lado = (pan) => { const r = P.mando * (1 - pan) / 2, p = r * P.rama / (r + P.rama); return P.realimentacion * p / ((P.rama + p) * P.rama); };
  // Qué se copia, y qué ganancia es; `bloques`, si el worklet solo lo mira al empezar cada uno
  const SONDAS = {
    'pan de': () => ({ de: [app.engine.outputBuses[0].channelNode.parameters.get('pan')], ley: lado, bloques: true }),
    banco: () => ({ de: app.octaveFilterBank.bandGains.map(g => g.gain) }),
    anillo: () => ({ de: [app._panel1RingModModules[0].workletNode.parameters.get('level')] }),
    'reiniciar el oscilador': () => { const n = app._panelAudios[3].nodes[0].multiOsc; return { de: [n.parameters.get('sineLevel')], directo: n }; }
  };
  const soltar = () => new Promise(r => { graba.port.onmessage = (e) => r(e.data); graba.port.postMessage(0); });
  const poner = (o) => { for (const [k, v] of Object.entries(o)) mandos.get(k).poner(v); };
  const pin = ([m, r, c], si) => app[m === 'audio' ? 'largeMatrixAudio' : 'largeMatrixControl'].ponerPin(r, c, si ? 'GREY' : null);
  const base = { 'osc/1/frequency': 7, 'osc/1/sineLevel': 1, 'osc/1/sineSymmetry': 0.5, 'osc/1/pulseLevel': 0, 'osc/1/pulseWidth': 0.5, 'joystick/left/y': 0, 'joystick/left/rangeY': 0, 'salida/1/level': 9, 'salida/1/filter': 0, 'salida/1/pan': 0, 'salida/1/power': true, 'lp/1/frequency': 9, 'lp/1/response': 0, 'lp/1/level': 6 };
  let puestos = [];
  const cablear = async (pines) => { puestos.forEach(p => pin(p, false)); puestos = pines; pines.forEach(p => pin(p, true)); await espera(100); };
  const patch = async (o) => { poner({ ...base, ...o }); await espera(100); return structuredClone(app._serializeCurrentState()); };
  /** De dónde a dónde se mueve, según lo que se mira: la altura por vueltas de la onda, el nivel por trozos de 5 ms. */
  const mirar = (x, altura) => {
    const t = [], n = Math.round(0.005 * fs);
    if (altura) for (let i = 1, antes = 0; i < x.length; i++) { if (x[i - 1] < 0 && x[i] >= 0) { const c = i - x[i] / (x[i] - x[i - 1]); if (antes) t.push([antes, c, fs / (c - antes)]); antes = c; } }
    else for (let i = 0; i + n < x.length; i += n) { let s = 0; for (let j = i; j < i + n; j++) s += x[j] * x[j]; t.push([i, i + n, Math.sqrt(s / n)]); }
    const segundo = (de, a) => { let e = 0; for (let i = Math.max(1, de); i < Math.min(a, x.length - 1); i++) e = Math.max(e, Math.abs(x[i + 1] - 2 * x[i] + x[i - 1])); return e; };
    const media = (a) => a.reduce((s, [, , y]) => s + y, 0) / a.length, de = media(t.slice(0, 5)), a = media(t.slice(-10)), lejos = altura ? 0.01 : 0.06;
    const sale = t.find(([, , y]) => Math.abs(y / de - 1) > lejos), llega = t.filter(([, , y]) => Math.abs(y - a) > lejos * Math.max(a, 1e-3)).at(-1);
    return { de, a, ms: sale && llega ? Math.max(0, Math.round((llega[1] - sale[0]) / fs * 1000)) : 0, esc: segundo(0, x.length), quieto: Math.max(segundo(0, Math.round(0.04 * fs)), segundo(x.length - Math.round(0.1 * fs), x.length)) };
  };
  /** Lo del mando y lo del sonido sin su continua, desde la primera muestra en que el mando se mueve. */
  const sondear = (x, pistas, { ley = (v) => v, bloques, directo }, { de, a }) => {
    const f = Math.round(fs / hz), hop = Math.round(fs / 1000), suelo = 6e-5, ms = (i) => Math.round(i / fs * 10000) / 10;
    const mudo = a < 1e-3, i0 = Math.min(...pistas.slice(0, directo ? 1 : undefined).map(p => { const i = p.findIndex(v => Math.abs(v - p[0]) > 1e-7); return i < 0 ? Infinity : i; }));
    if (!Number.isFinite(i0)) return null;
    let hasta = i0;
    if (directo) { // la propia onda del oscilador: su última muestra por encima del suelo
      const p = pistas[1], amp = Math.sqrt(p.slice(0, i0).reduce((s, v) => s + v * v, 0) / i0);
      for (let i = i0; i < p.length; i++) if (Math.abs(p[i]) * de / amp > suelo) hasta = i + 1;
    } else for (const p of pistas) {
      const g0 = ley(p[0]), gf = mudo ? 0 : ley(p.at(-1)), mal = (v) => mudo ? Math.abs(ley(v)) * de / g0 > suelo : Math.abs(20 * Math.log10(Math.max(ley(v), 1e-9) / gf)) > 0.5;
      if (bloques) { for (let i = 0; i < p.length; i += 128) if (i >= i0 - 127 && mal(p[i])) hasta = Math.max(hasta, i + 256); } // ese bloque y el siguiente, que va de uno a otro
      else for (let i = i0; i < p.length; i++) if (mal(p[i])) hasta = Math.max(hasta, i + 1);
    }
    // Sin continua: cada vuelta, menos su media; si acaba en nada, menos la parábola que mejor le va, que la cola no es plana
    const vuelta = (i) => {
      const t = [...x.slice(i, i + f)], bases = mudo ? [0, 1, 2] : [0], B = [];
      for (const g of bases) { let b = t.map((_, j) => (2 * j / (f - 1) - 1) ** g); for (const c of B) { const k = b.reduce((s, v, j) => s + v * c[j], 0); b = b.map((v, j) => v - k * c[j]); } const n = Math.hypot(...b); B.push(b.map(v => v / n)); }
      let r = t; for (const c of B) { const k = r.reduce((s, v, j) => s + v * c[j], 0); r = r.map((v, j) => v - k * c[j]); }
      return [Math.hypot(...r) / Math.sqrt(f), t.reduce((s, v) => s + v, 0) / f];
    };
    const v = []; for (let i = i0; i + f < x.length; i += hop) v.push([i, ...vuelta(i)]);
    const fin = v.slice(-50).reduce((s, q) => s + q[1], 0) / 50, malo = v.filter(q => mudo ? q[1] > suelo : Math.abs(20 * Math.log10(q[1] / fin)) > 0.5).at(-1);
    const cont = (t) => Math.round(1000 * Math.abs(v[t][2] - v.at(-1)[2]) / de) / 10;
    return { mando: ms(hasta - i0), limpio: malo ? ms(malo[0] + f - i0) : 0, continua: [cont(20), cont(100)] };
  };
  let hz = 250;
  const filas = [];
  const una = async (que, antes, hacer, mira) => {
    const r = [], sonda = Object.entries(SONDAS).find(([q]) => que.startsWith(q))?.[1](), sondas = [], quitar = sonda?.de.map(copia) ?? [];
    sonda?.directo?.connect(pistas, 0, 1);
    for (let v = 0; v < 6; v++) {
      await antes(); await espera(600 + 7 * v); await soltar(); await espera(60); await hacer(); await espera(500);
      const g = await soltar(), pista = (k) => { const t = new Float32Array(g.length * 128); g.forEach((q, i) => q[k] && t.set(q[k], i * 128)); return t; }, x = pista(0);
      r.push(mirar(x, mira === 'A'));
      if (sonda) { hz = mirar(x.slice(0, Math.round(0.05 * fs)), true).de; sondas.push(sondear(x, [...sonda.de, ...sonda.directo ? [0] : []].map((_, k) => pista(k + 1)), sonda, r.at(-1))); }
    }
    quitar.forEach(q => q()); if (sonda?.directo) sonda.directo.disconnect(pistas);
    filas.push([que, mira === '-' ? null : r.map(q => q.ms), Math.max(...r.map(q => q.esc)), Math.max(...r.map(q => q.quieto)), r[0].de, r[0].a, sonda && sondas]);
  };
  for (const [que, pines, a, b, mira] of CASOS) {
    await cablear(pines);
    const pb = await patch(b), pa = await patch(a), antes = () => app._applyPatch(pa);
    await una(`${que}: deshacer`, antes, () => app._applyPatch(pb, { soloDiferencias: true }), mira);
    await una(`${que}: a mano`, antes, () => poner(b), mira);
  }
  if (!solo || solo.includes('reiniciar')) {
    await cablear(CASOS[0]?.[1] ?? []);
    const pr = await patch({ 'osc/1/frequency': 8 }), antes = () => app._applyPatch(pr);
    const reiniciar = (detail) => () => document.dispatchEvent(new CustomEvent('synth:resetContext', { detail }));
    await una('reiniciar el mando de la altura', antes, reiniciar({ level: 'control', panelId: 'panel-3', moduleId: 'panel3-osc-1', knobIndex: 6 }), 'A');
    await una('reiniciar el oscilador 1', antes, reiniciar({ level: 'module', panelId: 'panel-3', moduleId: 'panel3-osc-1' }), 'N');
    await una('reiniciar el panel de salidas', antes, reiniciar({ level: 'panel', panelId: 'panel-output' }), 'N');
  }
  return filas;
}, [CASOS, process.env.SOLO]);
for (const [que, ms, esc, quieto, de, a, sondas] of filas) {
  console.log(`${que.padEnd(42)} ${(ms ?? []).map(m => String(m).padStart(4)).join('').padEnd(24)} ms   escalón ${(100 * esc).toFixed(1).padStart(5)} %, quieto ${(100 * quieto).toFixed(1).padStart(4)}   de ${de.toPrecision(3)} a ${a.toPrecision(3)}`);
  if (sondas) for (const q of ['mando', 'limpio', 'continua']) console.log(`    ${q.padEnd(9)} ${sondas.map(s => s ? [s[q]].flat().map(v => v.toFixed(1)).join('/') : 'no se mueve').join('  ')}`);
}
await cerrar();
process.exit(0);
