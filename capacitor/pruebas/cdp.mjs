/**
 * Lo mínimo para hablar con una página por el protocolo de depuración de Chrome:
 * la del APK (WebView) o la de Chrome en el mismo móvil. Playwright no se entiende
 * con un WebView.
 */
import { execFileSync } from 'node:child_process';

export const MOVIL = process.env.MOVIL;
/** Sin MOVIL (ensayo aquí) no hace nada. */
export const adb = (...a) => !MOVIL ? '' : execFileSync('adb', ['-s', MOVIL, ...a], { encoding: 'utf8', maxBuffer: 64e6 });
export const sh = (orden) => adb('shell', orden);
export const pausa = (ms) => new Promise(r => setTimeout(r, ms));

/**
 * @param {string} base - http://127.0.0.1:<puerto>
 * @param {(url: string) => boolean} vale - cuál de las páginas abiertas; las demás
 *   pueden ser pestañas de quien usa el móvil: ni se miran ni se escriben
 */
export async function conectar(base, vale, ms = 20000) {
  const fin = Date.now() + ms;
  let destino;
  while (!destino) {
    try { destino = (await (await fetch(`${base}/json`)).json()).find(p => p.type === 'page' && vale(p.url)); } catch { /* aún no */ }
    if (!destino && Date.now() > fin) throw new Error('no aparece la página');
    if (!destino) await pausa(300);
  }
  const ws = new WebSocket(destino.webSocketDebuggerUrl);
  await new Promise((r, e) => { ws.onopen = r; ws.onerror = () => e(new Error('no conecta')); });
  let id = 0;
  const esperan = new Map();
  ws.onmessage = ({ data }) => {
    const m = JSON.parse(data);
    const p = esperan.get(m.id);
    if (!p) return;
    esperan.delete(m.id);
    if (m.error) p.no(new Error(m.error.message)); else p.si(m.result);
  };
  const mandar = (method, params = {}, limite = 60000) => new Promise((si, no) => {
    const n = ++id;
    const t = setTimeout(() => { esperan.delete(n); no(new Error(`${method}: sin respuesta en ${limite} ms`)); }, limite);
    esperan.set(n, { si: (v) => { clearTimeout(t); si(v); }, no: (e) => { clearTimeout(t); no(e); } });
    ws.send(JSON.stringify({ id: n, method, params }));
  });
  /** Ejecuta una función en la página, como page.evaluate. */
  const evaluar = async (fn, arg, limite) => {
    const r = await mandar('Runtime.evaluate', {
      expression: `(${fn})(${JSON.stringify(arg) ?? ''})`, awaitPromise: true, returnByValue: true, userGesture: true
    }, limite);
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
    return r.result.value;
  };
  return { mandar, evaluar, cerrar: () => ws.close() };
}

/** En la página: la aplicación, arrancada del todo. */
export const lista = async () => {
  const fin = performance.now() + 60000;
  while (!(window._synthApp?.largeMatrixControl?.pinesPuestos && document.getElementById('btnSala'))) {
    if (performance.now() > fin) throw new Error('la aplicación no arranca');
    await new Promise(r => setTimeout(r, 100));
  }
  return Math.round(performance.now());
};

/** En la página: un oscilador a la salida 1, y un analizador en el máster. */
export const sonar = async () => {
  const app = window._synthApp;
  await app.ensureAudio();
  const { sourceMap, destMap } = app._panel3Routing;
  const de = (mapa, que) => [...mapa].find(([, v]) => Object.entries(que).every(([k, x]) => v[k] === x))[0];
  const f = de(sourceMap, { kind: 'panel3Osc', oscIndex: 0, channelId: 'sineSaw' }), c = de(destMap, { kind: 'outputBus', bus: 1 });
  if (!app.largeMatrixAudio.pinesPuestos().some(p => String(p).includes(`${f},${c}`))) app.largeMatrixAudio.getPinElement(f, c).click();
  const osc = app._oscillatorUIs['panel3-osc-1'];
  osc.knobs[2].setValue(0.5);   // seno
  osc.knobs[6].setValue(5);     // frecuencia
  const canal = app._outputFadersModule.channels[0];
  canal.ponerEncendido(true);
  canal.ponerNivel(6);
  const ctx = app.engine.audioCtx;
  const oido = window.__oido ??= new AnalyserNode(ctx, { fftSize: 2048 });
  app.engine.merger.connect(oido);
  await new Promise(r => setTimeout(r, 800));
  window.__nivel ??= () => {
    const d = new Float32Array(2048);
    oido.getFloatTimeDomainData(d);
    return Math.sqrt(d.reduce((a, x) => a + x * x, 0) / d.length);
  };
  return { estado: ctx.state, eficaz: +window.__nivel().toFixed(4), pines: app.largeMatrixAudio.pinesPuestos() };
};
