#!/usr/bin/env node
// Un sonido con el secuenciador grabado, ¿empieza por la primera nota? Lo abre dos veces en cada página nueva, y dice cuándo se empieza a oír, por qué paso va entonces, leyendo
// las llaves que saca el secuenciador (sonidos/catalogo.js), y lo que sonaba en los 25 ms de antes de ese pulso. Horas del contexto, desde que se pide.
//   ATASCO=400  el hilo del sonido, atascado de verdad ese rato (ms) desde que se abre: hace esperar al volumen sin frenar el ordenador
//   NAVEGADOR=chromium|firefox|webkit (WEBKIT=<su pw_run.sh>) node design/coste/principio.mjs [ritmo,secuencia] [colchón en ms=55] [páginas=5] [web=../../src]
// Como en abriendo.mjs, el Chromium más nuevo que haya, y con sus cuentas de cortes a la vista: sin ellas la aplicación no espera (utils/ponerseAlDia.js).
import { existsSync, readdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { chromium } from 'playwright';
import { abrir } from '../tutoriales/servir.mjs';
import { sonidoDe } from '../../src/assets/js/sonidos/catalogo.js';
const { NAVEGADOR = 'chromium', ATASCO = '0' } = process.env, [cuales = 'ritmo,secuencia', colchon = '55', paginas = '5', web = '../../src'] = process.argv.slice(2);
const cache = `${homedir()}/.cache/ms-playwright`, lanzar = chromium.launch.bind(chromium);
const ejecutable = process.env.CHROMIUM ?? readdirSync(cache).filter(d => /^chromium-\d+$/.test(d)).sort((a, b) => b.split('-')[1] - a.split('-')[1]).map(d => `${cache}/${d}/chrome-linux64/chrome`).find(existsSync);
chromium.launch = (o = {}) => lanzar({ ...o, executablePath: ejecutable, args: [...(o.args ?? []), '--headless=new', '--enable-blink-features=AudioContextPlaybackStats'] });
const OIDO = `registerProcessor('oido', class extends AudioWorkletProcessor {
  constructor() { super(); this.l = []; this.hasta = 0; this.port.onmessage = ({ data }) => { if (data.atasca) this.hasta = currentTime + data.atasca / 1000; else { this.port.postMessage(this.l); this.l = []; } }; }
  process([sale, sec]) {
    let p = 0; for (const c of sale) for (const v of c) p = Math.max(p, Math.abs(v));
    this.l.push([currentTime, p, ...[4, 7, 10, 12].map(c => +((sec[c]?.[0] ?? 0) > 0.01))]);
    if (currentTime < this.hasta) { const fin = Date.now() + 5; while (Date.now() < fin); }
    return true;
  } });`;
let mal = 0;
for (const id of cuales.split(',')) for (let n = 0; n < +paginas; n++) {
  const { page, cerrar, errores } = await abrir({ web, almacen: { 'synthigme-latency-mode': String(+colchon / 1000) } });
  const r = await Promise.race([new Promise(x => setTimeout(() => x(null), 60000)), page.evaluate(async ({ id, OIDO, atasco }) => {
    const espera = (t) => new Promise(r => setTimeout(r, t)), { engine: e, _sequencerModule: sec } = window._synthApp, c = e.audioCtx;
    await e.ensureWorkletReady(); c.resume(); await espera(3500);
    await c.audioWorklet.addModule(URL.createObjectURL(new Blob([OIDO], { type: 'text/javascript' })));
    const oido = new AudioWorkletNode(c, 'oido', { numberOfInputs: 2, numberOfOutputs: 1 });
    e.merger.connect(oido, 0, 0); sec.workletNode.connect(oido, 0, 1); oido.connect(c.destination);
    await espera(300);
    const veces = [], original = sec.volverAlPrincipio; let hora = null;
    if (original) sec.volverAlPrincipio = function (h) { const si = original.call(this, h); if (si) hora = h; return si; };
    for (let v = 0; v < 2; v++) {
      const t0 = c.currentTime; hora = null;
      if (atasco && !v) oido.port.postMessage({ atasca: atasco });
      document.dispatchEvent(new CustomEvent('synth:sonidos', { detail: { id } }));
      await espera(5000);
      const l = await new Promise(r => { oido.port.onmessage = ({ data }) => r(data); oido.port.postMessage({}); });
      veces.push({ t0, hora, l: l.filter(x => x[0] >= t0) });
    }
    return { veces, colchon: c.baseLatency, mide: !!c.playbackStats };
  }, { id, OIDO, atasco: +ATASCO })]);
  if (!r) { mal++; console.log(`${id}: NO CONTESTA`); await Promise.race([cerrar(), new Promise(x => setTimeout(x, 5000))]); continue; }
  const llaves = [1, 2, 3].map(k => sonidoDe(id).grabado.llaves[k]);
  const dicho = r.veces.map(({ t0, hora, l }, v) => {
    // Los trozos que se oyen, separados por más de 60 ms; un golpecito de menos de 40 al principio es de antes de bajar el volumen
    const trozos = [];
    for (const [t, p] of l) if (p > 1e-3) { const u = trozos.at(-1); if (u && t - u[1] < 0.06) u[1] = t; else trozos.push([t, t]); }
    const golpecito = trozos.length > 1 && trozos[0][1] - trozos[0][0] < 0.04 && trozos.shift();
    const entra = trozos[0]?.[0] ?? NaN;
    const pulsos = l.map((x, i) => i).filter(i => i && l[i][5] && !l[i - 1][5]), van = pulsos.filter(i => l[i][0] >= entra - (hora ? 0.04 : 0.005)), uno = l[van[0]]?.[0];
    const desde = van.slice(0, 14).map(i => l[Math.min(i + 3, l.length - 1)].slice(2, 5));
    const largo = llaves[0].length, puesta = (k, p) => +(llaves[k]?.[p] === 'x');
    const pasos = Array.from({ length: largo }, (_, p) => p).filter(p => desde.every((x, j) => x.every((si, k) => p + j >= largo || si === puesta(k, p + j)))).map(p => p + 1);
    const cola = Math.max(0, ...l.filter(x => x[0] >= uno - 0.025 && x[0] < uno - 0.003).map(x => x[1])), ms = (t) => Math.round(1000 * (t - t0));
    return `${v ? 'el segundo' : 'el primero'}: se oye a los ${ms(entra)} ms, por el paso ${pasos.join(' o ') || '¿?'} (a los ${ms(uno)}); antes, ${cola.toFixed(4)}${golpecito ? `, y un golpecito a los ${ms(golpecito[0])}` : ''}${hora ? `; vuelve al principio para los ${ms(hora)}` : '; no vuelve al principio'}`;
  });
  console.log(`${NAVEGADOR} ${id} (${Math.round(1000 * r.colchon)} ms${r.mide ? '' : ', sin con qué medir el retraso'}) · ${dicho.join(' · ')} · errores: ${errores.filter(e => !/404|ServiceWorker/.test(e)).slice(0, 2).join(' | ').slice(0, 200) || 'ninguno'}`);
  await Promise.race([cerrar(), new Promise(x => setTimeout(x, 5000))]);
}
process.exit(mal ? 1 : 0);
