#!/usr/bin/env node
// Con qué cadencia y con qué saltos le llegan al motor los gestos: arrastra el mando de frecuencia del oscilador 1 con el sonido andando.
//   [NAVEGADOR=firefox|webkit] node design/coste/gestos.mjs
// Los pointermove son de mentira (125 por segundo, 1.500 px por segundo), pero pasan por el mando de verdad, que los junta por fotograma.
// Con `touch` no llega ninguno: el mando no toma por bueno este dedo de mentira. En Firefox no acabó en 150 s (28-dic-2026), sin mirar por qué.
// El MIDI no se mide: cada mensaje va derecho al motor, sin juntarlos (midi/midiLearnManager.js), y manda el aparato que los envíe.
import { abrir } from '../tutoriales/servir.mjs';
const { page, cerrar, errores } = await abrir();
const r = await page.evaluate(async () => {
  const app = window._synthApp, espera = (ms) => new Promise(s => setTimeout(s, ms));
  await app.ensureAudio(); await app.engine.audioCtx.resume(); await app.engine.ensureWorkletReady();
  const el = [...document.querySelectorAll('[role=slider]')].find(e => /vernier/i.test(e.className + e.innerHTML));
  if (!el) throw new Error('no encuentro el mando de frecuencia');
  el.setPointerCapture = el.releasePointerCapture = () => {}; el.hasPointerCapture = () => true;
  const apuntes = [], de = app._updatePanelOscFreq;
  app._updatePanelOscFreq = function (p, o, v, ...x) { apuntes.push([performance.now(), v]); return de.call(this, p, o, v, ...x); };
  const res = {};
  for (const pointerType of ['mouse', 'touch']) {
    apuntes.length = 0;
    const manda = (t, y) => el.dispatchEvent(new PointerEvent(t, { bubbles: true, cancelable: true, pointerId: 7, isPrimary: true, pointerType, button: 0, buttons: 1, clientX: 400, clientY: y }));
    manda('pointerdown', 600); const t0 = performance.now();
    while (performance.now() - t0 < 2000) { await espera(8); const t = performance.now() - t0; manda('pointermove', 600 - 1.5 * Math.abs((t + 500) % 1000 - 500) ); }
    manda('pointerup', 600);
    const dt = apuntes.slice(1).map((a, i) => a[0] - apuntes[i][0]).sort((a, b) => a - b), dv = apuntes.slice(1).map((a, i) => Math.abs(a[1] - apuntes[i][1])).sort((a, b) => a - b);
    const q = (x, p) => x[Math.min(x.length - 1, Math.floor(p * x.length))];
    res[pointerType] = { llegan: apuntes.length, 'ms, mediana': +q(dt, 0.5)?.toFixed(1), 'ms, 95 %': +q(dt, 0.95)?.toFixed(1), 'ms, peor': +q(dt, 1)?.toFixed(1), 'salto del dial, mediana': +q(dv, 0.5)?.toFixed(4), 'salto, peor': +q(dv, 1)?.toFixed(4) };
  }
  return res;
});
console.log(process.env.NAVEGADOR ?? 'chromium'); console.table(r);
if (errores.length) console.log('errores:', errores.slice(0, 3));
await cerrar();
