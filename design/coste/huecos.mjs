#!/usr/bin/env node
// Los huecos del sonido con cada colchón, y el más corto que aguanta, en un PC frenado para que vaya como un móvil.
//   FRENO=4 node design/coste/huecos.mjs <web> <sonido,sonido…> [colchones en ms=10,21,…] [segundos=60]
//   node design/coste/huecos.mjs --validar     provoca huecos aposta y mira que la cuenta sea la que ha de ser; acaba mal si no
//   FRENO=4          el hilo del audio, cuatro veces más despacio (freno.mjs) · FRENO=4,12,40,1000 además, cada segundo, 40 ms a doce
//   TODOS=1          sin parar en el primer colchón que aguanta dos veces · BLOQUE=512 pide bloques de otro tamaño (renderSizeHint)
//   NUCLEO=5         en qué núcleo se frena: el que menos usen los demás
//   CHROMIUM=<ruta>  hace falta uno de la versión 148 en adelante, que son los que cuentan (`playbackStats`); si no, el último que haya
// «compañía» es lo que gastan los demás, en tanto por ciento de un núcleo. Dos medidas solo se comparan con poca y parecida, y seguidas.
// Un hueco es un bloque del tamaño del colchón que no llega a tiempo: un parón largo son varios.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { abrir } from '../tutoriales/servir.mjs';
import { hilos, montar } from './aplicacion.mjs';
import { VIGIA, calentado } from './calor.mjs';
import { dentroDeUnGrupo, frenar } from './freno.mjs';

const { FRENO, BLOQUE, TODOS, NUCLEO = '5' } = process.env;
const espera = (ms) => new Promise(r => setTimeout(r, ms));
const cache = `${homedir()}/.cache/ms-playwright`;
const ejecutable = process.env.CHROMIUM ?? readdirSync(cache).filter(d => /^chromium-\d+$/.test(d)).sort((a, b) => b.split('-')[1] - a.split('-')[1])
  .map(d => `${cache}/${d}/chrome-linux64/chrome`).find(existsSync);

// `abrir` lanza el Chromium de Playwright: aquí, el que cuenta los huecos, y sin callar la salida
const lanzar = chromium.launch.bind(chromium);
chromium.launch = (o = {}) => lanzar({ ...o, executablePath: ejecutable, ignoreDefaultArgs: ['--mute-audio', ...(o.ignoreDefaultArgs || [])],
  args: [...(o.args ?? []), '--headless=new', '--autoplay-policy=no-user-gesture-required', `--enable-blink-features=AudioContextPlaybackStats${BLOQUE ? ',WebAudioConfigurableRenderQuantum' : ''}`] });

/** La cuenta del navegador: [huecos, segundos de sonido perdidos, segundos pedidos, colchón]. */
const CUENTA = (c) => { const p = c.playbackStats; return p && [p.underrunEvents, p.underrunDuration, p.totalDuration, c.baseLatency, c.renderQuantumSize ?? 128]; };

async function validar() {
  const b = await chromium.launch(), p = await b.newPage();
  let mal = 0;
  await p.goto(`file://${fileURLToPath(import.meta.url)}`);
  // Con 21 ms, un parón de 60 se lleva un bloque y uno de 200, ocho; con 101 ms, el de 60 cabe y el de 200 se lleva uno
  for (const [colchon, casos] of [[0.02, [[0, 0], [5, 0], [60, 1], [200, 8]]], [0.1, [[0, 0], [60, 0], [200, 1]]]]) {
    await p.evaluate(async (latencyHint) => {
      const c = window.c = new AudioContext({ latencyHint, sampleRate: 48000 });
      const para = `registerProcessor('para', class extends AudioWorkletProcessor { constructor() { super(); this.port.onmessage = (e) => { this.ms = e.data; }; }
        process(_, [[o]]) { if (this.ms) { const z = Date.now() + this.ms; this.ms = 0; while (Date.now() < z); } o.fill(0.01); return true; } })`;
      await c.audioWorklet.addModule(`data:text/javascript,${encodeURIComponent(para)}`);
      window.w = new AudioWorkletNode(c, 'para'); w.connect(c.destination); await c.resume();
    }, colchon);
    await espera(1500);
    const leer = () => p.evaluate(`(${CUENTA})(c)`);
    for (const [ms, cada] of casos) {
      const a = await leer();
      for (let i = 0; i < 5; i++) { await p.evaluate((ms) => w.port.postMessage(ms), ms); await espera(700); }
      await espera(1000);
      const z = await leer(), n = z[0] - a[0], bien = n === 5 * cada;
      if (!bien) mal++;
      console.log(`${bien ? 'bien' : 'MAL '} · colchón ${Math.round(1000 * z[3])} ms · cinco parones de ${ms} ms: ${n} huecos, y habían de ser ${5 * cada}`);
    }
    await p.evaluate('c.close()');
  }
  await b.close();
  process.exit(mal ? 1 : 0);
}

/** Lo que han trabajado todos los núcleos, en ns: menos lo nuestro, la compañía. Con compañía la medida no vale, que el núcleo va a otra marcha. */
const trabajado = () => { const [, u, n, s, , , i, b] = readFileSync('/proc/stat', 'utf8').split('\n')[0].split(/\s+/).map(Number); return (u + n + s + i + b) * 1e7; };
const nuestro = () => [...hilos().values()].reduce((s, h) => s + h.ns, 0);

async function medir(web, sonido, ms, segundos, grupo) {
  const antes = BLOQUE && `{ const Real = AudioContext; window.AudioContext = class extends Real { constructor(o = {}) { super({ ...o, renderSizeHint: ${+BLOQUE} }); } }; }`;
  const { page, cerrar } = await abrir({ web, antes: { content: `${VIGIA}${antes || ''}` }, almacen: { 'synthigme-latency-mode': String(ms / 1000) } });
  let quitar;
  try {
    const calor = await calentado(page);     // montar() abre el sonido enseguida, y lo cortaría
    await montar(page, { sonido });
    const hilo = () => [...hilos()].filter(([, h]) => /Realtime Audio/.test(h.nombre)).sort((a, b) => b[1].ns - a[1].ns)[0];
    const tid = hilo()[0].split('/')[1];
    const [veces, lento, tramo, cada] = (FRENO ?? '1').split(',').map(Number);
    if (grupo) quitar = frenar(grupo, [tid], { veces, lento, tramo, cada, nucleo: +NUCLEO });
    await espera(4000);
    const leer = () => page.evaluate(`(${CUENTA})(window._synthApp.engine.audioCtx)`);
    const a = await leer(), g = hilo()[1].ns, w = trabajado() - nuestro(), t = process.hrtime.bigint();
    if (!a) throw new Error('este Chromium no cuenta los huecos: hace falta el 148 o uno más nuevo');
    await espera(segundos * 1000);
    const z = await leer(), pasa = Number(process.hrtime.bigint() - t), compañia = 100 * (trabajado() - nuestro() - w) / pasa;
    return { calor, compañia, huecos: z[0] - a[0], perdido: 1000 * (z[1] - a[1]), colchon: 1000 * z[3], bloque: z[4], gasto: 100 * (hilo()[1].ns - g) / pasa, reloj: 1e11 * (z[2] - a[2]) / pasa };
  } finally { quitar?.(); await cerrar(); }
}

if (process.argv[2] === '--validar') await validar();
const grupo = FRENO && dentroDeUnGrupo();
const [web = '../../src', cuales = 'ritmo,secuencia', colchones = '10,21,32,43,53,64,75,85,101,128,149,200', segundos = '60'] = process.argv.slice(2);
for (const sonido of cuales.split(',')) {
  let aguanta;
  for (const ms of colchones.split(',').map(Number)) {
    const r = await medir(web, sonido, ms, +segundos, grupo);
    console.log(`${sonido.padEnd(12)} colchón ${r.colchon.toFixed(0).padStart(3)} ms · ${String(r.huecos).padStart(4)} huecos en ${segundos} s (${r.perdido.toFixed(0)} ms de silencio) · gasta ${r.gasto.toFixed(1)} % · bloque ${r.bloque} · compañía ${r.compañia.toFixed(0)} % · ${r.calor}`);
    if (r.huecos) { aguanta = undefined; continue; }
    if (aguanta !== undefined && !TODOS) break;
    aguanta ??= Math.round(r.colchon);
  }
  console.log(`${sonido.padEnd(12)} EL MÁS CORTO QUE AGUANTA: ${aguanta === undefined ? 'ninguno de estos' : `${aguanta} ms`}`);
}
process.exit(0);
