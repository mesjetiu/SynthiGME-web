// La carga entera en un móvil de verdad, por la depuración remota de su Chrome (antes: adb forward tcp:9223
// localabstract:chrome_devtools_remote; y para una carpeta de aquí, adb reverse tcp:8123 tcp:8123, que en 127.0.0.1 no toca
// los datos del sitio publicado). Pestaña nueva, que se cierra al acabar.
//   node design/primera-visita/carga_movil.mjs <url> <pasadas> [frio|guardada] [salida]
//   guardada: con el service worker puesto, como quien vuelve; frio: sin él ni caché. Con salida, los fotogramas de la última pasada.
// De cada pasada: el primer dibujo, cuándo llega cada panel, los fotogramas que pinta el worker y sus huecos, y la escena.
import fs from 'node:fs/promises';
import { execSync } from 'node:child_process';
const [url, pasadas = '3', modo = 'guardada', salida] = process.argv.slice(2);
const CDP = process.env.CDP || 'http://127.0.0.1:9223';
const ws = new WebSocket((await (await fetch(`${CDP}/json/version`)).json()).webSocketDebuggerUrl);
await new Promise((ok, mal) => { ws.onopen = ok; ws.onerror = mal; });
let n = 0; const pend = new Map(); let oir = () => {};
ws.onmessage = (m) => { const d = JSON.parse(m.data); if (!d.id) return oir(d); const p = pend.get(d.id); pend.delete(d.id); return d.error ? p?.mal(new Error(d.error.message)) : p?.ok(d.result); };
const mandar = (method, params = {}, sessionId) => new Promise((ok, mal) => { const id = ++n; pend.set(id, { ok, mal }); setTimeout(() => mal(new Error(`${method} no contesta`)), 20000).unref(); ws.send(JSON.stringify({ id, method, params, sessionId })); });
const esperar = (ms) => new Promise(r => setTimeout(r, ms));

/** En la página: cuándo se enciende cada pieza, las tareas largas y lo que cuente el worker. */
const espia = () => {
  const m = window.__m = { tapada: false, piezas: {}, pintados: [], largas: [], mandos: [] };
  const ya = () => Math.round(performance.now());
  new BroadcastChannel('medida').onmessage = (e) => m.pintados.push(...e.data.map(t => Math.round(t - performance.timeOrigin)));
  new PerformanceObserver(l => l.getEntries().forEach(e => m.largas.push([Math.round(e.startTime), Math.round(e.duration)]))).observe({ type: 'longtask', buffered: true });
  new PerformanceObserver(l => l.getEntries().forEach(e => { m[e.name] = Math.round(e.startTime); })).observe({ type: 'paint', buffered: true });
  new MutationObserver(l => l.forEach(({ target: el }) => {
    if (el.dataset?.pieza && el.classList.contains('lista')) m.piezas[el.dataset.pieza] ??= ya();
    if (el.id === 'splash' && el.classList.contains('splash--viva')) m.viva ??= ya();
    if (el.id === 'splash' && el.classList.contains('splash--hidden')) m.fuera ??= ya();
  })).observe(document, { subtree: true, attributes: true, attributeFilter: ['class'] });
  document.addEventListener('visibilitychange', () => { m.tapada ||= document.hidden; });
  document.addEventListener('synth:escenaLista', (e) => { m.escena = ya(); m.motivo = e.detail.motivo; });
};
/**
 * El worker, contando cuándo pinta cada fotograma (empieza por borrar): se le pone delante otro que lo carga. Pararlo desde
 * fuera para mirarlo (Target.setAutoAttach) dejaba la página colgada en el móvil.
 */
const espiaDelWorker = () => {
  const Antes = window.Worker;
  const dentro = (url) => {
    const c = new BroadcastChannel('medida'); const P = OffscreenCanvasRenderingContext2D.prototype; const borrar = P.clearRect; let v = [];
    P.clearRect = function (...a) { v.push(performance.timeOrigin + performance.now()); if (v.length > 4) { c.postMessage(v); v = []; } return borrar.apply(this, a); };
    const cola = []; self.onmessage = (e) => cola.push(e);
    import(url).then(() => cola.forEach(e => self.onmessage(e)));
  };
  window.Worker = function (url, o) {
    if (!String(url).includes('cargaViva')) return new Antes(url, o);
    return new Antes(URL.createObjectURL(new Blob([`(${dentro})(${JSON.stringify(new URL(url, location.href).href)})`], { type: 'text/javascript' })), { type: 'module' });
  };
};

/**
 * Una pestaña nueva y vacía. En el Chrome de Android, la que abre CDP dice estar a la vista pero no recibe ni un fotograma,
 * y la carga no acaba nunca: con MOVIL=<serie de adb> la abre el sistema, como un enlace cualquiera.
 */
async function pestaña() {
  if (!process.env.MOVIL) return (await mandar('Target.createTarget', { url: 'about:blank' })).targetId;
  const vacia = new URL(`vacia.html?${Date.now()}`, url).href;
  execSync(`adb -s ${process.env.MOVIL} shell am start -a android.intent.action.VIEW -d '${vacia}' --ez create_new_tab true -n com.android.chrome/com.google.android.apps.chrome.Main`, { stdio: 'ignore' });
  for (let i = 0; i < 40; i++) {
    const esa = (await mandar('Target.getTargets')).targetInfos.find(t => t.url === vacia);
    if (esa) { await esperar(1200); return esa.targetId; }
    await esperar(250);
  }
  throw new Error('la pestaña no se abre');
}

async function pasada(conFotos) {
  // ANTES='orden': lo que haya que hacer antes de cada una (traer Chrome delante, esperar a que no lo estén tocando)
  if (process.env.ANTES) execSync(process.env.ANTES, { stdio: 'ignore' });
  const targetId = await pestaña();
  const { sessionId } = await mandar('Target.attachToTarget', { targetId, flatten: true });
  const pag = (metodo, p) => mandar(metodo, p, sessionId);
  const fotos = [];
  oir = ({ method, params, sessionId: de }) => {
    if (method === 'Page.screencastFrame' && de === sessionId) {
      fotos.push([params.metadata.timestamp * 1000, params.data]);
      pag('Page.screencastFrameAck', { sessionId: params.sessionId }).catch(() => {});
    }
  };
  try {
    await pag('Page.enable'); await pag('Network.enable'); await pag('Performance.enable');
    if (modo === 'frio') { await pag('Network.setBypassServiceWorker', { bypass: true }); await pag('Network.setCacheDisabled', { cacheDisabled: true }); }
    await pag('Page.addScriptToEvaluateOnNewDocument', { source: `(${espia})(); (${espiaDelWorker})();` });
    if (conFotos) await pag('Page.startScreencast', { format: 'jpeg', quality: 60, maxWidth: 500, maxHeight: 500 });
    await pag('Page.navigate', { url });
    const mirar = async (expression) => (await pag('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })).result.value;
    const fin = Date.now() + 40000; let lista = false;
    while (Date.now() < fin && !(lista = await mirar('!!window.synthEscenaLista').catch(() => false))) await esperar(400);
    if (!lista) throw new Error(`la escena no llega: ${await mirar('JSON.stringify([document.visibilityState, window.__m.tapada, window.__m.piezas, window.__synthVistaHibrida?.carga?.()])').catch(e => e.message)}`);
    await esperar(800);
    const m = await mirar('({ ...window.__m, origen: performance.timeOrigin, version: window.__synthBuildVersion, sw: !!navigator.serviceWorker?.controller, forma: innerWidth + "x" + innerHeight + "@" + devicePixelRatio })');
    const { metrics } = await pag('Performance.getMetrics');
    m.hilo = Math.round(1000 * metrics.find(x => x.name === 'TaskDuration').value);
    if (conFotos) { await pag('Page.stopScreencast'); m.fotos = fotos.map(([t, d]) => [Math.round(t - m.origen), d]); }
    return m;
  } finally {
    await mandar('Target.closeTarget', { targetId }).catch(() => {});
  }
}

const escenas = []; const hilos = [];
let fallos = 0;
for (let i = 0; i < +pasadas; i++) {
  const m = await pasada(!!salida && i === +pasadas - 1).catch(e => ({ tapada: e.message }));
  // La ha tapado o cerrado quien lleva el móvil: no vale, y se repite
  if (m.tapada) { console.log(`no vale: ${m.tapada}`); if (++fallos > 4) break; i--; await esperar(5000); continue; }
  const p = m.pintados.filter(t => t < (m.fuera ?? Infinity)).sort((a, b) => a - b);
  const huecos = p.slice(1).map((t, k) => [t - p[k], p[k]]).filter(([h]) => h > 100).sort((a, b) => b[0] - a[0]);
  console.log(`${modo} ${i + 1} · ${m.version} ${m.forma} sw:${m.sw}
  primer dibujo ${m['first-contentful-paint']} · viva ${m.viva} · se va ${m.fuera} · escena ${m.escena} (${m.motivo}) · hilo ${m.hilo}
  piezas ${Object.entries(m.piezas).map(([k, t]) => `${k.replace('panel-', 'p')}:${t}`).join(' ')}
  worker: ${p.length} fotogramas, de ${p[0]} a ${p.at(-1)}; huecos de más de 100 ms: ${huecos.slice(0, 6).map(([h, t]) => `${h} en ${t}`).join(', ') || 'ninguno'}
  tareas largas (>200): ${m.largas.filter(x => x[1] > 200).map(x => `${x[1]} en ${x[0]}`).join(', ')}`);
  escenas.push(m.escena); hilos.push(m.hilo);
  if (m.fotos) {
    await fs.mkdir(salida, { recursive: true });
    for (const [t, d] of m.fotos) if (t >= 0) await fs.writeFile(`${salida}/${String(t).padStart(6, '0')}.jpg`, Buffer.from(d, 'base64'));
    console.log(`  ${m.fotos.length} fotos, de ${m.fotos[0]?.[0]} a ${m.fotos.at(-1)?.[0]}`);
  }
  await esperar(1500);
}
const mediana = (v) => [...v].sort((a, b) => a - b)[v.length >> 1];
console.log(`MEDIANAS ${modo}: escena ${mediana(escenas)}, hilo ${mediana(hilos)}`);
ws.close();
