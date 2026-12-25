// Lo que hace falta para medir en el navegador lo que suena, en `window.S`: tocar los teclados, poner pines y mandos, y
// grabar el canal 1. Lo usan medir_teclados.mjs y recorrer.mjs.
export const ponerOido = (page) => page.evaluate(async () => {
  if (window.S) return;
  const app = window._synthApp;
  const { celdaDe } = await import('./assets/js/tutoriales/filas.js');
  const { mandosDe } = await import('./assets/js/sala/mandos.js');
  await app.ensureAudio();
  const ctx = app.engine.audioCtx;
  await ctx.resume();
  const matrices = { audio: 'largeMatrixAudio', control: 'largeMatrixControl' };
  const mandos = mandosDe(app);
  await ctx.audioWorklet.addModule(URL.createObjectURL(new Blob([`registerProcessor('graba', class extends AudioWorkletProcessor {
    process([e]) { this.port.postMessage(e[0]?.slice() ?? new Float32Array(128)); return true; } })`], { type: 'text/javascript' })));
  const espera = (ms) => new Promise(r => setTimeout(r, ms));
  const S = window.S = {
    app, espera, sr: ctx.sampleRate,
    pin(...que) { const c = celdaDe(que); app[matrices[que[0]]].ponerPin(c.r, c.c); },
    quita(...que) { const c = celdaDe(que); app[matrices[que[0]]].ponerPin(c.r, c.c, null); },
    m(nombre, v) { mandos.get(nombre).poner(v); },
    on(lado, nota, v = 100) { document.dispatchEvent(new CustomEvent('synth:keyboardMIDI', { detail: { keyboardId: `keyboard-${lado}`, type: 'noteon', note: nota, velocity: v, mano: 'medir' } })); },
    off(lado, nota) { document.dispatchEvent(new CustomEvent('synth:keyboardMIDI', { detail: { keyboardId: `keyboard-${lado}`, type: 'noteoff', note: nota, velocity: 0, mano: 'medir' } })); },
    /** Graba el canal 1 mientras dura `fn`. */
    async graba(fn, nodo = app.engine.outputBuses[0].outputNode) {
      const g = new AudioWorkletNode(ctx, 'graba', { numberOfInputs: 1, numberOfOutputs: 0 });
      const t = [];
      g.port.onmessage = (m) => t.push(m.data);
      nodo.connect(g);
      const marcas = [];
      await fn((que) => marcas.push([que, t.length * 128 / ctx.sampleRate]));
      await espera(50);
      nodo.disconnect(g);
      const x = new Float32Array(t.length * 128);
      t.forEach((b, i) => x.set(b, i * 128));
      return { x, marcas };
    },
    rms(x, a = 0, b = x.length / ctx.sampleRate) {
      const y = x.subarray(Math.round(a * ctx.sampleRate), Math.round(b * ctx.sampleRate));
      return Math.sqrt(y.reduce((s, v) => s + v * v, 0) / y.length);
    },
    db: (v) => +(20 * Math.log10(v + 1e-9)).toFixed(1),
    hz(x, a = 0, b = x.length / ctx.sampleRate) {
      const [i, f] = [Math.round(a * ctx.sampleRate), Math.round(b * ctx.sampleRate)];
      const c = [];
      for (let k = i + 1; k < f; k++) if (x[k - 1] <= 0 && x[k] > 0) c.push(k - 1 + x[k - 1] / (x[k - 1] - x[k]));
      return c.length < 2 ? 0 : +((c.length - 1) * ctx.sampleRate / (c.at(-1) - c[0])).toFixed(3);
    },
    /** Una nota de `ms`, y lo que se oye mientras y después. */
    async nota(lado, n, { v = 100, ms = 500, cola = 0 } = {}) {
      const { x } = await S.graba(async () => { S.on(lado, n, v); await espera(ms); S.off(lado, n); await espera(cola); });
      return x;
    },
    /** Cada `paso` segundos, los hercios. */
    curva: (x, paso) => Array.from({ length: Math.floor(x.length / ctx.sampleRate / paso) }, (_, i) => Math.round(S.hz(x, i * paso, (i + 1) * paso))),
    niveles: (x, paso) => Array.from({ length: Math.floor(x.length / ctx.sampleRate / paso) }, (_, i) => Math.round(S.db(S.rms(x, i * paso, (i + 1) * paso)))),
    /** Los armónicos de `f`, en dB sobre el primero. */
    arm(x, f, cuantos = 4, a = 0, b = x.length / ctx.sampleRate) {
      const y = x.subarray(Math.round(a * ctx.sampleRate), Math.round(b * ctx.sampleRate));
      const fuerza = (h) => {
        let [re, im] = [0, 0];
        for (let i = 0; i < y.length; i++) {
          const v = y[i] * (0.5 - 0.5 * Math.cos(2 * Math.PI * i / y.length));
          re += v * Math.cos(2 * Math.PI * h * i / ctx.sampleRate);
          im += v * Math.sin(2 * Math.PI * h * i / ctx.sampleRate);
        }
        return Math.hypot(re, im);
      };
      const uno = fuerza(f);
      return Array.from({ length: cuantos }, (_, n) => Math.round(20 * Math.log10(fuerza((n + 1) * f) / uno)));
    },
    /** Lo fuerte que hay en cada una de esas frecuencias (dB de pico), venga de donde venga. */
    en(x, fs, a = 0, b = x.length / ctx.sampleRate) {
      const y = x.subarray(Math.round(a * ctx.sampleRate), Math.round(b * ctx.sampleRate));
      return fs.map((f) => {
        let [re, im] = [0, 0];
        for (let i = 0; i < y.length; i++) {
          const v = y[i] * (0.5 - 0.5 * Math.cos(2 * Math.PI * i / y.length));
          re += v * Math.cos(2 * Math.PI * f * i / ctx.sampleRate);
          im += v * Math.sin(2 * Math.PI * f * i / ctx.sampleRate);
        }
        return S.db(4 * Math.hypot(re, im) / y.length);
      });
    },
    /** Lo mismo, de `f` en `f`: los `cuantos` primeros armónicos de lo que suena ahora. */
    async armonicos(f, cuantos = 8, ms = 600) {
      const { x } = await S.graba(() => espera(ms));
      return S.en(x, Array.from({ length: cuantos }, (_, i) => f * (i + 1))).map(Math.round);
    },
    /** Los hercios de cada tramo en que no cambian: las notas, una detrás de otra. */
    tramos(x, paso = 0.02) {
      const t = [];
      for (let i = 0; i * paso < x.length / ctx.sampleRate - paso; i++) {
        const hz = S.hz(x, i * paso, (i + 2) * paso);
        // En silencio no hay nota
        if (S.db(S.rms(x, i * paso, (i + 2) * paso)) < -60) continue;
        const u = t.at(-1);
        if (u && Math.abs(1200 * Math.log2(hz / u.hz)) < 25) u.n++; else t.push({ hz, n: 1, i });
      }
      return t.filter(u => u.n > 2).map(u => S.hz(x, (u.i + 1) * paso, (u.i + u.n) * paso));
    },
    /** Un botón del secuenciador, el de verdad: vale también en la web compilada. */
    boton(b) { document.querySelector(`[data-pulsa="boton/${b}"]`).click(); },
    /** Los hercios del oscilador `n` solo, que va directo al canal 1 por su triángulo con el otro. */
    async solo(n, otro) {
      S.quita('audio', `osc/${otro}/triPulse`, 'salida/1');
      await espera(150);
      const { x } = await S.graba(() => espera(800));
      S.pin('audio', `osc/${otro}/triPulse`, 'salida/1');
      return S.hz(x);
    },
    cents: (a, b) => +(1200 * Math.log2(a / b)).toFixed(1),
    canal1() { S.pin('audio', 'osc/1/sineSaw', 'salida/1'); S.voz(1); S.m('salida/1/level', 7); S.m('salida/1/power', true); },
    voz(n, dial = 4.8) { S.m(`osc/${n}/sineLevel`, 6); S.m(`osc/${n}/frequency`, dial); }
  };
});
