// Los amplificadores de entrada y los retornos, contra Chromium, de aviso: LEVEL y tope como los hace la web, con el mando girando al azar y señal que pasa del tope.
//   node tests/motor/entrada.comparar.mjs 50
//   node tests/motor/entrada.comparar.mjs gasto     lo que tarda el navegador en lo mismo que mide «entrada gasto», con un ruido grabado en vez del micrófono
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { abrirChromium } from './grafo.chromium.mjs';
import { FRECUENCIAS, compilar, diferencia, tocar } from './grafo.comparar.mjs';

if (process.argv[2] === 'gasto') {
  const { chromium } = await import('playwright'), nav = await chromium.launch({ headless: true }), pag = await nav.newPage();
  const ns = await pag.evaluate(async () => {
    const mide = async (lleno) => {
      const S = 60, c = new OfflineAudioContext(2, S * 48000, 48000), b = c.createBuffer(2, 48000, 48000), f = c.createBufferSource(); for (const k of [0, 1]) b.getChannelData(k).forEach((_, i, a) => { a[i] = Math.random() - 0.5; });
      f.buffer = b; f.loop = true; f.start(); if (!lleno) f.connect(c.destination);
      else { const d = c.createChannelSplitter(2); f.connect(d); for (let i = 0; i < 12; i++) { const g = c.createGain(), x = c.createWaveShaper(); g.gain.value = 0.5; x.curve = new Float32Array([-2.625, 2.625]); g.connect(x).connect(c.destination); for (const e of [0, 1]) { const r = c.createGain(); r.gain.value = +(i % 2 === e); d.connect(r, e); r.connect(g); } } }
      const t = performance.now(); await c.startRendering(); return (performance.now() - t) * 1e6 / (S * 375);
    };
    let con = 1e9, sin = 1e9; for (let i = 0; i < 5; i++) { con = Math.min(con, await mide(true)); sin = Math.min(sin, await mide(false)); } return { con, sin };
  });
  console.log(`Chromium: ${ns.con.toFixed(0)} ns por bloque; sin nada colgado, ${ns.sin.toFixed(0)}`); await nav.close(); process.exit();
}
const cuantas = Number(process.argv[2] ?? 50), AVISO = -60, GANA = 6.9 * (1 + 12 / 4.7) / 10.5, log = (d) => (100 ** (d / 10) - 1) / 99;
const caso = (s, fs) => {
  let x = (s * 2654435761) % 2147483647 || 1; const azar = () => (x = (x * 48271) % 2147483647) / 2147483647, o = [`ruido r 1`, 'constante c', 'c empieza 0', `c.0 = ${azar() - 0.5}`];
  for (const a of ['a', 'b']) o.push(`ganancia ${a}`, `conformador ${a}t -2.625 2.625`, `r > ${a}`, `c > ${a}`, `${a} > ${a}t`, `${a}t > sale`, `${a}.0 = ${GANA * log(10 * azar())}`);
  for (let b = 1; b < 60; b++) { o.push(`bloque ${b}`); for (const a of ['a', 'b']) if (azar() < 0.4) o.push(`${a}.0 corta ${b * 128 / fs}`, `${a}.0 va ${azar() < 0.1 ? 0 : GANA * log(10 * azar())} ${b * 128 / fs} 0.015`); }
  return { nombre: `entrada ${s}`, bloques: 60, canales: 2, texto: o.join('\n') };
};
const carpeta = mkdtempSync(join(tmpdir(), 'synthi-entrada-')), chromium = await abrirChromium();
try {
  compilar(carpeta); const cifras = [];
  for (const fs of FRECUENCIAS) {
    const lista = Array.from({ length: cuantas }, (_, i) => caso(i + 1, fs)), el = []; for (const c of lista) el.push(await chromium.tocar(c, fs));
    tocar(carpeta, lista, fs).forEach((m, i) => { const d = diferencia(m, el[i]); cifras.push(d.dB); if (d.dB > AVISO) console.log(`${fs} · ${lista[i].nombre}: ${d.dB.toFixed(1)} dB; ${d.en}`); });
  }
  console.log(`${cifras.length} casos: ${cifras.filter(x => x === -Infinity).length} idénticos, ${cifras.filter(x => x > AVISO).length} por encima de ${AVISO} dB; el peor, ${Math.max(...cifras).toFixed(1)} dB`);
} finally { await chromium.cerrar(); rmSync(carpeta, { recursive: true }); }
