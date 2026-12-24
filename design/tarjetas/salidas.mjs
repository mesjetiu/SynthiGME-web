#!/usr/bin/env node
// Por dónde sale y entra el sonido de la web publicada, con las tarjetas de otro ordenador y por el camino de cualquiera: Ajustes › Audio, elegir la
// tarjeta y tocar sus conexiones. Lo que llega a cada canal lo dicen los medidores de aquel sistema (picos.ps1), no el navegador.
//   PICOS='orden que ejecuta picos.ps1 allí' node salidas.mjs edge|firefox <puerto> '<trozo del nombre de la tarjeta>'…
//   ENTRADA='<trozo del nombre>'   además, esa entrada: cuántos canales da y si lo que se manda a la tarjeta vuelve (para un cable virtual)
import { execSync } from 'node:child_process';
import { manejar } from './navegador.mjs';

const [cual = 'edge', puerto = 9333, ...tarjetas] = process.argv.slice(2);
const WEB = process.env.WEB ?? 'https://mesjetiu.github.io/SynthiGME-web/';
const FOTOS = process.env.FOTOS;
let mal = 0;
const comprobar = (que, ok, detalle = '') => { if (!ok) mal++; console.log(`${ok ? 'BIEN' : 'MAL '} ${que} ${detalle}`); };
const picos = () => Object.fromEntries(execSync(process.env.PICOS, { encoding: 'utf8' }).split('\n').map(l => l.trim().match(/^(SALIDA .*|ENTRADA .*): ([\d. ]+)$/)).filter(Boolean)
  .map(([, n, v]) => [n, v.trim().split(' ').map(Number)]));

const n = await manejar(cual, puerto);
console.log(n.version);
await n.ir(WEB);
await n.hasta(() => window._synthApp?.audioSettingsModal && !document.querySelector('.splash, #splash'), null, 120000);
const estado = () => n.evaluar(async () => {
  const c = window._synthApp.engine.audioCtx, a = c?.currentTime;
  await new Promise(r => setTimeout(r, 1000));
  return c && { estado: c.state, avanza: +(c.currentTime - a).toFixed(2), hz: c.sampleRate, base: +(c.baseLatency * 1000).toFixed(1), salida: +(c.outputLatency * 1000).toFixed(1), tope: c.destination.maxChannelCount, usa: c.destination.channelCount, canales: window._synthApp.engine.physicalChannels };
});
await n.espera(1500);
await n.punto(720, 3);                                    // un toque en ninguna parte: sin gesto no hay sonido
await n.evaluar(() => { window._synthApp.ensureAudio(); });
await n.hasta(() => window._synthApp.engine.audioCtx?.state === 'running', null, 30000).catch(() => {});
const e0 = await estado();
comprobar('arranca con sonido', e0?.estado === 'running' && e0.avanza > 0.9, JSON.stringify(e0));

// Una fuente en cada canal del Synthi y en cada envío: flojas, y a la vez
await n.evaluar(() => {
  const a = window._synthApp, e = a.engine, c = e.audioCtx;
  const tono = (nodo, f) => { const o = c.createOscillator(), g = c.createGain(); o.frequency.value = f; g.gain.value = 0.03; o.connect(g).connect(nodo); o.start(); };
  e.outputBuses.forEach((b, i) => { tono(b.input, 300 + 100 * i); e.setOutputLevel(i, 1); e.setOutputMute(i, false); });
  a._treatmentSendModules.forEach((m, i) => { m.start(); m.setLevel(10); tono(m.getInputNode(), 2000 + 100 * i); });
});
await n.evaluar(() => { document.dispatchEvent(new CustomEvent('synth:toggleSettings')); });
await n.clic('.settings-modal__tab', 'Audio');
if (await n.evaluar(() => !!document.querySelector('.settings-modal') && !window._synthApp.audioSettingsModal._hasMediaPermission)) await n.clic('.settings-modal .settings-row button', 'Permitir').catch(e => console.log('  permiso:', e.message));
await n.espera(1500);
const lista = (id) => n.evaluar(q => [...document.querySelector(q).options].map(o => o.text), id);
console.log('salidas ', JSON.stringify(await lista('#output-device')));
console.log('entradas', JSON.stringify(await lista('#input-device')));
if (FOTOS) await n.foto(`${FOTOS}/${cual}-audio.png`);

const elegir = (id, trozo) => n.evaluar(([q, t]) => {
  const s = document.querySelector(q), o = [...s.options].find(x => x.text.includes(t));
  if (!o) return null;
  s.value = o.value;
  s.dispatchEvent(new Event('change', { bubbles: true }));
  return o.text;
}, [id, trozo]);
/** Deja las conexiones de salida con solo estos cruces, a golpe de botón. */
const conectar = (cruces) => n.evaluar((cs) => {
  const quiero = new Set(cs.map(c => c.join()));
  for (const b of [...document.querySelectorAll('[data-subpagina="conexiones-salida"] .connections__cross')]) {
    if ((b.getAttribute('aria-pressed') === 'true') !== quiero.has(`${b.dataset.fila},${b.dataset.columna}`)) b.click();
  }
}, cruces);
const NOMBRES = [...['Pan 1-4 L', 'Pan 1-4 R', 'Pan 5-8 L', 'Pan 5-8 R'], ...Array.from({ length: 8 }, (_, i) => `Out ${i + 1}`), ...Array.from({ length: 4 }, (_, i) => `Send ${i + 1}`)];

for (const t of tarjetas) {
  const nombre = await elegir('#output-device', t);
  await n.espera(1500);
  const e = await estado();
  console.log(`\n— ${nombre}`, JSON.stringify(e));
  comprobar('sigue sonando al cambiar de tarjeta', e.estado === 'running' && e.avanza > 0.9);
  const detalle = await n.evaluar(() => document.querySelector('[data-abre="conexiones-salida"]').innerText.replace(/\s+/g, ' '));
  console.log('  Ajustes dice:', detalle);
  const suyos = () => Object.entries(picos()).find(([k]) => k.startsWith('SALIDA') && k.includes(t))?.[1] ?? [];
  await conectar([]);
  await n.espera(300);
  const fondo = suyos();                                  // lo que ya sonara por ella de otro programa
  let bien = 0;
  for (let fila = 0; fila < 16; fila++) {
    const canal = (fila * 5 + 3) % e.canales;   // ninguna por el que tocaría de serie
    await conectar([[fila, canal]]);
    await n.espera(300);
    const p = suyos();
    const suenan = p.map((v, i) => v > 1.4 * fondo[i] + 0.002 ? i + 1 : 0).filter(Boolean);
    const ok = suenan.length === 1 && suenan[0] === canal + 1;
    if (ok) bien++; else console.log(`  MAL ${NOMBRES[fila]} → ${canal + 1}: ${p.map(v => v.toFixed(3)).join(' ')}`);
    if (fila < 1 || !ok) console.log(`  ${NOMBRES[fila]} → ${canal + 1}, y suenan ${suenan.join()} (${Math.max(...p, 0).toFixed(4)})`);
  }
  comprobar(`cada una de las 16 en su canal, y solo en ese, de los ${e.canales}`, bien === 16, `${bien}/16`);
  if (FOTOS) { await n.clic('[data-abre="conexiones-salida"]'); await n.espera(500); await n.foto(`${FOTOS}/${cual}-${t.replace(/\W/g, '')}.png`); await n.clic('.settings-modal__back'); }
}

if (process.env.ENTRADA) {
  // Out 1 a 8, cada una por su canal, y a ver qué llega a los amplificadores de entrada
  await conectar(Array.from({ length: 8 }, (_, i) => [4 + i, i]));
  await n.evaluar(async () => { await window._synthApp._ensureSystemAudioInput(); });
  console.log(`\n— entrada: ${await elegir('#input-device', process.env.ENTRADA)}`);
  await n.espera(2500);
  const r = await n.evaluar(async () => {
    const a = window._synthApp, c = a.engine.audioCtx, s = a._systemAudioStream?.getAudioTracks()[0].getSettings();
    if (!s) return null;
    const oye = Array.from({ length: 8 }, (_, i) => { const x = c.createAnalyser(); x.fftSize = 16384; a.inputAmplifiers.gainNodes[i].gain.value = 1; a.inputAmplifiers.getInputNode(i).connect(x); return x; });
    await new Promise(q => setTimeout(q, 900));
    return { canales: s.channelCount, hz: s.sampleRate, llega: oye.map(x => { const f = new Float32Array(x.frequencyBinCount); x.getFloatFrequencyData(f); const m = f.reduce((q, v, k) => k * c.sampleRate / x.fftSize > 250 && v > f[q] ? k : q, f.length - 1); return f[m] > -70 ? Math.round(m * c.sampleRate / x.fftSize) : 0; }) };
  });
  console.log(' ', JSON.stringify(r));
  comprobar('lo que se manda vuelve, cada canal en su amplificador', !!r && r.llega.slice(0, r.canales).every((f, i) => Math.abs(f - 300 - 100 * i) < 6));
}
console.log('errores', n.errores.length, [...new Set(n.errores)].slice(0, 4).join(' | ').slice(0, 500));
await n.cerrar();
console.log(mal ? `\n${mal} mal` : '\ntodo bien');
process.exit(mal ? 1 : 0);
