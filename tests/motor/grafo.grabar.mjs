// Graba en Chromium, sin tarjeta, los casos con los que se compara el grafo en C++, y dice cuánto se separan.
//   node tests/motor/grafo.grabar.mjs            graba los de grafo.casos.mjs en grafo.referencias.br
//   node tests/motor/grafo.grabar.mjs azar 300   compara 300 grafos al azar, sin guardar nada
//   node tests/motor/grafo.grabar.mjs vivo 100   lo mismo, con 100 que cambian sonando (vivo 40 1: solo la semilla 40)
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { alAzar, casos, vivo, vivosGrabados } from './grafo.casos.mjs';
import { compilar, diferencia, FRECUENCIAS, guardar, LISTON, otroOrden, tocar } from './grafo.comparar.mjs';

// Los dos módulos de mentira, como los de grafo.prueba.cpp
const WORKLETS = `
registerProcessor('ruido', class extends AudioWorkletProcessor {
  constructor() { super(); this.port.postMessage(1); }
  process(_, [sale]) {
    for (let k = 0; k < sale.length; k++) for (let i = 0; i < 128; i++) {
      let h = (currentFrame + i + k * 77777 + 1) | 0;
      h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d); h = Math.imul(h ^ (h >>> 12), 0x297a2d39); h ^= h >>> 15;
      sale[k][i] = h / 2147483648;
    }
    return true;
  }
});
registerProcessor('mentira', class extends AudioWorkletProcessor {
  constructor() { super(); this.port.postMessage(1); }
  static get parameterDescriptors() {
    return [{ name: 'p0', defaultValue: 0 }, { name: 'p1', defaultValue: 1, minValue: 0, maxValue: 2, automationRate: 'k-rate' }, { name: 'p2', defaultValue: 0.5, minValue: -1, maxValue: 1 }];
  }
  process(entra, sale, { p0, p1, p2 }) {
    const en = (p, i) => p[p.length > 1 ? i : 0];
    for (let i = 0; i < 128; i++) {
      let x = 0;
      for (const e of entra) for (let k = 0; k < e.length; k++) x += e[k][i] * (0.25 + 0.125 * k);
      sale[0][0][i] = x * en(p1, i) + en(p0, i);
      sale[1][0][i] = en(p2, i);
      sale[1][1][i] = entra[0].length / 64 + entra[1].length / 16 + (p0.length > 1 ? 0.25 : 0) + (p1.length > 1 ? 0.5 : 0);
    }
    return true;
  }
});`;

/** En la página: monta un caso y lo toca. Da las muestras en base64. */
async function enChromium({ caso, fs, worklets }) {
  const ctx = new OfflineAudioContext(caso.canales, caso.bloques * 128, fs);
  await ctx.audioWorklet.addModule(URL.createObjectURL(new Blob([worklets], { type: 'text/javascript' })));
  const piezas = { sale: ctx.destination };
  const PARAMETROS = { GainNode: ['gain'], ConstantSourceNode: ['offset'], BiquadFilterNode: ['frequency', 'Q'], DelayNode: ['delayTime'] };
  const toma = s => {
    const [, n, que, i] = /^(\w+)(?:([:.])(\d+))?$/.exec(s), p = piezas[n];
    if (!p) throw new Error(`no hay ninguna ${s}`);
    if (que !== '.') return [p, Number(i ?? 0)];
    return [p.parameters ? p.parameters.get(`p${i}`) : p[PARAMETROS[p.constructor.name][i]]];
  };
  // Un worklet no suena hasta que su hilo lo ha creado: se le espera, para que nazca en su bloque
  let naciendo = [];
  const worklet = (...a) => { const w = new AudioWorkletNode(ctx, ...a); naciendo.push(new Promise(r => { w.port.onmessage = r; })); return w; };
  const llegan = {};   // a cada pieza: con qué soltarla, si se quita
  const crear = {
    ganancia: () => ctx.createGain(), constante: () => ctx.createConstantSource(),
    biquad: t => Object.assign(ctx.createBiquadFilter(), { type: { alto: 'highpass', banda: 'bandpass' }[t] }),
    retardo: s => ctx.createDelay(Number(s)), repartir: n => ctx.createChannelSplitter(Number(n)), juntar: n => ctx.createChannelMerger(Number(n)),
    conformador: (...c) => { const w = ctx.createWaveShaper(); if (c.length) w.curve = new Float32Array(c.map(Number)); return w; },
    ruido: n => worklet('ruido', { numberOfInputs: 0, outputChannelCount: [Number(n)] }),
    mentira: () => worklet('mentira', { numberOfInputs: 2, numberOfOutputs: 2, outputChannelCount: [1, 2] })
  };
  const ordenar = linea => {
    const [a, que, ...r] = linea.split(' '), n = r.map(Number);
    if (crear[a]) { piezas[que] = crear[a](...r); return; }
    const [p, i] = toma(a);
    if (que === '>') { const [q, k] = toma(r[0]); (llegan[r[0].split(/[:.]/)[0]] ??= []).push([p, i, q, k]); if (k === undefined) p.connect(q, i); else p.connect(q, i, k); }
    else if (que === 'x') { const [q, k] = toma(r[0]); if (k === undefined) p.disconnect(q, i); else p.disconnect(q, i, k); }
    else if (que === 'fuera') { p.disconnect(); for (const [q, j, b, k] of llegan[a] ?? []) try { if (k === undefined) q.disconnect(b, j); else q.disconnect(b, j, k); } catch { /* ya no estaba */ } }
    else if (que === 'empieza') p.start(n[0]);
    else if (que === 'para') p.stop();
    else if (que === 'canales') { p.channelCount = n[0]; p.channelCountMode = r[1]; p.channelInterpretation = r[2]; }
    else if (que === '=') p.value = n[0];
    else if (que === 'pon') p.setValueAtTime(...n);
    else if (que === 'va') p.setTargetAtTime(...n);
    else if (que === 'corta') p.cancelScheduledValues(n[0]);
    else if (que === 'porbloque') p.automationRate = 'k-rate';
    else throw new Error(`no entiendo ${linea}`);
  };
  let mal = null;
  const [primero, ...luego] = caso.texto.split(/^bloque /m);
  for (const l of primero.trim().split('\n')) ordenar(l);
  for (const trozo of luego) {
    const [b, ...lineas] = trozo.trim().split('\n'), t = Number(b) * 128 / fs;
    ctx.suspend(t).then(() => {
      if (Math.abs(ctx.currentTime - t) > 1e-9) throw new Error(`se ha parado en ${ctx.currentTime} y no en ${t}`);
      lineas.forEach(ordenar);
      return Promise.all(naciendo);
    }).catch(e => { mal = e; }).then(() => ctx.resume());
  }
  const b = await ctx.startRendering();
  if (mal) throw mal;
  const todo = new Uint8Array(caso.canales * caso.bloques * 512);
  for (let k = 0; k < caso.canales; k++) todo.set(new Uint8Array(b.getChannelData(k).buffer), k * caso.bloques * 512);
  let s = '';
  for (const x of todo) s += String.fromCharCode(x);
  return btoa(s);
}

const [que, cuantos, desde] = process.argv.slice(2), alAire = { azar: alAzar, vivo }[que], azar = alAire ? Number(cuantos ?? 100) : 0;
const carpeta = mkdtempSync(join(tmpdir(), 'synthi-grafo-'));
const navegador = await chromium.launch();
try {
  compilar(carpeta);
  const pagina = await navegador.newPage();
  await pagina.route('**', r => r.fulfill({ contentType: 'text/html', body: '<!doctype html>' }));   // los worklets piden una página segura
  await pagina.goto('http://localhost:8881/');
  console.log(`Chromium ${navegador.version()}`);
  let fallan = 0, sinRazon = 0;
  const todos = [], grabado = [], cifras = [];
  for (const fs of FRECUENCIAS) {
    const lista = azar ? Array.from({ length: azar }, (_, i) => alAire(i + Number(desde ?? 1), fs)) : [...casos(fs), ...vivosGrabados(fs)];
    const deEl = [];
    for (const caso of lista) {
      const s = await pagina.evaluate(enChromium, { caso, fs, worklets: WORKLETS }).catch(e => { console.error(`${caso.nombre}: ${e.message}`); fallan++; return ''; });
      deEl.push(new Float32Array(new Uint8Array(Buffer.from(s, 'base64')).buffer));
    }
    tocar(carpeta, lista, fs).forEach((m, i) => { const d = diferencia(m, deEl[i]); cifras.push(d.dB);
      if (!(d.dB > LISTON)) return;
      const o = otroOrden(carpeta, lista[i], fs, deEl[i]);
      if (!(o.mueve >= d.dB)) sinRazon++;
      console.log(`${fs} · ${lista[i].nombre}: ${d.dB.toFixed(1)} dB; ${d.en}; con los cables en otro orden se mueve ${o.mueve.toFixed(1)} dB, y el que más se acerca a Chromium queda a ${o.cerca.toFixed(1)}`);
    });
    todos.push(...lista); grabado.push(...deEl);
  }
  if (fallan) throw new Error(`${fallan} casos no se han podido grabar`);
  if (!azar) guardar(todos, grabado);
  console.log(`${cifras.length} casos: ${cifras.filter(x => x === -Infinity).length} idénticos, ${cifras.filter(x => x > LISTON).length} por encima de ${LISTON} dB, ${sinRazon} de ellos sin que lo explique el orden de los cables; el peor, ${Math.max(...cifras).toFixed(1)} dB`);
} finally {
  await navegador.close();
  rmSync(carpeta, { recursive: true });
}
