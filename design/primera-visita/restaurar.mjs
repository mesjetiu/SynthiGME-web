// Gira un mando, cierra de golpe (sin beforeunload, como un móvil), vuelve y acepta restaurar:
// ¿está como se dejó, y suena? Y que el permiso de MIDI se pida al abrir su pestaña, no antes.
import { createRequire } from 'node:module';
import { servir } from './servidor.mjs';
const { chromium } = createRequire(import.meta.url)(process.env.PW || 'playwright');
const s = await servir(process.argv[2] || 'docs');
const nav = await chromium.launch({ ignoreDefaultArgs: ['--autoplay-policy=no-user-gesture-required'], args: ['--autoplay-policy=document-user-activation-required'] });
const ctx = await nav.newContext({ locale: 'es-ES', viewport: { width: 1366, height: 768 } });
await ctx.addInitScript(() => { const f = navigator.requestMIDIAccess; navigator.requestMIDIAccess = function (...a) { window.__midi = (window.__midi || 0) + 1; return f.apply(this, a); }; });
const estado = p => p.evaluate(() => JSON.stringify(window._synthApp._serializeCurrentState().modules.filters));
const abrir = async () => { const p = await ctx.newPage(); await p.goto(s.url); await p.waitForTimeout(6500); return p; };
let p = await abrir(); if (await p.$('.confirm-dialog-overlay--visible')) await p.click('.confirm-dialog__btn--cancel');
const deFabrica = await estado(p);
await p.mouse.dblclick(300, 180); await p.waitForTimeout(1500);
const m = await p.evaluate(() => { const r = [...document.querySelectorAll('#panel-1 .knob')].map(e => [e, e.getBoundingClientRect()]).find(([e, r]) => r.top > 0 && e.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)))[1]; return [r.x + r.width / 2, r.y + r.height / 2]; });
await p.mouse.move(...m); await p.mouse.down(); await p.mouse.move(m[0], m[1] - 40, { steps: 6 }); await p.mouse.up(); await p.waitForTimeout(500);
const dejado = await estado(p); await p.close({ runBeforeUnload: false });
p = await abrir(); console.log('pregunta:', await p.textContent('.confirm-dialog-overlay--visible h2')); await p.click('.confirm-dialog__btn--confirm'); await p.waitForTimeout(2500);
const vuelto = await estado(p);
console.log({ cambió: dejado !== deFabrica, vuelveIgual: vuelto === dejado, audio: await p.evaluate(() => window._synthApp.engine.audioCtx.state), midiAlEntrar: await p.evaluate(() => window.__midi || 0) });
await p.evaluate(() => document.dispatchEvent(new CustomEvent('synth:toggleSettings', { detail: { tabId: 'midi' } }))); await p.waitForTimeout(800);
console.log('midi al abrir su pestaña:', await p.evaluate(() => window.__midi || 0));
await nav.close(); await s.cerrar();
