#!/usr/bin/env node
// Las capas que pinta Chrome (las del DOM que van aparte, con sus teselas) en un móvil, por la
// depuración remota: abre la web, espera a que la vista híbrida esté lista y lista las capas que
// pintan contenido, de mayor a menor, con el elemento que las crea y por qué van aparte.
// Opcional: ACERCAR=panel-1 se acerca a un panel y vuelve, y lista también allí.
// Uso:  node design/zoom-general/capas_movil.mjs <url>     (CDP=http://127.0.0.1:9223)
const [URL_WEB] = process.argv.slice(2);
const CDP = process.env.CDP || 'http://127.0.0.1:9223';
async function conectar(ws) {
  const s = new WebSocket(ws);
  await new Promise((ok, mal) => { s.onopen = ok; s.onerror = mal; });
  let id = 0; const pend = new Map(), oyentes = new Map();
  s.onmessage = (m) => { const d = JSON.parse(m.data);
    if (d.id && pend.has(d.id)) { const { ok, mal } = pend.get(d.id); pend.delete(d.id); d.error ? mal(new Error(d.error.message)) : ok(d.result); }
    else if (d.method) oyentes.get(d.method)?.(d.params); };
  return { send: (method, params = {}) => new Promise((ok, mal) => { const i = ++id; pend.set(i, { ok, mal }); s.send(JSON.stringify({ id: i, method, params })); }),
    on: (m, f) => oyentes.set(m, f), close: () => s.close() };
}
const esperar = (ms) => new Promise(r => setTimeout(r, ms));
const version = await (await fetch(`${CDP}/json/version`)).json();
const nav = await conectar(version.webSocketDebuggerUrl);
const { targetId } = await nav.send('Target.createTarget', { url: URL_WEB });
await nav.send('Target.activateTarget', { targetId });
const pag = await conectar(`${CDP.replace(/^http/, 'ws')}/devtools/page/${targetId}`);
const evaluar = async (expr) => { const r = await pag.send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.text); return r.result.value; };
let capas = [];
pag.on('LayerTree.layerTreeDidChange', (p) => { if (p.layers) capas = p.layers; });
try {
  const fin = Date.now() + 90000;
  while (Date.now() < fin && !(await evaluar(`(() => { const e = window.__synthVistaHibrida?.estado(); return !!(e?.fondosListos && e.alDia === 11 && !e.borradores); })()`).catch(() => false))) await esperar(500);
  await evaluar(`document.querySelectorAll('.toast, .orientation-hint').forEach(e => e.remove())`);
  await pag.send('DOM.enable');
  await pag.send('DOM.getDocument', { depth: -1 });
  await pag.send('LayerTree.enable');
  const listar = async (titulo) => {
    await esperar(2500);
    console.log(`\n=== ${titulo} · ventana ${await evaluar(`[innerWidth, innerHeight, devicePixelRatio].join(' ')`)} · ×${(await evaluar(`window.__synthNavState.scale / window.__synthNavState.escalaDeEncaje()`)).toFixed(2)}`);
    const con = capas.filter(c => c.drawsContent && !c.invisible).sort((a, b) => b.width * b.height - a.width * a.height);
    for (const c of con.slice(0, 25)) {
      let quien = '';
      if (c.backendNodeId) {
        const d = await pag.send('DOM.describeNode', { backendNodeId: c.backendNodeId }).catch(() => null);
        const n = d?.node;
        if (n) { const at = Object.fromEntries((n.attributes || []).reduce((r, v, i, a) => (i % 2 ? r : [...r, [v, a[i + 1]]]), []));
          quien = `<${n.localName}${at.id ? '#' + at.id : ''}${at.class ? '.' + at.class.trim().split(/\s+/).slice(0, 3).join('.') : ''}>`; }
      }
      const r = await pag.send('LayerTree.compositingReasons', { layerId: c.layerId }).catch(() => ({}));
      const t = c.transform ? ` escala ${Math.hypot(c.transform[0], c.transform[1]).toFixed(3)}` : '';
      console.log(`${String(c.width).padStart(6)}×${String(c.height).padEnd(6)}${t.padEnd(14)} ${quien || c.layerId} · ${(r.compositingReasonIds || []).join(',')} · pintada ${c.paintCount}`);
    }
  };
  await listar('vista de abrir');
  if (process.env.ACERCAR) {
    await evaluar(`window.__synthAnimateToPanel(${JSON.stringify(process.env.ACERCAR)})`); await esperar(1500);
    await listar(`acercado a ${process.env.ACERCAR}`);
    await evaluar(`window.__synthAnimateToPanel(null)`).catch(() => {}); await esperar(1500);
    await listar('de vuelta');
  }
} finally {
  await nav.send('Target.closeTarget', { targetId }).catch(() => {});
  pag.close(); nav.close();
}
