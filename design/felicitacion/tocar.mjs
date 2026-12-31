// Toca la partitura en la aplicación, en tiempo real, y graba lo que suena: los ocho canales y la mezcla.
//   node design/felicitacion/tocar.mjs <carpeta> [negra en que se para]
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { abrir } from '../tutoriales/servir.mjs';
import { ponerOido } from '../tutoriales/oido.mjs';
import * as P from './partitura.mjs';

/** Deja el Synthi listo (abierto con `almacen: AJUSTES`) y pone `window.tocar(hasta)`. Lo que hace falta para filmar: `await preparar(page)`, y luego `tocar()`. */
export async function preparar(page) {
  await ponerOido(page);
  const datos = { MANDOS: P.MANDOS, PINES: P.PINES, SUCESOS: P.SUCESOS, GRABADO: P.GRABADO, PPM: P.TEMPO[0][1] };
  await page.evaluate(async (d) => {
    const { memoriaDe } = await import('./assets/js/sonidos/memoria.js');
    const { celdaDe } = await import('./assets/js/tutoriales/filas.js');
    const seq = S.app._sequencerModule;
    const poner = (pin, color) => { const c = celdaDe(pin); if (!c) throw new Error('no hay pin ' + pin); S.app[pin[0] === 'audio' ? 'largeMatrixAudio' : 'largeMatrixControl'].ponerPin(c.r, c.c, color); };
    for (const s of d.SUCESOS) if (s.pin && !celdaDe(s.pin)) throw new Error('no hay pin ' + s.pin);
    for (const k of Object.keys(d.MANDOS)) if (k.endsWith('/range')) S.m(k, d.MANDOS[k]);
    for (const [k, v] of Object.entries(d.MANDOS)) S.m(k, v);
    for (const x of d.PINES) S.pin(...x);
    seq.setMemoria(memoriaDe(d.GRABADO));
    S.boton('masterReset'); await S.espera(100); S.boton('resetSequence');
    window.retrasos = [];
    /** Hasta que arranca el secuenciador manda el reloj; después, el contador: así las manos van con la máquina. */
    window.tocar = (hasta = 1e9, alPasar = () => {}) => new Promise((fin) => {
      const [t0, primera] = [performance.now() + 300, d.SUCESOS[0].b];
      let [paso, cuando, porPaso, i] = [-1, 0, 100, 0];
      const de = seq.onCounterChange;
      seq.onCounterChange = (v, txt) => { de?.(v, txt); const a = performance.now(); if (paso > 0 && v === paso + 1) porPaso += (Math.min(200, a - cuando) - porPaso) * 0.2; paso = v; cuando = a; };
      const donde = () => paso < 1 ? Math.min(-0.001, primera + (performance.now() - t0) / 60000 * d.PPM) : (paso - 1 + Math.min(0.99, (performance.now() - cuando) / porPaso)) / 4;
      window.dondeVa = donde;
      const vivos = new Set(); const caen = [];
      const vuelta = () => {
        const b = donde();
        while (caen.length && caen[0].b <= b) { const c = caen.shift(); S.off(c.lado, c.n); }
        for (; i < d.SUCESOS.length && d.SUCESOS[i].b <= b; i++) {
          const s = d.SUCESOS[i]; window.retrasos.push(b - s.b); alPasar(s);
          if (s.que === 'nota') { S.on(s.lado, s.n); caen.push({ b: s.b + s.d, lado: s.lado, n: s.n }); caen.sort((x, y) => x.b - y.b); }
          else if (s.que === 'pin') poner(s.pin, s.color);
          else if (s.que === 'quita') poner(s.pin, null);
          else if (s.que === 'boton') S.boton(s.boton);
          else if (s.dura) vivos.add(s); else S.m(s.mando, s.a);
        }
        for (const s of vivos) { const x = Math.min(1, (b - s.b) / s.dura); S.m(s.mando, s.de + (s.a - s.de) * x); if (x === 1) vivos.delete(s); }
        if (b >= hasta || (i >= d.SUCESOS.length && !vivos.size)) { seq.onCounterChange = de; fin(b); } else setTimeout(vuelta, 4);
      };
      setTimeout(vuelta, 300);
    });
  }, datos);
}

if (process.argv[1] === new URL(import.meta.url).pathname) {
  const [, , carpeta, hasta] = process.argv;
  await mkdir(carpeta, { recursive: true });
  const { page, errores, cerrar } = await abrir({ ancho: 480, alto: 270, almacen: P.AJUSTES })  // chica: aquí no se mira, y así las manos no llegan tarde;
  await preparar(page);
  const trozos = [];
  await page.exposeFunction('guarda', (b) => { trozos.push(Buffer.from(b, 'base64')); });
  const r = await page.evaluate(async (hasta) => {
    const { audioCtx: ctx, outputBuses, masterGains } = S.app.engine;
    await ctx.audioWorklet.addModule(URL.createObjectURL(new Blob([`registerProcessor('diez', class extends AudioWorkletProcessor {
      constructor() { super(); this.b = new Float32Array(10 * 12800); this.n = 0; }
      process(e) { for (let k = 0; k < 10; k++) { const c = e[k]?.[0]; if (c) this.b.set(c, k * 12800 + this.n); }
        this.n += 128; if (this.n === 12800) { this.port.postMessage(this.b, [this.b.buffer]); this.b = new Float32Array(10 * 12800); this.n = 0; } return true; } })`], { type: 'text/javascript' })));
    const g = new AudioWorkletNode(ctx, 'diez', { numberOfInputs: 10, numberOfOutputs: 0 });
    const cola = [];
    g.port.onmessage = (m) => { const u = new Uint8Array(m.data.buffer); let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode.apply(null, u.subarray(i, i + 32768)); cola.push(window.guarda(btoa(s))); };
    masterGains.slice(0, 2).forEach((n, k) => n.connect(g, 0, k));
    outputBuses.slice(0, 8).forEach((b, k) => b.outputNode.connect(g, 0, k + 2));
    await tocar(hasta); await S.espera(hasta > 170 ? 3500 : 300);
    g.disconnect(); await Promise.all(cola);
    const o = [...retrasos].sort((a, b) => a - b);
    return { sr: ctx.sampleRate, retraso: o[o.length >> 1], peor: o.at(-1) };
  }, +(hasta ?? 1e9));
  await writeFile(path.join(carpeta, 'toma.f32'), Buffer.concat(trozos));
  await writeFile(path.join(carpeta, 'toma.json'), JSON.stringify(r));
  console.log(JSON.stringify(r), 'errores', errores.length, errores.slice(0, 3).join(' | ').slice(0, 400));
  await cerrar();
}
