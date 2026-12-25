#!/usr/bin/env node
// De qué capa son las teselas que pinta la tarjeta en la vuelta con doble toque, en un móvil por la
// depuración remota (adb forward tcp:9223 localabstract:chrome_devtools_remote; Chrome delante, apaisado).
// Abre la web en una pestaña nueva y, por cada panel de PANEL: doble toque para acercarse, espera,
// doble toque para volver. Mientras, graba una traza con `disabled-by-default-cc.debug` (las teselas
// llevan su capa) y, con el dominio LayerTree, apunta las capas antes y después de cada vuelta (tamaño,
// elemento, escala, paintCount). Apunta también, fotograma a fotograma, la escala y las clases de
// #viewportInner durante la vuelta (¿llega `piezas-fuera` a tiempo?).
// Uso:  node design/zoom-general/capas_vuelta.mjs <url> <salida.json>
//       PANEL=panel-2,panel-1,panel-3   ESPERA=1000   CDP=http://127.0.0.1:9223
// Luego: node --max-old-space-size=8000 design/zoom-general/capas_vuelta_leer.mjs <salida.json>
import { writeFile } from 'node:fs/promises';

const [URL_WEB, SALIDA] = process.argv.slice(2);
if (!URL_WEB || !SALIDA) { console.error('uso: capas_vuelta.mjs <url> <salida.json>'); process.exit(2); }
const CDP = process.env.CDP || 'http://127.0.0.1:9223';
const PANELES = (process.env.PANEL || 'panel-2,panel-1,panel-3').split(',');
const ESPERA = Number(process.env.ESPERA || 1000);

async function conectar(ws) {
  const s = new WebSocket(ws);
  await new Promise((ok, mal) => { s.onopen = ok; s.onerror = mal; });
  let id = 0; const pend = new Map(), oyentes = new Map();
  s.onmessage = (m) => { const d = JSON.parse(m.data);
    if (d.id && pend.has(d.id)) { const { ok, mal } = pend.get(d.id); pend.delete(d.id); d.error ? mal(new Error(`${d.error.message} ${d.error.data || ''}`)) : ok(d.result); }
    else if (d.method) oyentes.get(d.method)?.(d.params); };
  return { send: (method, params = {}) => new Promise((ok, mal) => { const i = ++id; pend.set(i, { ok, mal }); s.send(JSON.stringify({ id: i, method, params })); }),
    on: (m, f) => oyentes.set(m, f), close: () => s.close() };
}
const esperar = (ms) => new Promise(r => setTimeout(r, ms));

const version = await (await fetch(`${CDP}/json/version`)).json();
const nav = await conectar(version.webSocketDebuggerUrl);
console.log(`Chrome ${version.Browser}`);
const { targetId } = await nav.send('Target.createTarget', { url: URL_WEB });
await nav.send('Target.activateTarget', { targetId });
const pag = await conectar(`${CDP.replace(/^http/, 'ws')}/devtools/page/${targetId}`);
await pag.send('Network.enable');
await pag.send('Network.setBypassServiceWorker', { bypass: true });
await pag.send('Page.reload', { ignoreCache: true });
const evaluar = async (expr) => {
  const r = await pag.send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
  return r.result.value;
};
const esperarA = async (expr, ms = 180000) => {
  const fin = Date.now() + ms;
  while (Date.now() < fin) { if (await evaluar(expr).catch(() => false)) return; await esperar(500); }
  throw new Error(`no llega: ${expr}`);
};

let capas = [];
const vistasTodas = new Map();          // id → la capa la primera vez que sale, para las que nacen y mueren en medio
pag.on('LayerTree.layerTreeDidChange', (p) => {
  if (!p.layers) return;
  capas = p.layers;
  for (const c of p.layers) if (!vistasTodas.has(c.layerId)) vistasTodas.set(c.layerId, { ...c, visto: Date.now() });
});
const nodos = new Map();
const quien = async (backendNodeId) => {
  if (!backendNodeId) return '';
  if (nodos.has(backendNodeId)) return nodos.get(backendNodeId);
  const n = (await pag.send('DOM.describeNode', { backendNodeId }).catch(() => null))?.node;
  let q = '';
  if (n) {
    const at = {}; for (let i = 0; i < (n.attributes || []).length; i += 2) at[n.attributes[i]] = n.attributes[i + 1];
    q = `<${n.localName}${at.id ? '#' + at.id : ''}${at.class ? '.' + at.class.trim().split(/\s+/).join('.') : ''}>`;
  }
  nodos.set(backendNodeId, q);
  return q;
};
const foto = async () => {
  const r = [];
  for (const c of capas) {
    r.push({ id: c.layerId, padre: c.parentLayerId, w: c.width, h: c.height, dibuja: c.drawsContent, invisible: !!c.invisible,
      pintada: c.paintCount, escala: c.transform ? Math.hypot(c.transform[0], c.transform[1]) : 1,
      x: c.offsetX, y: c.offsetY, nodo: await quien(c.backendNodeId) });
  }
  return r;
};

const salida = { url: URL_WEB, chrome: version.Browser, vueltas: [] };
try {
  await esperarA(`!!(window.__synthContador && document.querySelectorAll('.panel').length >= 7)`);
  await evaluar(`document.querySelectorAll('.toast, .orientation-hint').forEach(e => e.remove())`);
  const apartarDialogo = async () => {
    const d = await evaluar(`(() => { const o = document.querySelector('.confirm-dialog-overlay--visible');
      if (!o) return ''; o.classList.remove('confirm-dialog-overlay--visible'); o.inert = true;
      return o.querySelector('.confirm-dialog__title')?.textContent || '(sin título)'; })()`);
    if (d) console.log(`diálogo abierto, apartado: «${d}»`);
  };
  await apartarDialogo();
  await esperarA(`(() => { const e = window.__synthVistaHibrida?.estado(); return !!(e?.fondosListos && e.alDia === 11 && !e.borradores); })()`);
  salida.ventana = await evaluar(`[innerWidth, innerHeight, devicePixelRatio].join(' ')`);
  salida.version = await evaluar(`document.querySelector('[data-version], .app-version')?.textContent || window.__SYNTH_VERSION__ || ''`).catch(() => '');
  console.log(`ventana ${salida.ventana} ${salida.version}`);
  await esperar(3000);
  await apartarDialogo();
  await pag.send('DOM.enable');
  await pag.send('DOM.getDocument', { depth: -1 });
  await pag.send('LayerTree.enable');

  const puntoLibre = (id) => evaluar(`(() => {
    const p = document.getElementById(${JSON.stringify(id)});
    const r = p.getBoundingClientRect();
    const fuera = 'button, input, select, textarea, a, .knob, .knob-inner, .knob-cap, .knob-wrap, .slider, .switch, .toggle, .fader, '
      + '.output-fader, .output-channel__slider, .output-channel__switch, .synth-toggle, .pin-btn, .matrix-cell, .joystick-pad, '
      + '.joystick-handle, .panel7-joystick-pad, .panel7-seq-switch, .panel7-seq-button, .panel-zoom-btn, [role="button"], '
      + '[role="slider"], [draggable="true"], [data-prevent-pan="true"], .rotary-switch, .output-channel__slider-wrap';
    for (let fy = 0.05; fy < 0.95; fy += 0.04) for (let fx = 0.05; fx < 0.95; fx += 0.04) {
      const x = r.left + r.width * fx, y = r.top + r.height * fy;
      if (x < 20 || y < 20 || x > innerWidth - 20 || y > innerHeight - 20) continue;
      const el = document.elementFromPoint(x, y);
      if (el && p.contains(el) && !el.closest(fuera)) return { x, y };
    }
    return null;
  })()`);
  const veces = () => evaluar(`window.__synthNavState.scale / window.__synthNavState.escalaDeEncaje()`);
  const toque = async ({ x, y }) => {
    await pag.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y, id: 0 }] });
    await pag.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  };
  const dobleToque = async (p) => { await toque(p); await esperar(90); await toque(p); };
  // Fotograma a fotograma: escala y clases de #viewportInner y de los paneles (cuántos en-lienzo)
  const vigilar = (ms) => evaluar(`new Promise((fin) => {
    const inner = document.getElementById('viewportInner'), t0 = performance.now(), r = [];
    const paso = (a) => {
      const e = window.__synthVistaHibrida?.estado() || {};
      const m = /scale\\(([\\d.]+)/.exec(inner.style.transform || '') || /matrix\\(([\\d.]+)/.exec(inner.style.transform || '');
      r.push({ t: Math.round(a - t0), x: +(window.__synthNavState.scale / window.__synthNavState.escalaDeEncaje()).toFixed(3),
        tr: m ? +(+m[1]).toFixed(4) : inner.style.transform.slice(0, 30),
        clases: [...inner.classList].join(' '), enLienzo: document.querySelectorAll('#viewportInner > .panel.en-lienzo').length,
        estado: [e.moviendo && 'moviendo', e.enseñando && 'enseñando', e.telon && 'telón'].filter(Boolean).join(',') });
      if (a - t0 < ${ms}) requestAnimationFrame(paso); else fin(r);
    };
    requestAnimationFrame(paso);
  })`);

  const trozos = [];
  let acabada; const traza = new Promise(r => { acabada = r; });
  nav.on('Tracing.dataCollected', (p) => trozos.push(...p.value));
  nav.on('Tracing.tracingComplete', () => acabada());
  await nav.send('Tracing.start', {
    transferMode: 'ReportEvents',
    traceConfig: { recordMode: 'recordUntilFull', traceBufferSizeInKb: Number(process.env.TRAZA_KB || 300000),
      includedCategories: ['blink.user_timing', 'cc', 'disabled-by-default-cc.debug', 'gpu', 'viz', 'disabled-by-default-devtools.timeline.frame'] }
  });

  try {
  for (let v = 0; v < PANELES.length; v++) {
    const PANEL = PANELES[v];
    const ida = await puntoLibre(PANEL);
    if (!ida) throw new Error(`no hay sitio libre en ${PANEL}`);
    const vigiladaIda = vigilar(ESPERA + 600);
    await evaluar(`performance.mark('ida-${v + 1}')`);
    // Acercarse es pasar de ×1,5 lo de antes: la vista de abrir es ×0,6 en la rama y ×1,0 en main
    const desde = await veces();
    for (let i = 0; i < 3 && await veces() < desde * 1.5; i++) { await dobleToque(ida); await esperar(700); }
    if (await veces() < desde * 1.5) throw new Error(`no se acerca a ${PANEL}`);
    await esperar(ESPERA);
    const fotogramasIda = await vigiladaIda;
    const cerca = await veces();
    const antes = await foto();
    const vuelta = await puntoLibre(PANEL);
    if (!vuelta) throw new Error(`no hay sitio libre en ${PANEL} ampliado`);
    const vigilado = vigilar(Number(process.env.VIGILA || 2500));
    // Un doble toque se pierde a veces: se repite, cada intento con su marca (vuelta-N, vuelta-N.2…)
    for (let intento = 1; intento <= 3; intento++) {
      await evaluar(`performance.mark('vuelta-${v + 1}${intento > 1 ? '.' + intento : ''}')`);
      await dobleToque(vuelta);
      await esperar(250);
      if (await veces() < cerca - 0.05) break;
      if (intento === 3) throw new Error(`no vuelve de ${PANEL}`);
    }
    const fotogramas = await vigilado;
    await esperar(800);
    const despues = await foto();
    const lejos = await veces();
    const intervalos = fotogramas.slice(1).map((f, i) => f.t - fotogramas[i].t);
    console.log(`vuelta ${v + 1} · ${PANEL}: ×${cerca.toFixed(2)} → ×${lejos.toFixed(2)} · peor fotograma ${Math.max(...intervalos)} ms`);
    salida.vueltas.push({ v: v + 1, panel: PANEL, cerca, lejos, fotogramasIda, fotogramas, antes, despues });
    await esperar(3000);
  }
  } catch (e) { console.error(`cortado: ${e.message}`); process.exitCode = 1; }
  await nav.send('Tracing.end');
  await traza;
  salida.traza = trozos;
  salida.capasVistas = [];
  for (const c of vistasTodas.values()) salida.capasVistas.push({ id: c.layerId, w: c.width, h: c.height, dibuja: c.drawsContent,
    escala: c.transform ? Math.hypot(c.transform[0], c.transform[1]) : 1, nodo: await quien(c.backendNodeId) });
  await writeFile(SALIDA, JSON.stringify(salida));
  console.log(`traza: ${trozos.length} sucesos en ${SALIDA}`);
} finally {
  await nav.send('Target.closeTarget', { targetId }).catch(() => {});
  pag.close(); nav.close();
}
