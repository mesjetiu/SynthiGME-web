#!/usr/bin/env node
// Los tutoriales de la web publicada con «Hazlo por mí», en un navegador de otro ordenador (navegador.mjs): que avanzan y que suena el canal 1.
// Vale para el Firefox de serie; en Edge, mejor design/tutoriales/publicado.mjs con CDP, que además hace fotos.
//   node design/tarjetas/tutoriales.mjs edge|firefox <puerto> tutorial…     FOTOS=carpeta (la del paso que se queda)
import { manejar } from './navegador.mjs';

const [cual = 'firefox', puerto = 9333, ...cuales] = process.argv.slice(2);
let mal = 0;
const n = await manejar(cual, puerto);
console.log(n.version);
await n.ir(`${process.env.WEB ?? 'https://mesjetiu.github.io/SynthiGME-web/'}?tutorial`);
await n.hasta(() => !!document.querySelector('.es-menu [data-tutorial]'), null, 120000);
const boton = (texto, ms) => n.clic('.tutorial-tarjeta button', texto, ms);
const hay = (texto) => n.evaluar(t => { const b = [...document.querySelectorAll('.tutorial-tarjeta button')].find(x => x.textContent.trim() === t); return b ? (b.disabled ? 'gris' : 'sí') : null; }, texto);
const paso = () => n.evaluar(() => document.querySelector('.tutorial-tarjeta__paso')?.innerText);
const oye = () => n.evaluar(async () => {
  const e = window._synthApp.engine, an = new AnalyserNode(e.audioCtx, { fftSize: 32768 }), d = new Float32Array(32768);
  e.outputBuses[0].outputNode.connect(an);
  await new Promise(r => setTimeout(r, 800));
  an.getFloatTimeDomainData(d);
  an.disconnect();
  return { audio: e.audioCtx.state, rms: +Math.sqrt(d.reduce((s, v) => s + v * v, 0) / d.length).toFixed(4) };
});
for (const id of cuales) {
  await n.clic(`.es-menu [data-tutorial="${id}"]`);
  await n.espera(800);
  await boton('Empezar');
  await n.hasta(() => /de \d+/.test(document.querySelector('.tutorial-tarjeta__paso')?.innerText));
  await n.evaluar(() => { const e = window._synthApp.engine; e.masterBaseGain = 0.0005; for (const g of e.masterGains ?? []) g.gain.value = 0.0005; });
  const pasos = +(await paso()).match(/de (\d+)/)[1], dice = [];
  let k = 1;
  for (; k <= pasos; k++) {
    if (!(await paso()).startsWith(`Paso ${k} `)) break;
    if (await hay('Siguiente') !== 'sí') await boton(await hay('Acércame') ? 'Acércame' : 'Hazlo por mí');
    const ok = await n.hasta(() => [...document.querySelectorAll('.tutorial-tarjeta button')].some(b => b.textContent.trim() === 'Siguiente' && !b.disabled), null, 60000).catch(() => false);
    dice.push((await oye()).rms);
    if (!ok) {
      console.log(await n.evaluar(() => document.querySelector('.tutorial-tarjeta')?.innerText.replace(/\n+/g, ' / ').slice(0, 700)));
      if (process.env.FOTOS) await n.foto(`${process.env.FOTOS}/${cual}-${id}-${k}.png`);
      break;
    }
    await boton('Siguiente');
    await n.espera(1300);
  }
  const ok = k > pasos;
  if (!ok) mal++;
  console.log(`${ok ? 'BIEN' : 'MAL '} ${id.padEnd(24)} ${Math.min(k, pasos)}/${pasos} · ${(await oye()).audio} · suena ${dice.join(' ')}${ok ? '' : ` · se queda en «${await paso()}»`}`);
  if (!ok) break;
  await boton('Ver todos los tutoriales');
  await n.hasta(() => !!document.querySelector('.es-menu [data-tutorial]'));
  await n.espera(700);
}
console.log('errores', n.errores.length, [...new Set(n.errores)].slice(0, 4).join(' | ').slice(0, 400));
await n.cerrar();
process.exit(mal ? 1 : 0);
