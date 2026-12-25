// Banco común de los guiones: abre una copia compilada en Chromium, con la red y los dispositivos
// que se le pidan, y sabe montar patches que suenan.
import { createRequire } from 'node:module';
import { servir } from '../primera-visita/servidor.mjs';
export const { chromium } = createRequire(import.meta.url)('playwright');

const MOVIL = 'Mozilla/5.0 (Linux; Android 14; CPH) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Mobile Safari/537.36';

export async function abrir(carpeta, { guardado = {}, movil = false, preparar, antes, args = [], sw = 'block', permisos } = {}) {
  const s = await servir(carpeta);
  await preparar?.(s);
  const nav = await chromium.launch({ channel: process.env.CANAL || undefined, args: ['--autoplay-policy=no-user-gesture-required', ...args] });
  const ctx = await nav.newContext({ locale: 'es-ES', viewport: { width: 1366, height: 768 }, serviceWorkers: sw,
    acceptDownloads: true, ...(permisos ? { permissions: permisos } : {}), ...(movil ? { userAgent: MOVIL } : {}) });
  await ctx.addInitScript(g => {
    if (sessionStorage.getItem('puesto')) return; sessionStorage.setItem('puesto', '1');
    for (const [k, v] of Object.entries(g)) localStorage.setItem(k, v);
  }, { 'synthigme-telemetry-enabled': 'false', 'synthigme-encender-al-abrir': 'true', 'synthigme-telemetry-asked': 'true', ...guardado });
  if (antes) await ctx.addInitScript(antes);
  const p = await ctx.newPage();
  const consola = [];
  p.on('console', m => {
    if (['error', 'warning'].includes(m.type()) && !/GL Driver|GroupMarker|[sS]ervice ?[wW]orker/.test(m.text())) consola.push(m.text());
  });
  p.on('pageerror', e => consola.push('PAGEERROR ' + e.message));
  await p.goto(s.url);
  await p.waitForFunction(() => window._synthApp?.engine?.audioCtx, null, { timeout: 30000 });
  await p.waitForTimeout(3000);
  return { s, nav, ctx, p, consola, cerrar: async () => { await nav.close(); await s.cerrar(); } };
}

export const toast = p => p.evaluate(() => {
  const t = document.getElementById('appToast'); return t?.classList.contains('toast--visible') ? t.textContent : null;
});

/** Oscilador `osc` (1-9 del panel 3) → Out `bus`, abierto. onda: 'sineSaw' | 'triPulse' */
export const ponerTono = (p, { osc = 1, bus = 1, onda = 'sineSaw', knobs = [0, 0.5, 5, 0.5, 5, 0, 5], nivel = 8, pan = 0 } = {}) =>
  p.evaluate(async ({ osc, bus, onda, knobs, nivel, pan }) => {
    const app = window._synthApp; const e = app._serializeCurrentState();
    const { sourceMap, destMap } = app._panel3Routing;
    const busca = (m, f) => { for (const [i, v] of m instanceof Map ? m : Object.entries(m)) if (f(v)) return Number(i); };
    const fila = busca(sourceMap, v => v.kind === 'panel3Osc' && v.oscIndex === osc - 1 && v.channelId === onda);
    const col = busca(destMap, v => v.kind === 'outputBus' && v.bus === bus);
    e.modules.oscillators[`panel3-osc-${osc}`].knobs = knobs;
    Object.assign(e.modules.outputFaders.channels[bus - 1], { level: nivel, power: true, pan });
    e.modules.matrixAudio.connections.push([fila, col]);
    await app._applyPatch(e);
    return [fila, col];
  }, { osc, bus, onda, knobs, nivel, pan });

/** Pico y media (continua) de lo que sale por Out `bus`, tras el bloqueador de continua. */
export const medirSalida = (p, bus = 1) => p.evaluate(async bus => {
  const { engine } = window._synthApp; const a = engine.audioCtx.createAnalyser(); a.fftSize = 32768;
  engine.outputBuses[bus - 1].outputNode.connect(a); await new Promise(r => setTimeout(r, 1000));
  const d = new Float32Array(a.fftSize); a.getFloatTimeDomainData(d); a.disconnect();
  return { pico: +Math.max(...d.map(Math.abs)).toFixed(4), media: +(d.reduce((x, y) => x + y, 0) / d.length).toFixed(5) };
}, bus);
