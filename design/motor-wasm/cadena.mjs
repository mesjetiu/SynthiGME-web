#!/usr/bin/env node
// La cadena de las tres maneras: A, los worklets de ahora; B, todo en C++ en uno solo; C, el JavaScript de ahora en uno solo.
//   node cadena.mjs igual|gasto [chromium|firefox|webkit] [vueltas=7]     NAVEGADOR=<ruta>, si Playwright busca otro; MODOS=ABO, para elegir, A la primera (O: como B, pero con los octetos en vez del módulo ya compilado)
//   node cadena.mjs colchon <frenos=1,4,5.5> <colchones en ms=10,21,32,43,64> [aperturas=3] [segundos=60]     huecos al abrir (6 s) y ya puesto
import { createServer } from 'node:http';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { homedir } from 'node:os';
import * as navegadores from 'playwright';
import { hilos } from '../coste/aplicacion.mjs';
import { dentroDeUnGrupo, frenar } from '../coste/freno.mjs';
const [que, x, y, aperturas = 3, segundos = 60] = process.argv.slice(2), raiz = new URL('../../', import.meta.url);
const grupo = que === 'colchon' && dentroDeUnGrupo(), espera = (ms) => new Promise((r) => setTimeout(r, ms)), lee = (f) => readFileSync(new URL(f, raiz), 'utf8');
// C: cada worklet de src/ en su bloque, con otra clase de base y otro registro
const junto = () => `globalThis.clases = {}; const Falso = class { constructor() { this.port = { postMessage() {} }; } };
${['synthOscillator', 'noiseGenerator', 'synthiFilter', 'outputChannel'].map((n) => `{ const AudioWorkletProcessor = Falso, registerProcessor = (n, c) => { clases[n] = c; };\n${lee(`src/assets/js/worklets/${n}.worklet.js`)}\n}`).join('\n')}
${lee('design/motor-wasm/cadena.worklet.js')}`;
// A con los dados sembrados: cada módulo tira los suyos
const DADOS = `const real = globalThis.registerProcessor.bind(globalThis);
globalThis.registerProcessor = (n, C) => real(n, class extends C {
  constructor(o) { const w = new WebAssembly.Instance(new WebAssembly.Module(o.processorOptions.dados), {}).exports, s = o.processorOptions.semilla; w.sembrar(s / 20, s / 30);
    const d = () => w.azar(); Math.random = d; super(o); this.susDados = d; }
  process(...a) { Math.random = this.susDados; return super.process(...a); } });`;
const servidor = createServer((q, r) => {
  const f = q.url.split('?')[0], tipo = f.endsWith('.wasm') ? 'application/wasm' : f === '/' ? 'text/html' : 'text/javascript';
  try { r.writeHead(200, { 'content-type': tipo }).end(f === '/' ? '<title>x</title>' : f === '/junto.js' ? junto() : f === '/dados.js' ? DADOS : readFileSync(new URL(`.${f}`, raiz))); } catch { r.end(); }
}).listen(0, '127.0.0.1');
await new Promise((r) => servidor.on('listening', r));
const url = `http://127.0.0.1:${servidor.address().port}/`, mediana = (l) => l.sort((a, b) => a - b)[l.length >> 1];
const abre = async (b) => { const p = await b.newPage(); p.on('console', (m) => console.log('  página:', m.text())); await p.goto(url); return p; };

if (que === 'igual' || que === 'gasto') {
  const b = await navegadores[x || 'chromium'].launch({ executablePath: process.env.NAVEGADOR }), p = await abre(b), modos = [...(process.env.MODOS || 'ABC')];
  if (que === 'igual') console.log(await p.evaluate(async (modos) => {
    const m = await import('/design/motor-wasm/cadena.js'), r = {};
    for (const k of modos) r[k] = (await m.sinConexion(k, 10, true)).canales;
    const dB = (k) => { let d = 0, s = 0; r.A.forEach((c, q) => c.forEach((v, i) => { d += (r[k][q][i] - v) ** 2; s += v * v; })); return `${k} frente a A: ${d ? (10 * Math.log10(d / s)).toFixed(0) + ' dB' : 'idéntico'} (nivel de A ${(10 * Math.log10(s / r.A[0].length / 2)).toFixed(1)} dB)`; };
    return modos.slice(1).map(dB).join('\n');
  }, modos));
  else {
    const t = Object.fromEntries(['vacio', ...modos].map((k) => [k, []]));
    for (let v = 0; v < +(y || 7); v++) for (const k of v % 2 ? [...modos.toReversed(), 'vacio'] : ['vacio', ...modos])
      t[k].push(await p.evaluate(async (k) => (await (await import('/design/motor-wasm/cadena.js')).sinConexion(k, 20)).tarda, k) / 7.5);   // 7.500 bloques en 20 s
    const cero = mediana(t.vacio);
    for (const k of modos) { const m = mediana(t[k]) - cero; console.log(`${x} ${k}: ${m.toFixed(0)} µs por bloque (de ${(t[k][0] - cero).toFixed(0)} a ${(t[k].at(-1) - cero).toFixed(0)}), ${(m / 26.67).toFixed(1)} %`); }
  }
  await b.close();
} else {
  const cache = `${homedir()}/.cache/ms-playwright`, executablePath = readdirSync(cache).filter((d) => /^chromium-\d+$/.test(d)).sort((a, b) => b.split('-')[1] - a.split('-')[1]).map((d) => `${cache}/${d}/chrome-linux64/chrome`).find(existsSync);
  const una = async (modo, ms, veces) => {
    const b = await navegadores.chromium.launch({ executablePath, ignoreDefaultArgs: ['--mute-audio'], args: ['--headless=new', '--autoplay-policy=no-user-gesture-required', '--enable-blink-features=AudioContextPlaybackStats'] });
    let quitar;
    try {
      const p = await abre(b);
      // El sonido ya en marcha y los worklets cargados, como en la aplicación; lo que se cuenta empieza al montar la cadena
      await p.evaluate(async ([modo, ms]) => { const m = window.m = await import('/design/motor-wasm/cadena.js'), c = window.c = new AudioContext({ latencyHint: ms / 1000, sampleRate: 48000 });
        const s = new ConstantSourceNode(c, { offset: 0 }); s.connect(c.destination); s.start(); await c.resume(); await m.cargar(c, modo); }, [modo, ms]);
      const hilo = () => [...hilos()].filter(([, h]) => /Realtime Audio/.test(h.nombre)).sort((a, b) => b[1].ns - a[1].ns)[0];
      if (veces > 1) quitar = frenar(grupo, [hilo()[0].split('/')[1]], { veces, nucleo: 5 });
      await espera(1500);
      const leer = () => p.evaluate(() => { if (window.fallo) throw new Error(window.fallo); return [c.playbackStats.underrunEvents, c.baseLatency]; });
      const [a] = await leer();
      await p.evaluate((modo) => { window.guardados = m.montar(c, modo); }, modo);
      await espera(6000);
      const [d] = await leer(), g = hilo()[1].ns, t = process.hrtime.bigint();
      await espera(segundos * 1000);
      const [z, colchon] = await leer();
      return { abrir: d - a, puesto: z - d, colchon: 1000 * colchon, gasto: 100 * (hilo()[1].ns - g) / Number(process.hrtime.bigint() - t) };
    } finally { quitar?.(); await b.close(); }
  };
  for (const veces of (x || '1,4,5.5').split(',').map(Number)) {
    const bien = { A: 0, B: 0, C: 0 };             // colchones seguidos sin un hueco: con dos, no hace falta seguir
    for (const ms of (y || '10,21,32,43,64').split(',').map(Number)) {
      const r = { A: [], B: [], C: [] };
      for (let v = 0; v < +aperturas; v++) for (const k of v % 2 ? 'CBA' : 'ABC') if (bien[k] < 2 && !r[k].some((u) => u.abrir + u.puesto > 20)) r[k].push(await una(k, ms, veces));   // con más de 20, ya no vale
      for (const k of 'ABC') if (r[k].length) {
        bien[k] = r[k].some((u) => u.abrir + u.puesto) ? 0 : bien[k] + 1;
        console.log(`freno ${veces} · ${r[k][0].colchon.toFixed(0)} ms · ${k} · al abrir ${r[k].map((u) => u.abrir)} · puesto ${r[k].map((u) => u.puesto)} · gasta ${mediana(r[k].map((u) => u.gasto)).toFixed(1)} % · carga ${readFileSync('/proc/loadavg', 'utf8').split(' ')[0]}`);
      }
    }
  }
}
servidor.close(); process.exit(0);
