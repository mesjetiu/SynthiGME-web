#!/usr/bin/env node
// Los colchones sueltos que llegan tarde con el sonido ya puesto, y de quién es la culpa: del propio hilo del sonido (trabaja de más) o de que no le tocaba
// (lo tenía el freno, u otro). Sin tocar nada, durante un rato.
//   FRENO=3.6 node design/coste/sueltos.mjs <caso> [colchón en ms=44] [segundos=60] [web=../../src]
//   caso: un sonido de ejemplo (ritmo), o vacia:<vueltas>, una página sin el Synthi con un worklet que gasta siempre lo mismo;
//         vacia:<vueltas>:<pasos>, además pinta en WebGL a pantalla completa, más cuantos más pasos
//   DESPEJA=1   los demás hilos del navegador, fuera del núcleo del sonido · ANTES=@<fichero>, como en abriendo.mjs, con el sonido ya puesto
//   DETALLE=1  cada colchón de más de 100, uno a uno
// Cada 2 ms, un vigilante lee cuánto han trabajado y cuánto han esperado turno el hilo del sonido y el freno (schedstat), y en qué núcleo están los hilos
// del navegador que más gastan. «otro» es lo que el del sonido ha esperado sin que lo tuviera el freno.
import { execFileSync, spawn } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, unlinkSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { chromium } from 'playwright';
import { abrir } from '../tutoriales/servir.mjs';
import { hilos } from './aplicacion.mjs';
import { VIGIA, calentado } from './calor.mjs';
import { apartar, dentroDeUnGrupo, frenar } from './freno.mjs';

const { FRENO, DESPEJA, DETALLE, NUCLEO = '5' } = process.env;
const ANTES = process.env.ANTES?.replace(/^@(.+)$/, (_, f) => readFileSync(f, 'utf8'));
const [caso = 'ritmo', ms = '44', segundos = '60', web = '../../src'] = process.argv.slice(2);
const grupo = FRENO && dentroDeUnGrupo(), espera = (t) => new Promise(r => setTimeout(r, t));
const cache = `${homedir()}/.cache/ms-playwright`;
const ejecutable = process.env.CHROMIUM ?? readdirSync(cache).filter(d => /^chromium-\d+$/.test(d)).sort((a, b) => b.split('-')[1] - a.split('-')[1])
  .map(d => `${cache}/${d}/chrome-linux64/chrome`).find(existsSync);
const lanzar = chromium.launch.bind(chromium);
chromium.launch = (o = {}) => lanzar({ ...o, executablePath: ejecutable, ignoreDefaultArgs: ['--mute-audio'], args: [...(o.args ?? []), '--autoplay-policy=no-user-gesture-required', '--headless=new', '--enable-blink-features=AudioContextPlaybackStats'] });
const otros = () => { const [, u, n, s, , , i, b] = readFileSync('/proc/stat', 'utf8').split('\n')[0].split(/\s+/).map(Number); return (u + n + s + i + b) * 1e7 - [...hilos().values()].reduce((s, h) => s + h.ns, 0); };
const APUNTA = `registerProcessor('apunta', class extends AudioWorkletProcessor {
  constructor() { super(); this.d = new Float64Array(400000); this.n = 0; this.port.onmessage = () => { this.port.postMessage(this.d.slice(0, this.n)); this.n = 0; }; }
  process() { if (this.n < this.d.length) { this.d[this.n++] = currentFrame / 128; this.d[this.n++] = Date.now(); } return true; } });
  registerProcessor('gasta', class extends AudioWorkletProcessor {
  constructor(o) { super(); this.v = o.processorOptions.vueltas; this.x = 0.1; }
  process(i, o) { const s = o[0][0]; let x = this.x; for (let k = 0; k < this.v; k++) x = x * 0.999 + 0.0001 * (x - x * x * x / 6) + 1e-5; this.x = x > 1 ? 0.1 : x; s.fill(x * 0.001); return true; } })`;
const VIGILA = `const fs = require('fs'), [sale, ...hs] = process.argv.slice(1), l = [], nada = new Int32Array(new SharedArrayBuffer(4));
  const f = hs.map((h, i) => fs.openSync('/proc/' + h + (i < 2 ? '/schedstat' : '/stat'), 'r')), b = Buffer.alloc(600);
  let fin = false; process.on('SIGTERM', () => { fin = true; });
  const lee = () => { const r = [performance.timeOrigin + performance.now()]; f.forEach((d, i) => { try { const t = b.toString('latin1', 0, fs.readSync(d, b, 0, 600, 0));
    if (i < 2) { const [a, c] = t.split(' ').map(Number); r.push(a / 1e6, c / 1e6); } else { const c = t.slice(t.lastIndexOf(')') + 2).split(' '); r.push(c[0] === 'R' ? +c[36] : -1); } } catch { r.push(-1); } }); l.push(r); };
  const vez = () => { for (let i = 0; i < 50; i++) { lee(); Atomics.wait(nada, 0, 0, 2); } if (fin) { fs.writeFileSync(sale, JSON.stringify(l)); process.exit(0); } setImmediate(vez); }; vez();`;

let page, cerrar, quitar;
if (/^vacia/.test(caso)) {
  const nav = await chromium.launch(); page = await nav.newPage(); cerrar = () => nav.close();
  await page.route('http://localhost/', r => r.fulfill({ contentType: 'text/html', body: '<!doctype html><title>vacía</title>' })); await page.goto('http://localhost/');
  await page.evaluate(async ({ apunta, ms, vueltas, pasos }) => {
    const c = window.__c = new AudioContext({ latencyHint: ms / 1000, sampleRate: 48000 });
    await c.audioWorklet.addModule(URL.createObjectURL(new Blob([apunta], { type: 'text/javascript' })));
    new AudioWorkletNode(c, 'gasta', { numberOfInputs: 0, processorOptions: { vueltas } }).connect(c.destination); await c.resume();
    if (!pasos) return;
    const l = Object.assign(document.body.appendChild(document.createElement('canvas')), { width: 1280, height: 720 }).getContext('webgl'), p = l.createProgram();
    for (const [t, s] of [[l.VERTEX_SHADER, 'attribute vec2 a; void main() { gl_Position = vec4(a, 0., 1.); }'], [l.FRAGMENT_SHADER, `precision highp float; uniform float t; void main() { float x = t; for (int i = 0; i < ${pasos}; i++) x = x * .99 + .01 * gl_FragCoord.x * x; gl_FragColor = vec4(fract(x)); }`]]) { const h = l.createShader(t); l.shaderSource(h, s); l.compileShader(h); l.attachShader(p, h); }
    l.linkProgram(p); l.useProgram(p); l.bindBuffer(l.ARRAY_BUFFER, l.createBuffer()); l.bufferData(l.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), l.STATIC_DRAW); l.enableVertexAttribArray(0); l.vertexAttribPointer(0, 2, l.FLOAT, false, 0, 0);
    const u = l.getUniformLocation(p, 't'), pinta = (t) => { l.uniform1f(u, t % 1); l.drawArrays(l.TRIANGLES, 0, 3); requestAnimationFrame(pinta); }; pinta(0);
  }, { apunta: APUNTA, ms: +ms, vueltas: +caso.split(':')[1], pasos: +(caso.split(':')[2] ?? 0) });
} else {
  ({ page, cerrar } = await abrir({ web, antes: { content: VIGIA }, almacen: { 'synthigme-latency-mode': String(ms / 1000) } }));
  console.log(await calentado(page));     // el sonido se abre un segundo después, y lo cortaría
  await page.evaluate(async (apunta) => {
    const app = window._synthApp; await app.ensureAudio(); const c = window.__c = app.engine.audioCtx; await c.resume(); await app.engine.ensureWorkletReady();
    await c.audioWorklet.addModule(URL.createObjectURL(new Blob([apunta], { type: 'text/javascript' })));
  }, APUNTA);
}
try {
  const [porTanda, kHz] = await page.evaluate(() => { const c = window.__c; (window.__apunta = new AudioWorkletNode(c, 'apunta', { numberOfInputs: 0 })).connect(c.destination); return [Math.round(c.baseLatency * c.sampleRate / 128), c.sampleRate / 1000]; });
  const hilo = [...hilos()].filter(([, h]) => /Realtime Audio/.test(h.nombre)).sort((a, b) => b[1].ns - a[1].ns)[0][0], [, tid] = hilo.split('/');
  if (DESPEJA) apartar([...hilos()].filter(([, h]) => h.nombre !== 'node').map(([k]) => k.split('/')[0]), +NUCLEO);
  if (grupo) quitar = frenar(grupo, [tid], { veces: +FRENO, nucleo: +NUCLEO }); else execFileSync('taskset', ['-cp', NUCLEO, tid], { stdio: 'ignore' });
  await espera(1000);
  if (!/^vacia/.test(caso)) await page.evaluate((id) => document.dispatchEvent(new CustomEvent('synth:sonidos', { detail: { id } })), caso);
  await espera(6000);
  if (ANTES) { await page.evaluate(`(async () => { const app = window._synthApp, c = window.__c; ${ANTES} })()`); await espera(2000); }
  const a = hilos(); await espera(1000);
  const gordos = [...hilos()].filter(([k, h]) => k !== hilo && !/^node|libuv/.test(h.nombre)).map(([k, h]) => [k, h.nombre, h.ns - (a.get(k)?.ns ?? 0)]).sort((x, y) => y[2] - x[2]).slice(0, 8);
  const pf = grupo ? readFileSync(`${grupo}/freno/cgroup.threads`, 'utf8').trim().split('\n')[0] : hilo.split('/')[0];
  const barra = (k) => k.replace('/', '/task/'), sale = `${tmpdir()}/sueltos-${process.pid}.json`;
  const v = spawn('taskset', ['-c', '0-4', process.execPath, '-e', VIGILA, sale, barra(hilo), `${pf}/task/${pf}`, ...gordos.map(g => barra(g[0]))], { stdio: ['ignore', 'inherit', 'inherit'] });
  await espera(500);
  const recoge = () => page.evaluate(() => new Promise(r => { window.__apunta.port.onmessage = (e) => r([...e.data]); window.__apunta.port.postMessage(0); }));
  const huecos = () => page.evaluate(() => window.__c.playbackStats?.underrunEvents);
  await recoge(); const h0 = await huecos(), o0 = otros(), t0 = process.hrtime.bigint();
  await espera(segundos * 1000);
  const compañia = 100 * (otros() - o0) / Number(process.hrtime.bigint() - t0), h1 = await huecos(), d = await recoge();
  await new Promise(r => { v.on('exit', r); v.kill('SIGTERM'); });
  const l = JSON.parse(readFileSync(sale)); unlinkSync(sale);
  const b = []; for (let i = 0; i < d.length; i += 2) b.push([d[i], d[i + 1]]);
  const esperas = new Array(porTanda).fill(0); for (let i = 1; i < b.length; i++) esperas[b[i][0] % porTanda] += b[i][1] - b[i - 1][1] > 0.15 * ms ? 1 : 0;
  const cero = esperas.indexOf(Math.max(...esperas)), dura1 = porTanda * 128 / kHz, tandas = [];
  let j = 0; const en = (t) => { while (j > 0 && l[j][0] > t) j--; while (j < l.length - 1 && l[j + 1][0] <= t) j++; return j; };
  for (let i = b.findIndex(x => x[0] % porTanda === cero); i + porTanda <= b.length; i += porTanda) {
    const ini = b[i][1], fin = b[i + porTanda - 1][1], x = en(ini), y = Math.min(en(fin) + 1, l.length - 1), A = l[x], B = l[y];
    let salto = 0; for (let k = x + 1; k <= y; k++) salto = Math.max(salto, l[k][0] - l[k - 1][0]);
    const aqui = gordos.map((g, n) => l.slice(x, y + 1).filter(q => q[5 + n] === +NUCLEO).length);
    tandas.push({ t: ini - b[0][1], dura: 100 * (fin - ini) * porTanda / (porTanda - 1) / dura1, pared: B[0] - A[0], trab: B[1] - A[1], esp: B[2] - A[2], freno: grupo ? B[3] - A[3] : 0, espf: grupo ? B[4] - A[4] : 0, salto, aqui });
  }
  const media = (q, k) => q.length ? q.reduce((s, x) => s + x[k], 0) / q.length : 0, ord = tandas.map(x => x.dura).sort((x, y) => x - y), p = (q) => ord[Math.floor(q * (ord.length - 1))]?.toFixed(0);
  const di = (q) => `pared ${media(q, 'pared').toFixed(1)}, trabaja ${media(q, 'trab').toFixed(1)}, espera ${media(q, 'esp').toFixed(1)} (el freno trabaja ${media(q, 'freno').toFixed(1)} y espera ${media(q, 'espf').toFixed(1)}), otro ${(media(q, 'esp') - media(q, 'freno')).toFixed(1)}`;
  const tarde = tandas.filter(x => x.dura > 100), bien = tandas.filter(x => x.dura <= +p(0.75));
  console.log(`${caso} · colchón ${dura1.toFixed(0)} ms${DESPEJA ? ' · despejado' : ''} · ${segundos} s, ${tandas.length} colchones: tarde ${tarde.length}, de más de 80 ${tandas.filter(x => x.dura > 80).length}, huecos ${h1 - h0} · mitad ${p(.5)}, 90 % ${p(.9)}, 99 % ${p(.99)}, peor ${p(1)} · compañía ${compañia.toFixed(0)}`);
  console.log(`   normales, en ms: ${di(bien)}`); if (tarde.length) console.log(`   tarde, en ms:    ${di(tarde)}`);
  const cuenta = (q) => gordos.map((g, n) => `${g[1]} ${(g[2] / 1e7).toFixed(0)} %: ${(q.reduce((s, x) => s + x.aqui[n], 0) / (q.length || 1)).toFixed(1)}`).join(' · ');
  console.log(`   en su núcleo, muestras por colchón, normales: ${cuenta(bien)}`); if (tarde.length) console.log(`   en su núcleo, tarde: ${cuenta(tarde)}`);
  if (DETALLE) for (const x of tarde) console.log(`     a los ${(x.t / 1000).toFixed(2)} s: ${x.dura.toFixed(0)} % · ${di([x])} · hueco del vigilante ${x.salto.toFixed(0)} · ${gordos.map((g, n) => x.aqui[n] ? `${g[1]} ${x.aqui[n]}` : '').filter(Boolean).join(', ')}`);
} finally { quitar?.(); await cerrar(); }
process.exit(0);
