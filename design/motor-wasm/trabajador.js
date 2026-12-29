import { CASOS, cargar, preparar, crear, salidas } from './banco.js';
const mediana = (l, q = 0.5) => [...l].sort((x, y) => x - y)[Math.floor(q * (l.length - 1))];
const patron = () => { let x = globalThis.__x ?? 0.3; for (let i = 0; i < 2000; i++) x = x * 0.999 + 0.0001; globalThis.__x = x; };
const ahora = () => performance.now();
/** Devolver el turno, como hace un worklet tras cada bloque. CEDER=0 en `medir.mjs` lo quita. */
const canal = new MessageChannel();
let sigue = null;
canal.port1.onmessage = () => sigue?.();
const ceder = (si) => (si ? new Promise(f => { sigue = f; canal.port2.postMessage(0); }) : undefined);

/** Tandas alternadas, ya calientes. µs por bloque: la mediana (de ocho en ocho bloques) y el peor 1 % de los bloques. */
export async function seguido({ textos, opciones, wasm, cede = true, tandas = 15, N = 400 }) {
  const clases = Object.assign({}, ...textos.map(cargar)), sale = {};
  for (const [nombre, caso] of Object.entries(CASOS)) {
    const entradas = preparar(caso, N), o = salidas(caso);
    const p = { js: crear(clases, 'js', caso, { opciones }), wasm: crear(clases, 'wasm', caso, { opciones, wasm }), patron: { process: patron } };
    const r = Object.fromEntries(Object.keys(p).map(k => [k, { medias: [], bloques: [] }]));
    for (let t = -5; t < tandas; t++) for (const k of Object.keys(p)) {
      await ceder(cede);
      const de = p[k], l = [];
      let antes = ahora();
      for (const { inputs, parameters } of entradas) { de.process(inputs, o, parameters); const b = ahora(); l.push(b - antes); antes = b; }
      if (t < 0) continue;
      // De ocho en ocho: al reloj de los navegadores no le da para un bloque, y lo que se cuela de otro programa cae en pocos
      for (let i = 0; i < N; i += 8) r[k].medias.push(l.slice(i, i + 8).reduce((x, y) => x + y) * 1000 / 8);
      for (const x of l) r[k].bloques.push(x * 1000);
    }
    sale[nombre] = Object.fromEntries(Object.entries(r).map(([k, x]) => [k, [mediana(x.medias), mediana(x.bloques, 0.99)]]));
  }
  return sale;
}

/** Recién abierto y al compás de verdad: un bloque cada 2,67 ms, para que el motor pueda compilar mientras tanto. */
export async function primeros({ textos, opciones, wasm, cede = true, cual, nombre, N = 1000 }) {
  const caso = CASOS[nombre], entradas = preparar(caso, 400), o = salidas(caso), l = [];
  const espera = new Int32Array(new SharedArrayBuffer(4));
  const t0 = ahora();
  const p = crear(Object.assign({}, ...textos.map(cargar)), cual, caso, { opciones, wasm });
  const hacer = ahora() - t0, desde = ahora();
  for (let b = 0; b < N; b++) {
    await ceder(cede);
    const falta = desde + b * 128 / 48 - ahora();
    if (falta > 0) Atomics.wait(espera, 0, 0, falta);
    const { inputs, parameters } = entradas[b % 400], a = ahora();
    p.process(inputs, o, parameters);
    l.push((ahora() - a) * 1000);
  }
  const suma = (n) => l.slice(0, n).reduce((x, y) => x + y, 0);
  return { hacer: hacer * 1000, uno: l[0], cien: suma(100), mil: suma(N), peor: Math.max(...l.slice(0, 100)) };
}
if (typeof WorkerGlobalScope !== 'undefined') onmessage = async ({ data }) => { try { postMessage({ r: await { seguido, primeros }[data.modo](data) }); } catch (e) { postMessage({ error: String(e.stack ?? e) }); } };
