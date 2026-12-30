#!/usr/bin/env node
// De las uniones de una grabación: qué piezas están en marcha, cuántos canales lleva cada unión y qué lazos hay. Sin navegador.
//   node motor/apunta/uniones.mjs <organo|dos-voces|fichero>
import { fileURLToPath } from 'node:url';
import { grabacion } from './grabacion.js';
import { leer } from './formato.js';

/** Los canales de cada entrada y de cada salida, con las reglas de Web Audio. `en` son las uniones que llegan a cada nodo. */
function canales(nodos, en) {
  const sale = new Map(), entra = new Map(), de = (u) => sale.get(`${u.de} ${u.salida}`) ?? 1;
  for (let v = 0, cambia = true; cambia && v < 50; v++) {
    cambia = false;
    const pon = (m, k, x) => { if (m.get(k) !== x) { m.set(k, x); cambia = true; } };
    for (const [id, n] of nodos) {
      const llegan = (en.get(id) ?? []).filter(u => !u.param), cuantos = (e) => {
        const m = Math.max(1, ...llegan.filter(u => u.entrada === e).map(de)), { channelCount = 2, channelCountMode = 'max' } = n.props;
        return channelCountMode === 'explicit' ? channelCount : channelCountMode === 'clamped-max' ? Math.min(m, channelCount) : m;
      };
      const entradas = n.worklet ? n.entradas : n.pieza === 'ChannelMergerNode' ? n.opciones.numberOfInputs ?? 6 : n.pieza === 'ConstantSourceNode' ? 0 : 1;
      for (let e = 0; e < entradas; e++) pon(entra, `${id} ${e}`, n.pieza === 'ChannelMergerNode' ? 1 : cuantos(e));
      const una = entra.get(`${id} 0`) ?? 1;
      if (n.worklet) for (let s = 0; s < n.salidas; s++) pon(sale, `${id} ${s}`, n.canales?.[s] ?? (n.entradas === 1 && n.salidas === 1 ? una : 1));
      else if (n.pieza === 'ChannelSplitterNode') for (let s = 0; s < (n.opciones.numberOfOutputs ?? 6); s++) pon(sale, `${id} ${s}`, 1);
      else pon(sale, `${id} 0`, n.pieza === 'ChannelMergerNode' ? entradas : una);
    }
  }
  return { sale: (u) => de(u), entra: (u, id) => (u.param ? 1 : entra.get(`${id} ${u.entrada}`)) };
}

/** Los lazos: los grupos de nodos que se alcanzan unos a otros (Tarjan). */
function lazos(ids, salen) {
  const n = new Map(), bajo = new Map(), pila = [], r = []; let i = 0;
  const ve = (v) => {
    n.set(v, i); bajo.set(v, i++); pila.push(v);
    for (const w of salen.get(v) ?? []) if (!n.has(w)) { ve(w); bajo.set(v, Math.min(bajo.get(v), bajo.get(w))); } else if (pila.includes(w)) bajo.set(v, Math.min(bajo.get(v), n.get(w)));
    if (bajo.get(v) === n.get(v)) { const g = pila.splice(pila.indexOf(v)); if (g.length > 1 || salen.get(v)?.has(v)) r.push(g); }
  };
  for (const v of ids) if (!n.has(v)) ve(v);
  return r;
}

/** Recorre la grabación. `alCambiar` recibe, tras cada tanda que cambia uniones, lo que hay. */
export function recorrer(texto) {
  const g = leer(texto), nodos = new Map([[0, { nombre: 'salida', props: { channelCount: 2, channelCountMode: 'explicit' }, opciones: {}, pieza: 'salida' }]]), uniones = new Map();
  const mezclas = new Map(), vistos = new Map(), fotos = [];
  const entre = (m) => [...m].map(([que, [desde, hasta]]) => ({ que, desde, hasta }));   // en qué bloques se ha visto
  const clave = (o) => `${o.de} ${o.salida} ${o.a.id} ${o.a.param ?? o.a.entrada}`;
  for (const { bloque, ordenes } of g.tandas) {
    let cambia = false;
    for (const o of ordenes) {
      if (o.que === 'n') nodos.set(o.id, { ...o, worklet: o.pieza === 'worklet', nombre: o.nombre ?? o.pieza, props: {} });
      else if (o.que === 'v') nodos.get(o.id).props[o.propiedad] = o.valor;
      else if (o.que === 'm' && o.mensaje.type === 'setDormant') { nodos.get(o.id).duerme = o.mensaje.dormant ?? o.mensaje.value; cambia = true; }
      else if (o.que === '+') { uniones.set(clave(o), { de: o.de, salida: o.salida, a: o.a.id, param: o.a.param, entrada: o.a.entrada }); cambia = true; }
      else if (o.que === '-') { if (!uniones.delete(clave(o))) throw new Error(`bloque ${bloque}: se suelta lo que no estaba unido: ${clave(o)}`); cambia = true; }
    }
    if (!cambia) continue;
    const en = new Map(), salen = new Map();
    for (const u of uniones.values()) { (en.get(u.a) ?? en.set(u.a, []).get(u.a)).push(u); (salen.get(u.de) ?? salen.set(u.de, new Set()).get(u.de)).add(u.a); }
    // En marcha: lo que llega a la salida, por donde sea
    const llegan = new Set([0]); for (const id of llegan) for (const u of en.get(id) ?? []) llegan.add(u.de);
    const c = canales(nodos, en);
    for (const id of llegan) for (const u of en.get(id) ?? []) {
      const [s, e] = [c.sale(u), c.entra(u, id)]; if (s === e) continue;
      const k = `${nodos.get(u.de).nombre} → ${nodos.get(id).nombre}${u.param ? `.${u.param}` : ''}: ${s} a ${e}`; mezclas.set(k, [mezclas.get(k)?.[0] ?? bloque, bloque]);
    }
    for (const l of lazos(llegan, salen)) { const k = l.map(id => nodos.get(id).nombre).sort().join(' + '); vistos.set(k, [vistos.get(k)?.[0] ?? bloque, bloque]); }
    const cuenta = {}, dormidos = {}; for (const id of llegan) if (id) { const n = nodos.get(id); cuenta[n.nombre] = (cuenta[n.nombre] ?? 0) + 1; if (n.duerme) dormidos[n.nombre] = (dormidos[n.nombre] ?? 0) + 1; }
    const anchos = {}; for (const id of llegan) if (id) { const x = `${nodos.get(id).worklet ? 'módulo' : nodos.get(id).nombre} de ${c.sale({ de: id, salida: 0 })}`; anchos[x] = (anchos[x] ?? 0) + 1; }
    fotos.push({ bloque, s: +(bloque * 128 / g.sampleRate).toFixed(2), uniones: [...llegan].reduce((n, id) => n + (en.get(id)?.length ?? 0), 0), piezas: [...llegan].filter(id => id && !nodos.get(id).worklet).length, modulos: [...llegan].filter(id => nodos.get(id).worklet).length, cuenta, dormidos, anchos });
  }
  return { fotos, mezclas: entre(mezclas), lazos: entre(vistos), nacidos: nodos.size - 1 };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { fotos, ...r } = recorrer(grabacion(process.argv[2])), mayor = fotos.reduce((a, b) => (b.piezas + b.modulos > a.piezas + a.modulos ? b : a));
  console.log(JSON.stringify({ ...r, veces: fotos.length, mayor, 'al final': fotos.at(-1), camino: fotos.map(f => `${f.s}s ${f.piezas}+${f.modulos}`).join(', ') }, null, 1));
}
