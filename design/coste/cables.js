// Los cables del grafo de sonido, apuntados desde la página. Va detrás de APUNTAR (aplicacion.mjs), que dice de qué línea sale cada nodo. Lo usan quitando.mjs y ganancias.mjs.
/** Lo que se ejecuta en la página: apunta los cables con su salida y su entrada, y sabe quitar un nodo dejando pasar por derecho lo que le llega. */
export const CABLES = () => {
  const cables = window.__cables = new Map(), P = AudioNode.prototype, { connect, disconnect } = P;   // los de aplicacion.mjs, que siguen contando
  const de = (n) => { if (!cables.has(n)) cables.set(n, []); return cables.get(n); };
  P.connect = function (a, o = 0, i = 0) { const l = de(this); if (!l.some(c => c[0] === a && c[1] === o && c[2] === i)) l.push([a, o, i]); return connect.call(this, a, ...a instanceof AudioParam ? [o] : [o, i]); };
  P.disconnect = function (a, o, i) {
    const l = de(this);
    if (typeof a === 'number') cables.set(this, l.filter(c => c[1] !== a));
    else cables.set(this, a === undefined ? [] : l.filter(c => c[0] !== a || (o !== undefined && c[1] !== o) || (i !== undefined && c[2] !== i)));
    return disconnect.call(this, ...(a instanceof AudioParam ? [a, o] : [a, o, i]).filter(x => x !== undefined));
  };
  const nombre = (n) => (n.__nombre ?? n.constructor.name.replace('Node', '')) + ` (${n.__origen})`;
  const deQuien = new WeakMap();
  /** Los nodos que tira la salida, por de dónde salen. */
  window.__grupos = () => {
    const entran = new Map();
    for (const n of cables.keys()) { if (n.parameters) for (const p of n.parameters.values()) deQuien.set(p, n); for (const k in n) if (n[k] instanceof AudioParam) deQuien.set(n[k], n); }
    for (const [n, l] of cables) for (const [a] of l) { const d = a instanceof AudioParam ? deQuien.get(a) ?? a : a; if (!entran.has(d)) entran.set(d, []); entran.get(d).push(n); }
    const suelto = (n) => (n instanceof AudioWorkletNode || n instanceof AnalyserNode) && !cables.get(n)?.length;
    const vivos = new Set(), cola = [...new Set([...entran.keys(), ...cables.keys()])].filter(n => n instanceof AudioDestinationNode || suelto(n));
    while (cola.length) { const n = cola.pop(); if (vivos.has(n)) continue; vivos.add(n); cola.push(...entran.get(n) ?? []); }
    const g = new Map();
    for (const n of vivos) if (n instanceof AudioNode && !(n instanceof AudioDestinationNode)) { const k = nombre(n); if (!g.has(k)) g.set(k, []); g.get(k).push(n); }
    return g;
  };
  /** Quita esos nodos: lo que entraba en cada uno va a donde iba él. Devuelve cómo ponerlos otra vez. */
  window.__quitar = (patron, corto) => window.__quitarNodos([...window.__grupos()].filter(([k]) => new RegExp(patron).test(k)).flatMap(([, l]) => l), () => corto);
  window.__quitarNodos = (nodos, corta) => {
    const hecho = [];
    const quita = (n, c) => { try { n.disconnect(...c); } catch { return; } hecho.push(() => n.connect(...c)); }, pon = (n, c) => { if (cables.get(n)?.some(d => d.every((x, i) => x === c[i]))) return; n.connect(...c); hecho.push(() => n.disconnect(...c)); };
    for (const n of nodos) {
      const van = [...cables.get(n) ?? []], vienen = [...cables].flatMap(([m, l]) => l.filter(c => c[0] === n).map(c => [m, c]));
      if (!corta(n)) for (const [m, [, o]] of vienen) for (const [a, , i] of van) pon(m, [a, o, i]);
      for (const [m, c] of vienen) quita(m, [...c]);
      if (n instanceof AudioWorkletNode || n instanceof AnalyserNode) pon(n, [window.__aparte ??= new GainNode(n.context), 0, 0]);   // sin ningún cable, el navegador lo seguiría ejecutando
      for (const c of van) quita(n, [...c]);
    }
    window.__volver = () => { while (hecho.length) hecho.pop()(); };
    return nodos.length;
  };
};
