#!/usr/bin/env node
// ¿Corren todos los módulos de un sonido de ejemplo, y suena entero? Lo abre muchas veces, cada vez en un navegador nuevo.
//   node design/coste/corren.mjs <web>[,<web>…] [sonido=ritmo] [veces=10]      las versiones, alternadas
//   COMO=persona   (lo normal) página apagada, la llave, y el sonido entre 0 y 1,5 s después
//   COMO=dentro    como lo abría dentro.mjs hasta el 28-dic-2026: solo el primer módulo espera al envoltorio que cuenta
//   RETRASO=300    con COMO=dentro, el envoltorio llega esos ms más tarde
//   SIN=ruido/1    al acabar, quita ese módulo y vuelve a medir: lo que baja cada banda si falta de verdad
//   APUNTES=<fichero>  todo, un JSON por página
// De cada módulo: si lo cuenta (si se registró con el envoltorio puesto), cuántos bloques ha corrido y el nivel que saca. Aparte, el nivel de lo que
// sale por los altavoces en tres bandas, que no depende del envoltorio: en `ritmo`, bombo por debajo de 150 Hz, caja en medio y platillo por encima de 7 kHz.
import { appendFileSync } from 'node:fs';
import { abrir } from '../tutoriales/servir.mjs';

const [webs = '../../src', sonido = 'ritmo', veces = '10'] = process.argv.slice(2);
const { COMO = 'persona', RETRASO = 0, SIN, APUNTES } = process.env, espera = (t) => new Promise(r => setTimeout(r, t));

const ENVOLVER = () => {
  const registrar = globalThis.registerProcessor;
  globalThis.registerProcessor = (nombre, clase) => registrar(nombre, class extends clase {
    constructor(o) { super(o); const p = o?.processorOptions; if (p?.__m) { this.__m = new Float64Array(p.__m); this.__k = p.__id * 4; this.__m[this.__k + 2] = 1; } }
    process(e, s, p) {
      const v = super.process(e, s, p), m = this.__m;
      if (m) { const k = this.__k; m[k]++; const b = s[0]?.[0]; if (b) { let x = 0; for (let i = 0; i < b.length; i++) x += b[i] * b[i]; m[k + 1] += x / b.length; } if (v === false) m[k + 3]++; }
      return v;
    }
  });
};
const PAGINA = `(${(fuente, como, retraso) => {
  const mete = AudioWorklet.prototype.addModule, puesto = new WeakMap(), Real = window.AudioWorkletNode;
  const pon = async (w) => { if (retraso) await new Promise(r => setTimeout(r, retraso)); await mete.call(w, URL.createObjectURL(new Blob([fuente], { type: 'text/javascript' }))); };
  AudioWorklet.prototype.addModule = async function (...a) {
    if (!puesto.has(this)) { puesto.set(this, pon(this)); await puesto.get(this); } else if (como !== 'dentro') await puesto.get(this);
    return mete.apply(this, a);
  };
  const nodos = window.__nodos = [], m = window.__m = new SharedArrayBuffer(8 * 4 * 4096);
  window.AudioWorkletNode = class AudioWorkletNode extends Real {
    constructor(c, nombre, o = {}) {
      const id = nodos.length;
      super(c, nombre, { ...o, processorOptions: { ...o.processorOptions, __id: id, __m: m } });
      const n = { nombre, id, n: this, copia: /utils\/calentar\.js/.test(new Error().stack), va: new Set(), errores: 0 }; nodos.push(n); this.__va = n.va;
      this.addEventListener('processorerror', () => n.errores++);
    }
  };
  const P = AudioNode.prototype, { connect, disconnect } = P;
  P.connect = function (a, ...r) { this.__va?.add(a); return connect.call(this, a, ...r); };
  P.disconnect = function (...a) { if (typeof a[0] === 'object') this.__va?.delete(a[0]); else this.__va?.clear(); return disconnect.apply(this, a); };
  window.__mide = async (s) => {
    const { engine } = window._synthApp, ctx = engine.audioCtx, fs = ctx.sampleRate;
    if (!window.__oido) {
      await mete.call(ctx.audioWorklet, `data:text/javascript,${encodeURIComponent(`registerProcessor('__oido', class extends AudioWorkletProcessor {
        constructor() { super(); this.port.onmessage = ({ data }) => { this.b = new Float32Array(data); this.i = 0; }; }
        process([e]) { if (this.b) { const n = e[0]?.length ?? 128; for (const c of e) for (let i = 0; i < c.length && this.i + i < this.b.length; i++) this.b[this.i + i] += c[i]; this.i += n; if (this.i >= this.b.length) { this.port.postMessage(this.b); this.b = null; } } return true; } })`)}`);
      window.__oido = new Real(ctx, '__oido'); connect.call(engine.merger, window.__oido);
    }
    const v = new Float64Array(m), a = v.slice(), t = ctx.currentTime;
    const b = await new Promise(r => { window.__oido.port.onmessage = ({ data }) => r(data); window.__oido.port.postMessage(Math.round(s * fs)); });
    const l = v.slice(), bloques = (ctx.currentTime - t) * fs / 128;
    const banda = async (...f) => {
      const o = new OfflineAudioContext(1, b.length, fs), q = o.createBuffer(1, b.length, fs); q.copyToChannel(b, 0);
      let n = new AudioBufferSourceNode(o, { buffer: q }); n.start();
      for (const [type, frequency] of f) for (let i = 0; i < 3; i++) { const k = new BiquadFilterNode(o, { type, frequency }); connect.call(n, k); n = k; }
      connect.call(n, o.destination); const d = (await o.startRendering()).getChannelData(0); let x = 0; for (const y of d) x += y * y; return +(10 * Math.log10(x / d.length + 1e-20)).toFixed(1);
    };
    return {
      grave: await banda(['lowpass', 150]), medio: await banda(['highpass', 700], ['lowpass', 3000]), agudo: await banda(['highpass', 7000]),
      modulos: nodos.filter(x => !x.copia && x.n.context === ctx).map(({ nombre, id, errores }) => ({ nombre, id, contado: a[id * 4 + 2] === 1, corre: +((l[id * 4] - a[id * 4]) / bloques).toFixed(2), nivel: +(10 * Math.log10((l[id * 4 + 1] - a[id * 4 + 1]) / Math.max(1, l[id * 4] - a[id * 4]) + 1e-20)).toFixed(1), muerto: l[id * 4 + 3], errores })),
      copias: nodos.filter(x => x.copia).length
    };
  };
  window.__estado = () => {
    const app = window._synthApp, c = app.engine.audioCtx, g = app.dormancyManager;
    const de = (r) => Object.entries(r?.connections ?? {}).map(([k, v]) => `${k} de ${nodos.findIndex(x => x.n === v?.source)}`);
    return { contexto: c.state, t: c.currentTime, listos: app.engine.workletReady, despiertos: [...(g?._moduleStates ?? [])].filter(([, s]) => !s.isDormant).map(([k]) => k),
      noCuadran: [...(g?._moduleStates ?? [])].filter(([k, s]) => { const x = g._findModule(k); return x && x._isDormant !== undefined && x._isDormant !== s.isDormant; }).map(([k]) => k),
      pines5: de(app._panel3Routing), pines6: de(app._panel6Routing), fallos: [...(app._panel3Routing?.fallos ?? []), ...(app._panel6Routing?.fallos ?? [])],
      sueltos: nodos.filter(x => !x.copia && !x.va.size).map(x => `${x.nombre} ${x.id}`) };
  };
}})(${JSON.stringify(`(${ENVOLVER})()`)}, ${JSON.stringify(COMO)}, ${+RETRASO})`;

const TODOS = { ritmo: ['noise-generator', 'noise-generator', 'synthi-filter', 'synthi-filter', 'envelope-shaper', 'envelope-shaper', 'envelope-shaper', 'synth-oscillator', 'sequencer'] };
const cuenta = {};
for (let vez = 1; vez <= +veces; vez++) for (const web of webs.split(',')) {
  const persona = COMO !== 'dentro', pausa = Math.round(Math.random() * 1500), t0 = Date.now();
  const { page, cerrar, errores } = await abrir({ web, antes: PAGINA, almacen: persona ? { 'synthigme-encender-al-abrir': 'false' } : {}, cabeceras: { 'Cross-Origin-Opener-Policy': 'same-origin', 'Cross-Origin-Embedder-Policy': 'require-corp' } });
  await page.evaluate(async ({ id, persona, pausa }) => {
    const app = window._synthApp, abre = () => document.dispatchEvent(new CustomEvent('synth:sonidos', { detail: { id } }));
    if (persona) { document.dispatchEvent(new CustomEvent('synth:alternarEncendido', { detail: { encendido: true } })); await new Promise(r => setTimeout(r, pausa)); return abre(); }
    await app.ensureAudio(); await app.engine.audioCtx.resume(); await app.engine.ensureWorkletReady();
    window.__gira = new Worker(URL.createObjectURL(new Blob(['for (;;);'], { type: 'text/javascript' })));   // como el reloj de dentro.mjs, que no para
    abre();
  }, { id: sonido, persona, pausa });
  await espera(persona ? 4000 : 6000);
  const r = await page.evaluate(() => window.__mide(4)), estado = await page.evaluate(() => window.__estado());
  const nombre = web.replace(/\/src$/, '').split('/').pop(), corren = r.modulos.filter(m => m.corre > 0.9 && m.nivel > -150), sinContar = r.modulos.filter(m => !m.contado).map(m => m.nombre);
  const falta = [...TODOS[sonido] ?? []]; for (const m of corren) { const i = falta.indexOf(m.nombre); if (i >= 0) falta.splice(i, 1); }
  let sin;
  if (SIN) { sin = await page.evaluate(async (cual) => { const [k, i] = cual.split('/'), l = window.__nodos.filter(x => !x.copia && x.nombre === (k === 'ruido' ? 'noise-generator' : 'synthi-filter')); l[i - 1].n.disconnect(); return window.__mide(4); }, SIN); }
  const c = cuenta[nombre] ??= { paginas: 0, incompletas: 0, sinContar: 0, grave: [], medio: [], agudo: [] }; c.paginas++; if (falta.length) c.incompletas++; if (sinContar.length) c.sinContar++; for (const k of ['grave', 'medio', 'agudo']) c[k].push(r[k]);
  console.log(`${nombre} ${vez} (${((Date.now() - t0) / 1000).toFixed(0)} s, pausa ${persona ? pausa : '-'}): sale ${r.grave} / ${r.medio} / ${r.agudo} dB; corren ${corren.length}, copias ${r.copias}${falta.length ? `; NO CORREN ${falta}` : ''}${sinContar.length ? `; SIN CONTAR ${sinContar}` : ''}${errores.length ? `; errores ${errores.length}` : ''}${sin ? `; sin ${SIN}: ${sin.grave} / ${sin.medio} / ${sin.agudo} dB` : ''}`);
  if (APUNTES) appendFileSync(APUNTES, JSON.stringify({ nombre, vez, como: COMO, retraso: +RETRASO, pausa, sonido, ...r, falta, sinContar, estado, errores }) + '\n');
  await cerrar();
}
for (const [n, c] of Object.entries(cuenta)) { const rango = (l) => `${Math.min(...l)} a ${Math.max(...l)}`; console.log(`${n}: ${c.paginas} páginas, ${c.incompletas} incompletas, ${c.sinContar} con módulos sin contar; graves ${rango(c.grave)}, medios ${rango(c.medio)}, agudos ${rango(c.agudo)} dB`); }
process.exit(0);
