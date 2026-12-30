#!/usr/bin/env node
// Un botón del secuenciador apretado antes de que hayan cargado los worklets: ¿se cumple cuando llegan?
//   [NAVEGADOR=firefox|webkit] node design/mono/boton_pronto.mjs [web=../../src]
import { abrir } from '../tutoriales/servir.mjs';

const { page, errores, cerrar } = await abrir({ web: process.argv[2] ?? '../../src', antes: () => {
  // Los worklets no llegan hasta que se diga
  const real = AudioWorklet.prototype.addModule, puerta = new Promise(r => { window.__abrePuerta = r; });
  AudioWorklet.prototype.addModule = async function (...a) { await puerta; return real.apply(this, a); };
} });
page.setDefaultTimeout(60000);
const r = await page.evaluate(async () => {
  const espera = (ms) => new Promise(r => setTimeout(r, ms)), app = window._synthApp, sec = app._sequencerModule;
  const aprieta = (b) => document.querySelector(`[data-button-name=${b}]`).click(), antes = !!sec.workletNode;
  aprieta('stepForward'); aprieta('stepForward'); aprieta('runForward');
  app.ensureAudio(); await espera(300); window.__abrePuerta();
  for (let i = 0; i < 100 && !sec.workletNode; i++) await espera(100);
  await espera(1000);
  return { 'había worklet al apretar': antes, 'lo hay al final': !!sec.workletNode, sonido: app.engine.audioCtx?.state, ...sec.marcha };
});
const bien = !r['había worklet al apretar'] && r['lo hay al final'] && r.transporte === 1;
console.log(bien ? '✓' : '✗', JSON.stringify(r), errores.slice(0, 3).join(' | '));
await cerrar();
process.exit(bien ? 0 : 1);
