// Arrastrar la palanca del joystick, con varias maneras de llevar su tensión: cuál salta y cuál va a tirones.
//   [NAVEGADOR=firefox|webkit] [WEBKIT=<pw_run.sh>] [SOLO='publicada;sostener;…'] [DETALLE=1] node design/coste/palanca.mjs [web=../../src]
// DETALLE=1 dice de los primeros saltos cuánto después del gesto caen, de qué valor a cuál, y la salida del gesto anterior.
// `salto`: lo más que cambia la tensión (±2) entre dos muestras. `tirón`: lo más que cambia la pendiente de un milisegundo al
// siguiente, ya en marcha (lo peor, y el 95 %). `leído − real`: cuánto se aparta el valor que lee la página del que suena a esa hora,
// antes y después de quitar lo programado. `tarda`: del gesto a la mitad del camino (ms).
import { abrir } from '../tutoriales/servir.mjs';

const { page, cerrar, errores } = await abrir({ web: process.argv[2] ?? '../../src' });
const r = await page.evaluate(async ([SOLO, DETALLE]) => {
  const app = window._synthApp, espera = (ms) => new Promise(s => setTimeout(s, ms));
  await app.ensureAudio(); await app.engine.audioCtx.resume(); await app.engine.ensureWorkletReady();
  const ctx = app.engine.audioCtx, fs = ctx.sampleRate;
  const codigo = `registerProcessor('__palanca', class extends AudioWorkletProcessor { constructor() { super(); this.x = []; this.port.onmessage = () => { this.port.postMessage([this.x, this.de]); this.x = []; this.de = undefined; }; }
    process([[x]]) { this.de ??= currentFrame; this.x.push(...(x ?? new Float32Array(128))); return true; } })`;
  await ctx.audioWorklet.addModule(`data:text/javascript,${encodeURIComponent(codigo)}`);
  const graba = new AudioWorkletNode(ctx, '__palanca', { numberOfOutputs: 0, channelCount: 1, channelCountMode: 'explicit' });
  const soltar = () => new Promise(s => { graba.port.onmessage = (m) => s(m.data); graba.port.postMessage(0); });
  const j = app._joystickModules?.left ?? Object.values(app._joystickModules ?? {})[0];
  j.start?.(); j.setDormant?.(false); j.setRangeX(10); j.setPosition(0, 0); await espera(600);
  j.xGain.connect(graba);
  const deSuyo = j.setPosition.bind(j), lecturas = [];
  const cada = (f) => (x, y) => { f(j.xConst.offset, x); f(j.yConst.offset, y); };
  const rampas = new Map(), vaPor = (p, t) => { const [t0, a, v] = rampas.get(p) ?? [-1, p.value, p.value]; return a + (v - a) * Math.min(1, (t - t0) / 0.03); };
  const maneras = {
    publicada: deSuyo,
    // La de hasta F1h2c, apuntando lo que lee
    'leer tras quitar': cada((p, v) => { const t = ctx.currentTime, a = p.value; p.cancelScheduledValues(t); const b = p.value; p.setValueAtTime(b, t); p.linearRampToValueAtTime(v, t + 0.03); if (p === j.xConst.offset) lecturas.push([t, a, b, ctx.currentTime]); }),
    'leer antes de quitar': cada((p, v) => { const t = ctx.currentTime, a = p.value; p.cancelScheduledValues(t); p.setValueAtTime(a, t); p.linearRampToValueAtTime(v, t + 0.03); if (p === j.xConst.offset) lecturas.push([t, a, a, ctx.currentTime]); }),
    // Sin leer nada: la página calcula por dónde va la rampa, y fija el valor una muestra antes, o lo sostiene si está en marcha
    'calculada, antes': cada((p, v) => { const t = ctx.currentTime, a = vaPor(p, t); p.cancelScheduledValues(t - 1 / fs); p.setValueAtTime(a, t - 1 / fs); p.linearRampToValueAtTime(v, t + 0.03); rampas.set(p, [t, a, v]); }),
    'sostener en marcha': cada((p, v) => { const t = ctx.currentTime, a = vaPor(p, t); if (t < (rampas.get(p)?.[0] ?? -1) + 0.03) p.cancelAndHoldAtTime(t); else p.setValueAtTime(a, t); p.linearRampToValueAtTime(v, t + 0.03); rampas.set(p, [t, a, v]); }),
    ...'cancelAndHoldAtTime' in AudioParam.prototype && { sostener: cada((p, v) => { const t = ctx.currentTime; p.cancelAndHoldAtTime(t); p.linearRampToValueAtTime(v, t + 0.03); }) },
    ...Object.fromEntries([30, 21.6, 20, 15].map(k => [`objetivo ${k}`, cada((p, v) => p.setTargetAtTime(v, ctx.currentTime, k / 1000))]))
  };
  const salto = (x) => { let m = 0; for (let i = 1; i < x.length; i++) m = Math.max(m, Math.abs(x[i] - x[i - 1])); return m; };
  const res = {};
  for (const [nombre, poner] of Object.entries(maneras).filter(([n]) => !SOLO || SOLO.split(';').includes(n))) {
    const fila = res[nombre] = {};
    for (const [modo, veces, paso] of [['arrastrando', 240, () => new Promise(requestAnimationFrame)], ['cada 5 ms', 400, () => espera(5)]]) {
      deSuyo(1, 0); await espera(300); rampas.clear(); await soltar(); lecturas.length = 0;
      const t0 = performance.now();
      for (let v = 0; v < veces; v++) { const a = (performance.now() - t0) / 117; poner(Math.cos(a), Math.sin(a)); await paso(); }
      await espera(250); const [x, de] = await soltar();
      const ms = Math.round(fs / 1000), pend = []; for (let i = 0; i + ms < x.length; i += ms) pend.push(x[i + ms] - x[i]);
      const tirones = pend.slice(100, -300).map((p, i, q) => i ? Math.abs(p - q[i - 1]) : 0).sort((p, q) => p - q), donde = [];
      let atras = 0;
      for (let i = 1; i < x.length; i++) if (Math.abs(x[i] - x[i - 1]) > 0.02) {
        atras++; const t = (de + i) / fs, k = lecturas.findLastIndex(l => l[0] <= t + 1e-6);
        if (DETALLE && k > 0 && donde.length < 14) donde.push(`a ${((t - lecturas[k][0]) * 1000).toFixed(2)} ms, de ${x[i - 1].toFixed(3)} a ${x[i].toFixed(3)}; el gesto leyó ${(2 * lecturas[k][2]).toFixed(3)} y el anterior ${(2 * lecturas[k - 1][2]).toFixed(3)}; el reloj avanzó ${((lecturas[k][3] - lecturas[k][0]) * 1000).toFixed(1)}`);
      }
      const dif = (k) => Math.max(0, ...lecturas.map(l => { const r = x[Math.round(l[0] * fs) - de - 1]; return r === undefined ? 0 : Math.abs(l[k] * 2 - r); }));
      fila[modo] = { salto: salto(x), tiron: tirones.at(-1), tiron95: tirones[Math.floor(tirones.length * 0.95)], donde, saltos: atras, gestos: veces / ((performance.now() - t0 - 250) / 1000), leido: lecturas.length ? [dif(1), dif(2)] : null };
    }
    rampas.clear(); const t = []; let golpe = 0; poner(0.2, 0); await espera(400);
    for (let v = 0; v < 10; v++) {
      await soltar(); const va = v % 2 ? 0.2 : 0.8, ahora = ctx.currentTime; poner(va, 0); await espera(200 + 7 * v);
      const [y, de] = await soltar(), i = y.findIndex(z => v % 2 ? z < 1 : z > 1); t.push(((de + i) / fs - ahora) * 1000); golpe = Math.max(golpe, salto(y));
    }
    t.sort((p, q) => p - q); fila.golpe = golpe; fila.tarda = [t[5], t[9]];
  }
  return { res, fs, salida: ctx.outputLatency, base: ctx.baseLatency };
}, [process.env.SOLO ?? '', !!process.env.DETALLE]);
console.log(`${process.env.NAVEGADOR ?? 'chromium'}   ${r.fs} Hz, base ${(1000 * r.base).toFixed(1)} ms`);
for (const [n, f] of Object.entries(r.res)) {
  console.log(`${n.padEnd(22)} de golpe ${f.golpe.toFixed(4)}   tarda ${f.tarda.map(z => z.toFixed(0)).join(', la que más ')} ms`);
  for (const m of ['arrastrando', 'cada 5 ms']) console.log(`   ${m.padEnd(12)} salto ${f[m].salto.toFixed(4)}   tirón ${f[m].tiron.toFixed(4)} (${f[m].tiron95.toFixed(4)})   saltos ${f[m].saltos}   ${f[m].gestos.toFixed(0)} gestos/s${f[m].leido ? `   leído − real: antes ${f[m].leido[0].toFixed(3)}, después ${f[m].leido[1].toFixed(3)}` : ''}${f[m].donde.map(d => `\n        ${d}`).join('')}`);
}
if (errores.length) console.log('errores:', [...new Set(errores)].join(' | ').slice(0, 400));
await cerrar(); process.exit(0);
