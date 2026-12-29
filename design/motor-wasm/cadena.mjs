#!/usr/bin/env node
// La cadena de las tres maneras: A, los worklets de ahora; B, todo en C++ en uno solo; C, el JavaScript de ahora en uno solo.
// Y dos maneras de abrir A: P, poco a poco; S, en silencio (p: P sin respiros, para `igual`).
//   node cadena.mjs igual|gasto [chromium|firefox|webkit] [vueltas=7]     NAVEGADOR=<ruta>, si Playwright busca otro; MODOS=ABO, para elegir, A la primera (O: como B, pero con los octetos en vez del módulo ya compilado)
//   node cadena.mjs colchon <frenos=1,4,5.5> <colchones en ms=10,21,32,43,64> [aperturas=3] [segundos=60]     huecos al abrir (6 s) y ya puesto; también con MODOS
//   node cadena.mjs subida [freno=1] [colchón en ms=85]     P: cuándo empieza a dar señal cada módulo, y lo que gasta el hilo del sonido tras ponerlo
import { createServer } from 'node:http';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { homedir } from 'node:os';
import * as navegadores from 'playwright';
import { hilos } from '../coste/aplicacion.mjs';
import { dentroDeUnGrupo, frenar } from '../coste/freno.mjs';
const [que, x, y, aperturas = 3, segundos = 60] = process.argv.slice(2), raiz = new URL('../../', import.meta.url);
const grupo = /colchon|subida/.test(que) && dentroDeUnGrupo(), espera = (ms) => new Promise((r) => setTimeout(r, ms)), lee = (f) => readFileSync(new URL(f, raiz), 'utf8');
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
// Para `subida`: el primer bloque en que cada módulo da algo que no es cero
const AVISO = `const real = globalThis.registerProcessor.bind(globalThis);
globalThis.registerProcessor = (n, C) => real(n, class extends C {
  process(e, s, p) { const r = super.process(e, s, p); if (!this.yaDa && s.some((x) => x.some((c) => c.some((v) => v !== 0)))) { this.yaDa = true; this.port.postMessage({ da: currentTime }); } return r; } });`;
const servidor = createServer((q, r) => {
  const f = q.url.split('?')[0], tipo = f.endsWith('.wasm') ? 'application/wasm' : f === '/' ? 'text/html' : 'text/javascript';
  try { r.writeHead(200, { 'content-type': tipo }).end(f === '/' ? '<title>x</title>' : f === '/junto.js' ? junto() : f === '/dados.js' ? DADOS : f === '/aviso.js' ? AVISO : readFileSync(new URL(`.${f}`, raiz))); } catch { r.end(); }
}).listen(0, '127.0.0.1');
await new Promise((r) => servidor.on('listening', r));
const url = `http://127.0.0.1:${servidor.address().port}/`, mediana = (l) => l.sort((a, b) => a - b)[l.length >> 1];
const abre = async (b) => { const p = await b.newPage(); p.on('console', (m) => console.log('  página:', m.text())); await p.goto(url); return p; };

if (que === 'igual' || que === 'gasto') {
  const b = await navegadores[x || 'chromium'].launch({ executablePath: process.env.NAVEGADOR }), p = await abre(b), modos = [...(process.env.MODOS || 'ABC')];
  if (que === 'igual') console.log(await p.evaluate(async (modos) => {
    const m = await import('/design/motor-wasm/cadena.js'), r = {};
    for (const k of modos) r[k] = (await m.sinConexion(k, 10, true)).canales;
    // S y P no empiezan a la vez que A: se mira la segunda mitad. En P cada módulo arranca a otra hora y las ondas no coinciden: ahí vale el nivel, y el de los agudos (la diferencia de cada muestra con la anterior)
    const nivel = (k) => r[k].map((c) => { let s = 0, d = 0; for (let i = c.length >> 1; i < c.length; i++) { s += c[i] ** 2; d += (c[i] - c[i - 1]) ** 2; } return [s, d].map((x) => (10 * Math.log10(2 * x / c.length)).toFixed(2)).join(' y '); }).join(' | ');
    if (modos.some((k) => 'SPp'.includes(k))) for (const k of modos) console.log(`${k}, segunda mitad, izquierda | derecha: nivel y agudos, ${nivel(k)} dB`);
    const dB = (k) => { const desde = 'SPp'.includes(k) ? 0.5 : 0; let d = 0, s = 0; r.A.forEach((c, q) => c.forEach((v, i) => { if (i < desde * c.length) return; d += (r[k][q][i] - v) ** 2; s += v * v; })); return `${k} frente a A: ${d ? (10 * Math.log10(d / s)).toFixed(0) + ' dB' : 'idéntico'} (nivel de A ${(10 * Math.log10(s / r.A[0].length / 2 / (1 - desde))).toFixed(1)} dB)`; };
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
  const una = async (modo, ms, veces, subida) => {
    const b = await navegadores.chromium.launch({ executablePath, ignoreDefaultArgs: ['--mute-audio'], args: ['--headless=new', '--autoplay-policy=no-user-gesture-required', '--enable-blink-features=AudioContextPlaybackStats'] });
    let quitar;
    try {
      const p = await abre(b);
      // El sonido ya en marcha y los worklets cargados, como en la aplicación; lo que se cuenta empieza al montar la cadena
      await p.evaluate(async ([modo, ms, subida]) => { const m = window.m = await import('/design/motor-wasm/cadena.js'), c = window.c = new AudioContext({ latencyHint: ms / 1000, sampleRate: 48000 });
        const s = new ConstantSourceNode(c, { offset: 0 }); s.connect(c.destination); s.start(); await c.resume(); if (subida) await c.audioWorklet.addModule('/aviso.js'); await m.cargar(c, modo); }, [modo, ms, subida]);
      const hilo = () => [...hilos()].filter(([, h]) => /Realtime Audio/.test(h.nombre)).sort((a, b) => b[1].ns - a[1].ns)[0];
      if (veces > 1) quitar = frenar(grupo, [hilo()[0].split('/')[1]], { veces, nucleo: 5 });
      await espera(1500);
      const leer = () => p.evaluate(() => { if (window.fallo) throw new Error(window.fallo); return [c.playbackStats.underrunEvents, c.baseLatency]; });
      const [a] = await leer();
      if (subida) return await mirarSubida(p, hilo()[0]);
      const empieza = Date.now();
      // En P se vuelve con todo puesto; en S, al abrir: por el reloj del sonido, que con huecos se atrasa
      await p.evaluate(async (modo) => { window.guardados = await m.montar(c, modo); if (modo === 'S') while (c.currentTime < window.abre) await new Promise((r) => setTimeout(r, 5)); }, modo);
      const montando = 'PS'.includes(modo) ? (await leer())[0] - a : 0;
      await espera(6000 - (Date.now() - empieza));
      const [d] = await leer(), g = hilo()[1].ns, t = process.hrtime.bigint();
      await espera(segundos * 1000);
      const [z, colchon] = await leer();
      return { montando, abrir: d - a - (modo === 'S' ? montando : 0), puesto: z - d, colchon: 1000 * colchon, gasto: 100 * (hilo()[1].ns - g) / Number(process.hrtime.bigint() - t) };
    } finally { quitar?.(); await b.close(); }
  };
  // Cada 10 ms, lo que lleva gastado el hilo; y la página apunta a qué hora pone cada módulo
  const mirarSubida = async (p, tid) => {
    const gastado = () => Number(readFileSync(`/proc/${tid.replace('/', '/task/')}/schedstat`, 'utf8').split(' ')[0]), notas = [];
    const reloj = setInterval(() => notas.push([performance.timeOrigin + performance.now(), gastado()]), 10);
    await p.evaluate(async () => { window.guardados = await m.montar(c, 'P'); });
    await espera(1500); clearInterval(reloj);
    const hitos = await p.evaluate(async () => { const n = window.guardados.filter((n) => n instanceof AudioWorkletNode);
      const da = await Promise.all(n.map((n) => new Promise((r) => { n.port.onmessage = (e) => { if (e.data?.da !== undefined) r(e.data.da); }; setTimeout(r, 1000, NaN); })));
      return window.hitos.map((h, i) => ({ ...h, da: da[i] })); });
    const uso = (de, a) => { const l = notas.filter(([t]) => t >= de && t <= a); return l.length < 2 ? '—' : (100 * (l.at(-1)[1] - l[0][1]) / 1e6 / (l.at(-1)[0] - l[0][0])).toFixed(0); };
    hitos.forEach(({ id, hora, t, da }, i) => { const fin = hitos[i + 1]?.hora ?? hora + 1000, trozo = (fin - hora) / 4;
      console.log(`${id.padEnd(7)} puesto a los ${String(hora - hitos[0].hora).padStart(4)} ms · da señal ${String(Math.round(1000 * (da - t))).padStart(4)} ms después · gasta (%), por cuartos hasta el siguiente: ${[0, 1, 2, 3].map((q) => uso(hora + q * trozo, hora + (q + 1) * trozo)).join(' ')}`); });
  };
  if (que === 'subida') { await una('P', +(y || 85), +(x || 1), true); servidor.close(); process.exit(0); }
  const modos = [...(process.env.MODOS || 'ABC')];
  for (const veces of (x || '1,4,5.5').split(',').map(Number)) {
    const bien = Object.fromEntries(modos.map((k) => [k, 0]));   // colchones seguidos sin un hueco: con dos, no hace falta seguir
    for (const ms of (y || '10,21,32,43,64').split(',').map(Number)) {
      const r = Object.fromEntries(modos.map((k) => [k, []]));
      for (let v = 0; v < +aperturas; v++) for (const k of v % 2 ? modos.toReversed() : modos) if (bien[k] < 2 && !r[k].some((u) => u.abrir + u.puesto > 20)) r[k].push(await una(k, ms, veces));   // con más de 20, ya no vale
      for (const k of modos) if (r[k].length) {
        bien[k] = r[k].some((u) => u.abrir + u.puesto) ? 0 : bien[k] + 1;
        console.log(`freno ${veces} · ${r[k][0].colchon.toFixed(0)} ms · ${k}${{ P: ' · montando', S: ' · en silencio' }[k] ? `${{ P: ' · montando', S: ' · en silencio' }[k]} ${r[k].map((u) => u.montando)}` : ''} · al abrir ${r[k].map((u) => u.abrir)} · puesto ${r[k].map((u) => u.puesto)} · gasta ${mediana(r[k].map((u) => u.gasto)).toFixed(1)} % · carga ${readFileSync('/proc/loadavg', 'utf8').split(' ')[0]}`);
      }
    }
  }
}
servidor.close(); process.exit(0);
