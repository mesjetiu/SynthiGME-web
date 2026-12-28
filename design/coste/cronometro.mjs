// Un cronómetro dentro del hilo del sonido, para abriendo.mjs: cuánto tarda cada módulo en crearse, y cada process(), desde el primero.
// El reloj es un hilo aparte que escribe la hora, en microsegundos, en una memoria compartida.
const CAMPOS = 6, TOPE = 1 << 20;

/** En el hilo del sonido, antes que ningún módulo: cada clase que se apunta, envuelta. */
const ENVOLVER = () => {
  const registrar = globalThis.registerProcessor, R = globalThis.__r = { t: new Int32Array(2), ev: new Int32Array(6), tope: 1, nombres: [], id: 0, nace: 0 };
  R.apunta = (que, id, vez, a) => { const b = Atomics.load(R.t, 0), k = (R.t[1]++ % R.tope) * 6; R.ev[k] = que; R.ev[k + 1] = id; R.ev[k + 2] = vez; R.ev[k + 3] = a; R.ev[k + 4] = b; R.ev[k + 5] = currentFrame; };
  globalThis.registerProcessor = (nombre, clase) => {
    const que = R.nombres.push(nombre) - 1;
    registrar(nombre, new Function('clase', 'R', 'que', `return class extends clase {
      constructor(o) { const a = Atomics.load(R.t, 0); super(o); this.__id = ++R.id; this.__vez = 0; R.apunta(que, this.__id, 0, a); }
      process(e, s, p) { const a = Atomics.load(R.t, 0), v = super.process(e, s, p); R.apunta(que, this.__id, ++this.__vez, a); return v; } }`)(clase, R, que));
  };
  registrar('__reloj', class extends AudioWorkletProcessor {
    constructor({ processorOptions: o }) { super(); R.t = new Int32Array(o.t); R.ev = new Int32Array(o.ev); R.tope = R.ev.length / 6; this.port.postMessage(R.nombres); }
    process() { return false; }
  });
};

export const ANTES_DE_LA_PAGINA = `(${(fuente) => {
  const mete = AudioWorklet.prototype.addModule, hechos = new WeakMap();
  AudioWorklet.prototype.addModule = async function (...a) {
    // Todos esperan al envoltorio, no solo el primero: el que se registre antes suena igual, pero no se cuenta
    if (!hechos.has(this)) hechos.set(this, mete.call(this, URL.createObjectURL(new Blob([fuente], { type: 'text/javascript' }))));
    await hechos.get(this);
    return mete.apply(this, a);
  };
}})(${JSON.stringify(`(${ENVOLVER})()`)})`;
/** Con la página aislada, el reloj va de 5 en 5 µs; sin aislar, de 100 en 100. */
export const CABECERAS = { 'Cross-Origin-Opener-Policy': 'same-origin', 'Cross-Origin-Embedder-Policy': 'require-corp' };

/** Pone el reloj en marcha. Devuelve cómo recoger lo apuntado desde la última vez: [módulo, nodo, vez (0, al crearse), empieza, acaba, muestra], en ms de Date.now(). */
export async function cronometrar(page) {
  const nombres = await page.evaluate(async ({ CAMPOS, TOPE }) => {
    const t = new SharedArrayBuffer(8), ev = new SharedArrayBuffer(CAMPOS * 4 * TOPE), T = new Int32Array(t), EV = new Int32Array(ev);
    const w = window.__hiloReloj = new Worker(URL.createObjectURL(new Blob([`onmessage = ({ data }) => { const t = new Int32Array(data[0]), d = performance.timeOrigin - data[1]; for (;;) Atomics.store(t, 0, (performance.now() + d) * 1000 | 0); }`], { type: 'text/javascript' })));
    const cero = Date.now(); w.postMessage([t, cero]);
    let leidos = 0;
    window.__crono = () => { const n = Atomics.load(T, 1), l = []; for (let i = leidos; i < n; i++) { const k = (i % TOPE) * CAMPOS; l.push(EV[k], EV[k + 1], EV[k + 2], EV[k + 3], EV[k + 4], EV[k + 5]); } leidos = n; return { cero, l: l.join() }; };
    const c = window._synthApp.engine.audioCtx, n = new AudioWorkletNode(c, '__reloj', { numberOfInputs: 0, processorOptions: { t, ev } });
    return new Promise(r => { n.port.onmessage = (e) => r(e.data); n.connect(c.destination); });
  }, { CAMPOS, TOPE });
  return async () => {
    const { cero, l } = await page.evaluate(() => window.__crono()), n = l.split(',').map(Number), sale = [];
    for (let i = 0; i + 5 < n.length; i += 6) sale.push({ que: nombres[n[i]], id: n[i + 1], vez: n[i + 2], a: cero + n[i + 3] / 1000, b: cero + n[i + 4] / 1000, bloque: n[i + 5] / 128 });
    return sale;
  };
}
