#!/usr/bin/env node
// El círculo de los tutoriales cuando la tarjeta gráfica le quita el lienzo a la página (pasó en una tablet el 25-dic-2026):
// cuánto se aparta del mando, en px, quieta la vista, movida y movida ya sin lienzo. Compara dos copias servidas (de src/).
// Uso:  node design/tutoriales/aro_sin_lienzo.mjs http://127.0.0.1:PUERTO_ANTES/ http://127.0.0.1:PUERTO_AHORA/
import { chromium } from 'playwright';
const nav = await chromium.launch();
for (const [cual, base] of [['antes', process.argv[2]], ['ahora', process.argv[3]]]) {
  const p = await (await nav.newContext({ viewport: { width: 1205, height: 753 }, deviceScaleFactor: 2, hasTouch: true, serviceWorkers: 'block' })).newPage();
  await p.goto(base);
  await p.waitForFunction(() => window.__synthAnimateToPanel && !document.elementFromPoint(innerWidth / 2, 20)?.closest('[class*="splash"]'), null, { timeout: 90000 });
  await p.waitForTimeout(1500);
  console.log(cual, JSON.stringify(await p.evaluate(async () => {
    const { Aro } = await import('/assets/js/tutoriales/aro.js');
    const { hibridaActiva } = await import('/assets/js/ui/vistaHibrida.js');
    const espera = ms => new Promise(r => setTimeout(r, ms));
    const el = document.querySelectorAll('#panel-3 .knob')[6];
    window.__synthAnimateToPanel('panel-3', 300); await espera(1500);
    const aro = new Aro(); aro.senalar({ panel: 'panel-3', el });
    const corre = (dx) => document.getElementById('viewportOuter').dispatchEvent(new WheelEvent('wheel', { deltaX: dx, deltaY: 10, bubbles: true, cancelable: true }));
    const mide = () => { const a = aro.el.querySelector('.tutorial-luz__aro').getBoundingClientRect(), r = el.getBoundingClientRect(); return [hibridaActiva(), a.x + a.width / 2 - r.x - r.width / 2, a.y + a.height / 2 - r.y - r.height / 2].map(v => typeof v === 'number' ? Math.round(v * 10) / 10 : v); };
    const s = { quieta: mide() };
    corre(60); await espera(1500); s.movida = mide();
    for (const c of document.querySelectorAll('canvas')) { const g = c.width && c.getContext('webgl2') || c.getContext('webgl'); g?.getExtension('WEBGL_lose_context')?.loseContext(); }
    await espera(600); corre(60); await espera(1500); s.sinLienzo = mide();
    return s;
  })));
}
await nav.close();
