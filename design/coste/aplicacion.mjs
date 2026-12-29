#!/usr/bin/env node
// Lo que gasta el sonido con la aplicación entera: cuánto procesador se lleva el hilo de audio en cada montaje.
//   node design/coste/aplicacion.mjs [web=../../src] [montaje,montaje…]
//   FRENO=4 node …    deja al hilo de audio una cuarta parte de su núcleo, como si el procesador fuera cuatro veces más lento
//   Un montaje puede ser `sonido:ritmo` (los de Sonidos), y LATENCIA=0.02 pone el colchón: dice los huecos que cuenta el navegador
//   GRAFO=1 node …    cuenta los nodos que el navegador recorre; con GRAFO=origen, dice además qué línea crea cada uno
// 100 % es el hilo entero: por encima de unos 70, cortes. Con freno, lo que cuenta es si el reloj del audio sigue al 100 %.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { execFileSync, spawn } from 'node:child_process';
import { abrir } from '../tutoriales/servir.mjs';
import { celdaDe } from '../../src/assets/js/tutoriales/filas.js';
import { MONTAJES } from './montajes.mjs';

const [web = '../../src', cuales] = process.argv.slice(2);
const SEGUNDOS = Number(process.env.SEGUNDOS || 8);

/** Apunta cada nodo y cada cable, para contar los que el navegador calcula: los que llegan a la salida. */
export const APUNTAR = () => {
  const nodos = new Map(), g = window.__grafo = { nodos };
  const de = (n) => { if (!nodos.has(n)) nodos.set(n, new Set()); return nodos.get(n); };
  // De dónde sale cada nodo: la primera línea del Synthi que lo crea
  const deDonde = () => (new Error().stack.split('\n').slice(1).map(l => l.match(/assets\/js\/(.*?):(\d+):\d+/)).find(m => m && !/^utils\/audio/.test(m[1])) ?? []).slice(1, 3).join(':');
  for (const k of Object.getOwnPropertyNames(BaseAudioContext.prototype).filter(k => /^create(?!Buffer$|PeriodicWave)/.test(k))) {
    const crear = BaseAudioContext.prototype[k];
    BaseAudioContext.prototype[k] = function (...a) { const n = crear.apply(this, a); try { n.__origen = deDonde(); } catch { /* da igual */ } return n; };
  }
  const dueño = new WeakMap(), P = AudioNode.prototype, { connect, disconnect } = P;
  const Real = window.AudioWorkletNode;
  window.AudioWorkletNode = class AudioWorkletNode extends Real {
    constructor(c, nombre, o) { super(c, nombre, o); this.__nombre = nombre; this.__origen = deDonde(); de(this); for (const p of this.parameters.values()) dueño.set(p, this); }
  };
  P.connect = function (a, ...r) { de(this).add(a); const v = connect.call(this, a, ...r); return v; };
  P.disconnect = function (a, ...r) { if (a instanceof AudioNode || a instanceof AudioParam) de(this).delete(a); else de(this).clear(); return a === undefined ? disconnect.call(this) : disconnect.call(this, a, ...r); };
  g.contar = (origen) => {
    const alReves = new Map();
    for (const [n, van] of nodos) for (let a of van) { a = a instanceof AudioParam ? dueño.get(a) ?? a : a; if (!alReves.has(a)) alReves.set(a, []); alReves.get(a).push(n); }
    // Tira de ellos la salida; y el navegador, por su cuenta, de los worklets y analizadores que no van a ninguna parte
    const suelto = (n) => (n instanceof AudioWorkletNode || n instanceof AnalyserNode) && !nodos.get(n)?.size;
    const vivos = new Set(), cola = [...new Set([...alReves.keys(), ...nodos.keys()])].filter(n => n instanceof AudioDestinationNode || suelto(n));
    while (cola.length) { const n = cola.pop(); if (vivos.has(n)) continue; vivos.add(n); cola.push(...alReves.get(n) ?? []); }
    const cuenta = {};
    for (const n of vivos) { const k = (n.__nombre ?? n.constructor.name.replace('Node', '')) + (origen ? ` (${n.__origen}${suelto(n) ? ', suelto' : ''})` : ''); cuenta[k] = (cuenta[k] ?? 0) + 1; }
    return Object.entries(cuenta).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v}`).join(origen ? '\n    ' : ', ') + ` · en total ${vivos.size}`;
  };
};
const espera = (ms) => new Promise(r => setTimeout(r, ms));

/** Lo que lleva gastado cada hilo de los navegadores que cuelgan de este proceso, en ns. */
export function hilos() {
  const de = new Map(execFileSync('ps', ['-eo', 'pid=,ppid=']).toString().trim().split('\n').map(l => l.trim().split(/\s+/).map(Number)));
  const mio = (p) => { for (; p > 1; p = de.get(p) ?? 0) if (p === process.pid) return true; return false; };
  const r = new Map();
  for (const pid of [...de.keys()].filter(mio)) {
    try {
      for (const t of readdirSync(`/proc/${pid}/task`)) {
        // ns, lo que ha trabajado; cola, lo que ha esperado, con trabajo por hacer, a que le dejaran el núcleo
        const [ns, cola] = readFileSync(`/proc/${pid}/task/${t}/schedstat`, 'utf8').split(' ').map(Number);
        r.set(`${pid}/${t}`, { nombre: readFileSync(`/proc/${pid}/task/${t}/comm`, 'utf8').trim(), ns, cola });
      }
    } catch { /* se ha ido */ }
  }
  return r;
}

export async function montar(page, { mandos, pines, vacio, sonido }) {
  if (sonido) {
    await page.evaluate(async (id) => {
      const app = window._synthApp;
      await app.ensureAudio(); await app.engine.audioCtx.resume(); await app.engine.ensureWorkletReady();
      document.dispatchEvent(new CustomEvent('synth:sonidos', { detail: { id } }));
    }, sonido);
    return espera(3000);
  }
  if (vacio) {
    await page.goto(new URL('assets/js/app.js', page.url()).href);   // cualquier página del servidor que no sea la aplicación
    await page.evaluate(async () => {
      const audioCtx = new AudioContext({ latencyHint: 'interactive' });
      const nada = 'registerProcessor("nada", class extends AudioWorkletProcessor { process() { return true; } })';
      await audioCtx.audioWorklet.addModule(`data:text/javascript,${encodeURIComponent(nada)}`);
      new AudioWorkletNode(audioCtx, 'nada').connect(audioCtx.destination);
      await audioCtx.resume();
      window._synthApp = { engine: { audioCtx } };
    });
    return;
  }
  const celdas = pines.map(([m, de, a, color]) => { const c = celdaDe([m, de, a]); if (!c) throw new Error(`no hay pin ${m} ${de} → ${a}`); return [m, c.r, c.c, color]; });
  await page.evaluate(async ({ mandos, celdas }) => {
    const app = window._synthApp;
    app._mandosDeCoste ??= (window.__mandosDe ?? (await import('./assets/js/sala/mandos.js')).mandosDe)(app);
    await app.ensureAudio(); await app.engine.audioCtx.resume(); await app.engine.ensureWorkletReady();
    for (const [m, r, c, color] of celdas) await (m === 'audio' ? app._handlePanel5AudioToggle : app._handlePanel6ControlToggle).call(app, r, c, true, color);
    for (const [k, v] of Object.entries(mandos)) {
      const mando = app._mandosDeCoste.get(k);
      if (!mando) throw new Error(`no hay mando ${k}`);
      mando.poner(v);
    }
  }, { mandos, celdas });
}

if (process.argv[1] === new URL(import.meta.url).pathname) {
  // Ocioso, el procesador baja de 3,5 GHz a 0,8 y todo parece gastar el triple: un hilo dando vueltas en otro núcleo lo mantiene arriba
  const marcha = spawn(process.execPath, ['-e', 'for(;;);'], { stdio: 'ignore' });
  process.on('exit', () => marcha.kill());
  // El freno pide un grupo de procesos propio donde se pueda mandar: se vuelve a lanzar dentro de uno
  const { FRENO, DENTRO } = process.env;
  if (FRENO && !DENTRO) {
    marcha.kill();
    execFileSync('systemd-run', ['--user', '--scope', '-q', '-p', 'Delegate=yes', '--', process.execPath, ...process.argv.slice(1)],
      { stdio: 'inherit', env: { XDG_RUNTIME_DIR: `/run/user/${process.getuid()}`, ...process.env, DENTRO: '1' } });
    process.exit(0);
  }
  const grupo = FRENO && `/sys/fs/cgroup${readFileSync('/proc/self/cgroup', 'utf8').trim().split('::')[1]}`;
  if (FRENO) {
    mkdirSync(`${grupo}/audio`);
    writeFileSync(`${grupo}/audio/cgroup.type`, 'threaded');
    writeFileSync(`${grupo}/cgroup.subtree_control`, '+cpu');
    writeFileSync(`${grupo}/audio/cpu.max`, `1000 ${Math.round(1000 * FRENO)}`);
    console.log(`el hilo de audio, ${FRENO} veces más despacio`);
  }
  for (const nombre of cuales ? cuales.split(',') : Object.keys(MONTAJES)) {
    const { page, errores, cerrar } = await abrir({ web, antes: APUNTAR, almacen: process.env.LATENCIA ? { 'synthigme-latency-mode': process.env.LATENCIA } : {} });
    await montar(page, nombre.startsWith('sonido:') ? { sonido: nombre.slice(7) } : MONTAJES[nombre]);
    if (FRENO) for (const [k, h] of hilos()) if (/Realtime Audio/.test(h.nombre)) writeFileSync(`${grupo}/audio/cgroup.threads`, k.split('/')[1]);
    await espera(4000);
    const reloj = () => page.evaluate(() => { const c = window._synthApp.engine.audioCtx, p = c.playbackStats ?? c.playoutStats; return [c.currentTime, performance.now() / 1000, p?.underrunEvents ?? p?.fallbackFramesEvents, c.baseLatency]; });
    const antes = hilos(), [a0, r0, h0] = await reloj(), t0 = process.hrtime.bigint();
    await espera(SEGUNDOS * 1000);
    const luego = hilos(), pasa = Number(process.hrtime.bigint() - t0), [a1, r1, h1, colchon] = await reloj();
    const gasto = [...luego].map(([k, h]) => ({ ...h, pct: 100 * (h.ns - (antes.get(k)?.ns ?? 0)) / pasa })).sort((a, b) => b.pct - a.pct);
    console.log(`${nombre.padEnd(9)} ${gasto.filter(h => /Audio/.test(h.nombre) && h.pct > 0.05).map(h => `${h.nombre} ${h.pct.toFixed(1)} %`).join(' · ')} · el reloj del audio va al ${(100 * (a1 - a0) / (r1 - r0)).toFixed(1)} % · huecos ${h1 === undefined ? '?' : h1 - h0} · colchón ${Math.round(1000 * colchon)} ms`);
    if (process.env.GRAFO) console.log('  nodos que se calculan:', await page.evaluate((o) => window.__grafo.contar(o), process.env.GRAFO === 'origen'));
    if (process.env.ERRORES && errores.length) console.log('  errores:', [...new Set(errores)].slice(0, 4).join(' | ').slice(0, 400));
    await cerrar();
  }
  process.exit(0);
}
