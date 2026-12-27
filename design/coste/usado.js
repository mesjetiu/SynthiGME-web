// Al revés que existen.js: que el código haya corrido sin que existan los de verdad. Rehace en el mismo contexto lo que apuntó apuntar.mjs —los mismos nodos,
// con sus opciones, sus cables, sus parámetros y sus mensajes—, deja sonar un segundo cada sonido sin que salga nada, y lo tira. No toca la aplicación.
const callada = new GainNode(c, { gain: 0 }), aparte = new GainNode(c), un = (ms) => new Promise(r => setTimeout(r, ms)), dicho = [];
callada.connect(c.destination);
let n;
const tirar = () => { for (const x of n.slice(1)) { x.disconnect(); if (x instanceof AudioWorkletNode) { x.port.postMessage({ type: 'stop' }); x.connect(aparte); } else if (x instanceof AudioScheduledSourceNode) try { x.stop(); } catch { /* no había empezado */ } } };
for (const { id, nueva, lista, props } of APUNTADO) {
  if (nueva) { if (n) tirar(); n = [callada]; }
  const fallos = {}, ahora = c.currentTime, empieza = performance.now();
  const donde = (r) => { const [i, k] = String(r).split('.'); const x = n[i]; return k ? (x.parameters?.get(k) ?? x[k]) : x; };
  const trae = (x) => x === null || typeof x !== 'object' ? x : '$n' in x ? Number(x.$n) : '$u' in x ? undefined : '$r' in x ? donde(x.$r)
    : '$t' in x ? new globalThis[x.$t](x.v.map(trae)) : Array.isArray(x) ? x.map(trae) : Object.fromEntries(Object.entries(x).map(([k, v]) => [k, trae(v)]));
  for (const o of lista) try {
    const a = trae(o.a), hora = (x) => Math.max(ahora, x - o.t + ahora);
    if (o.que === 'nace') { const x = n[o.id] = o.con ? new globalThis[o.con](c, ...a) : c[o.por](...a); if (props[o.id - 1]) for (const [k, v] of Object.entries(props[o.id - 1])) { const y = trae(v); if (x[k] !== y) x[k] = y; } }
    else if (o.que === 'vale') donde(o.id).value = a;
    else if (o.que === 'dice') n[o.id].port.postMessage(a);
    else if (o.que === 'param') { const i = /^cancel/.test(o.k) ? 0 : 1; a[i] = hora(a[i]); donde(o.id)[o.k](...a); }
    else if (o.k === 'start' || o.k === 'stop') n[o.id][o.k](a.length ? hora(a[0]) : 0);
    else n[o.id][o.k](...a);
  } catch (e) { const k = `${o.que} ${o.k ?? ''} ${e.name}`; fallos[k] = (fallos[k] ?? 0) + 1; }
  dicho.push(`${id}: ${n.length - 1} nodos en ${(performance.now() - empieza).toFixed(0)} ms, fallos ${JSON.stringify(fallos)}`);
  await un(globalThis.CUANTO ?? 1000);
}
tirar();
window.__antes = dicho.join(' · ');
callada.disconnect(); await un(3000);
