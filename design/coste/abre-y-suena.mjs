#!/usr/bin/env node
// ¿Vuelve siempre el volumen? Abre un sonido, luego dos seguidos, y luego gira la llave a mitad de abrir otro. Dice si al final suena, y si la página ha dado errores.
//   NAVEGADOR=chromium|firefox|webkit node design/coste/abre-y-suena.mjs [web=../../src]      sin tarjeta, Firefox necesita un sonido de mentira
import { abrir } from '../tutoriales/servir.mjs';
const { page, cerrar, errores } = await abrir({ web: process.argv[2] ?? '../../src' });
const r = await Promise.race([new Promise(x => setTimeout(() => x('NO CONTESTA en 60 s'), 60000)), page.evaluate(async () => {
  const espera = (t) => new Promise(r => setTimeout(r, t)), { engine: e } = window._synthApp, dicho = [], manda = (n, detail) => document.dispatchEvent(new CustomEvent(n, { detail }));
  const llave = (encendido) => manda('synth:alternarEncendido', { encendido }), abre = (id) => manda('synth:sonidos', { id });
  await e.ensureWorkletReady(); e.audioCtx.resume(); await espera(1500);
  const oye = new AnalyserNode(e.audioCtx, { fftSize: 2048 }), x = new Float32Array(2048); e.merger.connect(oye);
  const pico = async (ms) => { let p = 0; for (const fin = performance.now() + ms; performance.now() < fin; await espera(20)) { oye.getFloatTimeDomainData(x); for (const v of x) p = Math.max(p, Math.abs(v)); } return p; };
  const entra = async () => { const t = performance.now(); while (performance.now() < t + 8000) { if (await pico(1) > 1e-3) return `${Math.round(performance.now() - t)} ms`; } return 'NUNCA'; };
  const apunta = async (que) => { const p = await pico(1500); dicho.push(`${que}: ${p > 1e-3 ? 'suena' : 'CALLADO'} (${p.toFixed(3)})`); };
  abre('viento'); dicho.push(`el primero entra a los ${await entra()}`); await apunta('uno');
  abre('ritmo'); await espera(30); abre('viento'); dicho.push(`dos seguidos, a los ${await entra()}`); await apunta('y siguen');
  abre('ritmo'); await espera(60); llave(false); await espera(1200); dicho.push(`apagado: ${(await pico(300)).toFixed(3)}`); llave(true); await espera(2500); await apunta('la llave a mitad');
  return dicho.join(' · ');
})]);
console.log(`${process.env.NAVEGADOR ?? 'chromium'}: ${r} · errores: ${errores.filter(e => !/404/.test(e)).slice(0, 2).join(' | ').slice(0, 300) || 'ninguno'}`);
cerrar().finally(() => process.exit(/NO CONTESTA|CALLADO|NUNCA/.test(r) ? 1 : 0)); setTimeout(() => process.exit(1), 5000);
