/**
 * Cuánto gasta. node medir.mjs seguido|primeros|worklet  chromium|firefox|webkit|node  [caso] [aperturas]
 *   seguido: µs por bloque de 128, en tandas alternadas · primeros: un navegador nuevo cada vez, el bloque 1, los 100 y los 1.000
 *   worklet: la comprobación, dentro de un AudioWorklet de verdad (OfflineAudioContext, 20 s de sonido), quitando el montaje vacío
 * Firefox va a pelo, sin Playwright: para descartar que su depurador cambie lo que se mide (no lo cambia).
 * WEBKIT=ruta de pw_run.sh, si el instalado no es el que espera el Playwright del repo.
 * El nativo: node medir.mjs seguido nativo <el programa que deja compilar.sh>
 */
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { loadavg } from 'node:os';
import { execFileSync, spawn } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { filterConfig } from '../../src/assets/js/configs/index.js';
import { opcionesDelWorklet } from '../../src/assets/js/utils/filtroD100.js';
const [modo = 'seguido', donde = 'node', caso = 'ruido', veces = 10] = process.argv.slice(2);
const lee = (f) => readFileSync(new URL(f, import.meta.url));
const W = '../../src/assets/js/worklets/';
const FICHEROS = { filtro: `${W}synthiFilter.worklet.js`, oscilador: `${W}synthOscillator.worklet.js`, wasm: './envoltorio.js' };
const textos = Object.values(FICHEROS).map(f => lee(f).toString());
const opciones = { bajo: opcionesDelWorklet(filterConfig.lowPass), alto: opcionesDelWorklet(filterConfig.highPass) };
const wasm = lee('./motor.wasm');
const mediana = (l) => [...l].sort((x, y) => x - y)[l.length >> 1];
const n1 = (x) => x.toFixed(1).padStart(8);
const cargas = [loadavg()[0]];

if (donde === 'nativo') {
  const o = opciones.bajo, c = o.circuito, f = c.frecuencia, r = c.resonancia;
  console.log(execFileSync(caso, [c.tope.alto, c.tope.bajo, f.voltiosPorOctava, f.poloUnidad, f.gananciaEnCero, f.gananciaMaxima, f.codo, r.mando, r.divisor, r.pendiente, r.codo, r.resistencia,
    c.chip.celda, c.chip.etapa, c.chip.ruido, c.salida.tauChip, c.salida.tauNivel, c.salida.ganancia, 0, o.resistenciaDeResponse, o.entradaDeEtapa, o.oscila, o.realimentacionCritica, o.reposo].map(String)).toString());
  process.exit();
}
const tabla = (r) => {
  console.log(`${'µs por bloque'.padEnd(26)}      js     p99    wasm     p99   veces  patrón`);
  for (const [k, x] of Object.entries(r)) console.log(k.padEnd(26) + n1(x.js[0]) + n1(x.js[1]) + n1(x.wasm[0]) + n1(x.wasm[1]) + (x.wasm[0] / x.js[0]).toFixed(2).padStart(8) + n1(x.patron[0]));
};
if (donde === 'node') {
  const { seguido } = await import('./trabajador.js');
  tabla(await seguido({ textos, opciones, wasm }));
} else {
  let pagina = '', alLlegar = null;
  const s = createServer((q, a) => {
    if (q.method === 'POST') { let x = ''; q.on('data', y => { x += y; }).on('end', () => { a.end(); alLlegar?.(JSON.parse(x)); }); return; }
    const cabeceras = { 'Cross-Origin-Opener-Policy': 'same-origin', 'Cross-Origin-Embedder-Policy': 'require-corp', 'Content-Type': 'text/javascript' };
    const de = { '/trabajador.js': './trabajador.js', '/banco.js': './banco.js', '/filtro.js': FICHEROS.filtro, '/oscilador.js': FICHEROS.oscilador, '/wasm.js': FICHEROS.wasm }[q.url];
    a.writeHead(200, de ? cabeceras : { ...cabeceras, 'Content-Type': 'text/html' });
    a.end(de ? lee(de) : `<!doctype html><title>banco</title>${pagina}`);
  });
  await new Promise(f => s.listen(0, '127.0.0.1', f));
  const motor = (await import('playwright')).default[donde];
  const aPelo = async (hacer, que) => {
    const perfil = mkdtempSync(`${tmpdir()}/firefox-`);
    writeFileSync(`${perfil}/user.js`, 'user_pref("privacy.reduceTimerPrecision", false);user_pref("browser.shell.checkDefaultBrowser", false);user_pref("datareporting.policy.dataSubmissionEnabled", false);');
    const datos = JSON.stringify({ ...que, opciones, cede: process.env.CEDER !== '0', wasm: [...wasm] }).replaceAll('<', '\\u003c');
    pagina = `<script type="module">let r; try { r = await (${hacer})(${datos}); } catch (e) { r = { error: String(e) }; } fetch('/', { method: 'POST', body: JSON.stringify(r) });</script>`;
    const r = new Promise(f => { alLlegar = f; });
    const p = spawn(motor.executablePath(), ['--headless', '--no-remote', '--profile', perfil, `http://127.0.0.1:${s.address().port}/`], { stdio: 'ignore' });
    try {
      const x = await r;
      if (x.error) throw new Error(x.error);
      return x.r;
    } finally {
      await new Promise(f => { p.on('exit', f); p.kill(); });
      rmSync(perfil, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    }
  };
  const abrir = async (hacer, que) => {
    if (donde === 'firefox') return aPelo(hacer, que);
    const b = await motor.launch(donde === 'webkit' && process.env.WEBKIT ? { executablePath: process.env.WEBKIT } : {});
    try {
      const p = await b.newPage();
      await p.goto(`http://127.0.0.1:${s.address().port}/`);
      const r = await p.evaluate(hacer, { ...que, opciones, cede: process.env.CEDER !== '0', wasm: [...wasm] });
      if (r.error) throw new Error(r.error);
      return r.r;
    } finally { await b.close(); }
  };
  const enTrabajador = (d) => new Promise((f) => {
    const w = new Worker('/trabajador.js', { type: 'module' });
    w.onmessage = ({ data }) => f(data); w.onerror = (e) => f({ error: e.message });
    w.postMessage({ ...d, wasm: new Uint8Array(d.wasm) });
  });
  if (modo === 'seguido') tabla(await abrir(enTrabajador, { modo, textos }));
  if (modo === 'primeros') {
    const l = { js: [], wasm: [] }, js = caso.includes('ondas') ? 1 : 0;
    for (let i = 0; i < +veces; i++) for (const cual of i % 2 ? ['wasm', 'js'] : ['js', 'wasm']) l[cual].push(await abrir(enTrabajador, { modo, textos: [textos[cual === 'js' ? js : 2]], cual, nombre: caso }));
    console.log(`${donde}, ${caso}: mediana de ${veces} aperturas (y la peor), µs\n           hacerlo         bloque 1        los 100         los 1.000       el más largo de los 100`);
    for (const [k, x] of Object.entries(l)) console.log(k.padEnd(6) + ['hacer', 'uno', 'cien', 'mil', 'peor'].map(q => `${mediana(x.map(y => y[q])).toFixed(0).padStart(8)} (${Math.max(...x.map(y => y[q])).toFixed(0)})`).join(''));
  }
  if (modo === 'worklet') {
    const r = await abrir(async (d) => {
      const S = 20, sale = {};
      const montar = async (nombre) => {
        const c = new OfflineAudioContext(1, S * 48000, 48000);
        for (const f of ['/filtro.js', '/oscilador.js', '/wasm.js']) await c.audioWorklet.addModule(f);
        const b = c.createBuffer(1, 48000, 48000), x = b.getChannelData(0); for (let i = 0; i < x.length; i++) x[i] = Math.random() - 0.5;
        const de = new AudioBufferSourceNode(c, { buffer: b, loop: true }), dos = new ConstantSourceNode(c, { offset: 0.1 });
        de.start(); dos.start();
        let n = new GainNode(c);
        if (/ilt/.test(nombre)) { n = new AudioWorkletNode(c, nombre, { parameterData: { response: 5, level: 1 }, processorOptions: { ...d.opciones.bajo, wasm: new Uint8Array(d.wasm) } }); dos.connect(n.parameters.get('cutoffControl')); }
        if (/sci/.test(nombre)) n = new AudioWorkletNode(c, nombre, { numberOfInputs: 1, numberOfOutputs: 2, parameterData: { sineLevel: 1, sawLevel: 1, triLevel: 1, pulseLevel: 1 }, processorOptions: { mode: 'multi', wasm: new Uint8Array(d.wasm) } });
        if (!/sci/.test(nombre)) de.connect(n);
        n.connect(c.destination);
        const t = performance.now(), sonido = await c.startRendering();
        const ms = performance.now() - t;
        let e = 0; for (const v of sonido.getChannelData(0)) e += v * v;
        if (!(e > 1)) throw new Error(`${nombre} no suena`);
        (sale[nombre] ??= []).push(ms * 1000 / (S * 375));
      };
      for (let i = 0; i < 9; i++) for (const n of ['vacio', 'synthi-filter', 'filtro-wasm', 'synth-oscillator', 'oscilador-wasm']) await montar(n);
      return { r: sale };
    }, {});
    const m = Object.fromEntries(Object.entries(r).map(([k, l]) => [k, mediana(l)]));
    for (const [k, x] of Object.entries(m)) console.log(k.padEnd(18) + n1(k === 'vacio' ? x : x - m.vacio));
  }
  s.close();
}
cargas.push(loadavg()[0]);
console.log(`${donde} ${modo}; carga del ordenador, antes y después: ${cargas.map(x => x.toFixed(1)).join(' y ')}`);
process.exit();
