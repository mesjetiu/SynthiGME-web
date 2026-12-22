// Graba de verdad en Chromium y analiza el WAV: duración contra el reloj del audio, cabecera, cola al
// parar, continua de las pistas individuales, apagar el motor a medias y tocar ajustes grabando.
// Uso: node design/caza-bugs-2026-12/grabacion.mjs <carpeta compilada>
import fs from 'node:fs/promises';
import { abrir, ponerTono, toast } from './banco.mjs';
const carpeta = process.argv[2] || 'docs';

function leerWav(b) {
  const canales = b.readUInt16LE(22), fs_ = b.readUInt32LE(24), datos = b.readUInt32LE(40), n = datos / 2 / canales;
  const pistas = Array.from({ length: canales }, (_, c) => { const x = new Float64Array(n); for (let i = 0; i < n; i++) x[i] = b.readInt16LE(44 + (i * canales + c) * 2) / 32768; return x; });
  return { canales, fs: fs_, segundos: +(n / fs_).toFixed(3), cabecera: b.toString('latin1', 0, 4) + b.toString('latin1', 8, 16) + '|' + (b.readUInt32LE(4) === b.length - 8 && datos === b.length - 44), pistas };
}
const media = x => +(x.reduce((a, v) => a + v, 0) / x.length).toFixed(4);
const pico = x => +x.reduce((a, v) => Math.max(a, Math.abs(v)), 0).toFixed(3);
const conf = (p, tracks, rutas) => p.evaluate(([tracks, rutas]) => {
  const r = window._synthApp._recordingEngine; r.format = 'wav'; r.trackCount = tracks;
  for (let s = 0; s < 12; s++) for (let t = 0; t < tracks; t++) r.setRouting(s, t, rutas.some(([a, b]) => a === s && b === t));
}, [tracks, rutas]);
/** Graba `ms`, haciendo `durante` a media grabación y parando con `parar`. */
async function grabar(p, ms, { durante, parar } = {}) {
  const bajada = p.waitForEvent('download', { timeout: ms + 8000 }).catch(() => null);
  await p.evaluate(() => { document.dispatchEvent(new CustomEvent('synth:toggleRecording')); });
  await p.waitForFunction(() => window._synthApp._recordingEngine.isRecording);
  const t0 = await p.evaluate(() => window._synthApp.engine.audioCtx.currentTime);
  await p.waitForTimeout(ms / 2); if (durante) await p.evaluate(durante); await p.waitForTimeout(ms / 2);
  const t1 = await p.evaluate(() => window._synthApp.engine.audioCtx.currentTime);
  await p.evaluate(parar || (() => { document.dispatchEvent(new CustomEvent('synth:toggleRecording')); }));
  const d = await bajada; if (!d) return { perdida: true, aviso: await toast(p) };
  return { nombre: d.suggestedFilename(), reloj: +(t1 - t0).toFixed(3), ...leerWav(await fs.readFile(await d.path())) };
}
const resumen = r => { const { pistas, ...x } = r; return JSON.stringify({ ...x, picos: pistas?.map(pico), medias: pistas?.map(media) }); };

const a = await abrir(carpeta);
await conf(a.p, 2, [[0, 0], [1, 1]]);
console.log('sin nada puesto, 4 s:', resumen(await grabar(a.p, 4000)));
// Pulso estrecho por Out 1: la forma de onda con más continua. Pista 1, individual; pista 2, estéreo
await ponerTono(a.p, { onda: 'triPulse', knobs: [10, 0, 0, 0, 0, 0, 5], nivel: 6, pan: -1 });
await a.p.evaluate(() => window._synthApp.ensureAudio()); await a.p.waitForTimeout(1500);
await conf(a.p, 2, [[4, 0], [0, 1]]);
console.log('pulso, individual | estéreo:', resumen(await grabar(a.p, 4000)));
await conf(a.p, 12, Array.from({ length: 12 }, (_, i) => [i, i]));
console.log('12 pistas:', resumen(await grabar(a.p, 3000)));
await conf(a.p, 2, [[4, 0], [0, 1]]);
console.log('cambiar a 4 pistas grabando:', resumen(await grabar(a.p, 3000, { durante: () => { window._synthApp._recordingEngine.trackCount = 4; } })));
await conf(a.p, 2, [[4, 0], [0, 1]]);
console.log('pasar a WebM grabando:', resumen(await grabar(a.p, 3000, { durante: () => { window._synthApp._recordingEngine.format = 'webm-opus'; } })));
await conf(a.p, 2, [[4, 0], [0, 1]]);
console.log('apagar el motor grabando:', resumen(await grabar(a.p, 3000, { parar: () => { document.dispatchEvent(new CustomEvent('synth:toggleDSP', { detail: { enabled: false } })); } })));
console.log(a.consola); await a.cerrar();
