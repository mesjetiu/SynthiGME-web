// Arranque del audio en Chromium de verdad: ¿se aplica la latencia guardada?, ¿qué pasa si falla la
// descarga de UN worklet?, ¿suena al volver la red?, ¿cuánto trabajo se repite con cada toque?
// Uso: node design/caza-bugs-2026-12/arranque.mjs <carpeta compilada> [latencia|worklet|recuperar|repeticion]
import { abrir, toast, ponerTono, medirSalida } from './banco.mjs';
const carpeta = process.argv[2] || 'docs', solo = process.argv[3];
const toca = n => !solo || solo === n;
const antes = () => {
  const Orig = window.AudioContext; window.__opciones = []; window.__sinks = 0;
  window.AudioContext = class extends Orig { constructor(o) { super(o); window.__opciones.push(o?.latencyHint); } };
  const sink = Orig.prototype.setSinkId;
  if (sink) Orig.prototype.setSinkId = function (...a) { window.__sinks++; return sink.apply(this, a); };
};
const listo = p => p.evaluate(() => window._synthApp.engine.workletReady);

if (toca('latencia')) {
  for (const [n, o] of [['escritorio, sin nada guardado', {}], ['móvil, sin nada guardado', { movil: true }],
    ['guardado 0.2', { guardado: { 'synthigme-latency-mode': '0.2' } }]]) {
    const a = await abrir(carpeta, { ...o, antes });
    console.log(n, JSON.stringify(await a.p.evaluate(() => ({ pedido: window.__opciones, base: window._synthApp.engine.audioCtx.baseLatency }))));
    await a.cerrar();
  }
}
if (toca('worklet')) {
  // Un corte breve: tiene que arreglarse solo
  const a = await abrir(carpeta, { preparar: s => { s.falla = /synthiFilter\.worklet/; } });
  a.s.falla = null; await a.p.waitForTimeout(5000);
  console.log('corte breve de un worklet: listo', await listo(a.p), '| aviso:', await toast(a.p));
  await a.cerrar();
}
if (toca('recuperar')) {
  // La red falla más de lo que duran los reintentos: se avisa; se monta un patch mudo y vuelve la red
  const a = await abrir(carpeta, { preparar: s => { s.falla = /synthiFilter\.worklet/; } });
  await a.p.waitForFunction(() => /sonido/.test(document.getElementById('appToast')?.textContent), null, { timeout: 20000 });
  console.log('red caída: listo', await listo(a.p), '|', await toast(a.p));
  await ponerTono(a.p); console.log('con el patch puesto:', JSON.stringify(await medirSalida(a.p)));
  a.s.falla = null;
  await a.p.evaluate(() => window._synthApp.ensureAudio()); await a.p.waitForTimeout(2500);
  console.log('red de vuelta y toque: listo', await listo(a.p), '|', await toast(a.p), '| suena', JSON.stringify(await medirSalida(a.p)));
  console.log(a.consola); await a.cerrar();
}
if (toca('repeticion')) {
  const a = await abrir(carpeta, { antes });
  console.log('20 toques:', JSON.stringify(await a.p.evaluate(async () => {
    const { engine } = window._synthApp; let n = 0; const o = engine.setOutputRouting;
    engine.setOutputRouting = function (...x) { n++; return o.apply(this, x); };
    for (let i = 0; i < 20; i++) await window._synthApp.ensureAudio();
    return { rutasReaplicadas: n };
  })));
  await a.cerrar();
}
