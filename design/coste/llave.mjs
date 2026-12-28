// La llave del Synthi: ¿salta el volumen general al apagar y al encender, y al girarla dos veces muy seguidas?
//   [NAVEGADOR=firefox|webkit] [WEBKIT=<pw_run.sh>] [SOLO='publicada;…'] [GIROS=10] [DETALLE=1] node design/coste/llave.mjs [web=../../src]
// La gira como quien la gira (el aviso que da el panel D, con su repintado), con una tensión fija de 1 entrando en el volumen
// general. En WebKit, sin que el motor llegue a pararse: no vuelve a arrancar si no es dentro de un toque de verdad, y se esperaría siempre.
// `salto`: lo más que cambia entre dos muestras; una rampa bien hecha da de 0,0001 (encender) a 0,0005 (apagar).
// `leído − real`: lo que dice `gain.value` al girarla, y lo que sonaba a esa hora. `reloj`: lo que iba por detrás `currentTime`
// cuando la orden llegó al hilo del sonido (ms). `arranca`: lo que tarda el motor en correr otra vez al encender. SOLO, las maneras de pedir la rampa: `publicada` es la de la web.
import { abrir } from '../tutoriales/servir.mjs';

const { SOLO = 'publicada', GIROS = 10, DETALLE } = process.env;
const { page, cerrar, errores } = await abrir({ web: process.argv[2] ?? '../../src' });
const r = await page.evaluate(async ([SOLO, GIROS, SIN_PARAR]) => {
  const app = window._synthApp, e = app.engine, espera = (ms) => new Promise(s => setTimeout(s, ms));
  await app.ensureAudio(); await e.audioCtx.resume(); await e.ensureWorkletReady(); await espera(3000);
  const { isEncendido } = await import('./assets/js/utils/corriente.js'), ctx = e.audioCtx, fs = ctx.sampleRate;
  if (SIN_PARAR) ctx.suspend = async () => {};
  const codigo = `registerProcessor('__llave', class extends AudioWorkletProcessor { constructor() { super(); this.x = []; this.r = [];
      this.port.onmessage = ({ data }) => { if (data) { this.r.push([data, currentTime]); return; } this.port.postMessage([this.x, this.de, this.r]); this.x = []; this.r = []; this.de = undefined; }; }
    process([[x]]) { this.de ??= currentFrame; this.x.push(...(x ?? new Float32Array(128))); return true; } })`;
  await ctx.audioWorklet.addModule(`data:text/javascript,${encodeURIComponent(codigo)}`);
  const graba = new AudioWorkletNode(ctx, '__llave', { numberOfOutputs: 0, channelCount: 1, channelCountMode: 'explicit' });
  const soltar = () => new Promise(s => { graba.port.onmessage = (m) => s(m.data); graba.port.postMessage(0); });
  const uno = new ConstantSourceNode(ctx, { offset: 1 }), g = e.masterGains[0]; uno.connect(g); uno.start(); g.connect(graba);
  const deLaWeb = e.seguirLaLlave.bind(e), giros = [];
  /** Que pasen `s` segundos de sonido desde la última vez que se giró: en Firefox, el motor tarda más de un segundo en arrancar. */
  const quePasen = async (s) => { while (ctx.currentTime < giros.at(-1).t + s) await espera(20); };
  const cada = (f) => () => { const si = isEncendido(); for (const { gain } of e.masterGains) f(gain, si ? 1 : 0, si, ctx.currentTime); };
  const maneras = {
    publicada: deLaWeb,
    // La de hasta F1h2e: quitar lo programado y fijar el valor leído
    'fijar lo leído': cada((p, v, si, t) => { p.cancelScheduledValues(t); p.setValueAtTime(p.value, t); p.setTargetAtTime(v, si ? t + 0.3 : t, si ? 0.25 : 0.05); }),
    'fijar lo leído, 50 ms': cada((p, v, si, t) => { t += 0.05; p.cancelScheduledValues(t); p.setValueAtTime(p.value, t); p.setTargetAtTime(v, si ? t + 0.3 : t, si ? 0.25 : 0.05); }),
    // Sin fijar nada: cada rampa sigue desde donde vaya la anterior
    'seguir': cada((p, v, si, t) => { p.cancelScheduledValues(t); p.setTargetAtTime(v, si ? t + 0.3 : t, si ? 0.25 : 0.05); }),
    'seguir, 50 ms': cada((p, v, si, t) => { t += 0.05; p.cancelScheduledValues(t); p.setTargetAtTime(v, si ? t + 0.3 : t, si ? 0.25 : 0.05); }),
    'seguir, 100 ms': cada((p, v, si, t) => { t += 0.1; p.cancelScheduledValues(t); p.setTargetAtTime(v, si ? t + 0.3 : t, si ? 0.25 : 0.05); })
  };
  const girar = () => {
    const a0 = performance.now(), va = !isEncendido();
    document.dispatchEvent(new CustomEvent('synth:alternarEncendido'));
    const giro = giros.at(-1); giro.va = va; if (va) { const t = ctx.currentTime, d = performance.now(); (async () => { while (ctx.currentTime <= t) await espera(5); giro.arranca = performance.now() - d; })(); } giro.tarea = performance.now() - a0;
  };
  const res = {};
  for (const nombre of SOLO.split(';')) {
    e.seguirLaLlave = () => {
      const t = ctx.currentTime; giros.push({ t, leido: g.gain.value }); maneras[nombre]();
      queueMicrotask(() => graba.port.postMessage(t || 1e-9));
    };
    const casos = res[nombre] = {};
    for (const [caso, pausa] of [['de una en una', 700], ...[0, 15, 50, 120, 200, 300].map(p => [`apagar y encender a los ${p} ms`, p]), ...[100, 330, 500].map(p => [`encender y apagar a los ${p} ms`, -p])]) {
      const filas = casos[caso] = [], veces = pausa === 700 ? GIROS : Math.ceil(GIROS / 2);
      for (let v = 0; v < veces; v++) {
        giros.length = 0; await soltar();
        if (pausa >= 0) { girar(); await espera(pausa + (pausa ? 7 * (v % 5) : 0)); girar(); }
        else { girar(); await espera(700); giros.length = 0; girar(); await quePasen(-pausa / 1000 - 0.05); await espera(50 + 7 * (v % 5)); girar(); await espera(900); const mios = giros.slice(); girar(); giros.splice(0, giros.length, ...mios); }
        await quePasen(1.9);
        const [x, de, reloj] = await soltar(), en = (t) => Math.min(x.length - 1, Math.max(0, Math.round(t * fs) - de));
        const mios = giros.slice(0, 2).map((q, i) => {
          const a = en(q.t), b = i ? (pausa < 0 ? Math.min(x.length, a + fs * 0.6) : x.length) : en(giros[1].t); let m = 0, donde = 0;
          for (let k = Math.max(1, a); k < b; k++) { const s = Math.abs(x[k] - x[k - 1]); if (s > m) [m, donde] = [s, k]; }
          const r = reloj.find(([t]) => Math.abs(t - (q.t || 1e-9)) < 1e-6);
          return { va: q.va, salto: m, ms: (donde - a) / fs * 1000, de: x[donde - 1], a: x[donde], error: q.leido - x[a], tarea: q.tarea, arranca: q.arranca, reloj: r ? (r[1] - r[0]) * 1000 : NaN };
        });
        filas.push(mios);
      }
    }
  }
  return res;
}, [SOLO, +GIROS, process.env.NAVEGADOR === 'webkit']);
const peor = (v) => Math.max(...v.map(Math.abs)), num = (v) => v.toFixed(4);
for (const [nombre, casos] of Object.entries(r)) {
  console.log(`\n== ${nombre}`);
  for (const [caso, filas] of Object.entries(casos)) {
    const todos = filas.flat();
    const lado = (si) => { const f = todos.filter(q => q.va === si); return `${si ? 'encender' : 'apagar'} ${num(peor(f.map(q => q.salto)))} (saltan ${f.filter(q => q.salto > 0.003).length} de ${f.length})`; };
    console.log(`${caso.padEnd(34)} ${lado(false)}   ${lado(true)}   leído − real ${num(peor(todos.map(q => q.error)))}   tarea ${peor(todos.map(q => q.tarea)).toFixed(0)} ms   reloj ${peor(todos.map(q => q.reloj || 0)).toFixed(0)} ms   arranca en ${peor(todos.map(q => q.arranca || 0)).toFixed(0)} ms`);
    if (DETALLE) for (const q of todos.filter(z => z.salto > 0.003)) console.log(`     ${q.va ? 'encender' : 'apagar'}: a ${q.ms.toFixed(1)} ms, de ${q.de.toFixed(4)} a ${q.a.toFixed(4)}`);
  }
}
if (errores.length) console.log('errores:', [...new Set(errores)].join(' | ').slice(0, 400));
await cerrar(); process.exit(0);
