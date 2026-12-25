// Capturas de cerca de los selectores, con sus zonas pintadas: node design/selectores/ver.mjs <carpeta> [sin]
import { mkdirSync } from 'node:fs';
import { abrir } from '../tutoriales/servir.mjs';
const [SALIDA, SIN] = process.argv.slice(2);
mkdirSync(SALIDA, { recursive: true });
const { page, espera, parada, cerrar } = await abrir({ ancho: 1440, alto: 810, dpr: 4 });
if (!SIN) await page.addStyleTag({ content: '.zona-de-rotulo { background: rgba(255, 0, 80, .3); outline: .3px solid #f05; }' });
const SITIOS = {
  'panel-1': { envolvente: '[id^="envelopeShaper1"], [id*="envelope-shaper-1"]' },
  'panel-2': { mode: '.gould-knob--mode', volts: '.gould-knob--range', tiempo: '.gould-knob--range >> nth=2', function: '[data-knob="function"]', range: '[data-knob="range"]' },
  'panel-4': { retrigger: '.rotary-switch' }
};
for (const [id, cosas] of Object.entries(SITIOS)) {
  await page.evaluate((id) => window.__synthAnimateToPanel(id, 300), id); await espera(1200); await parada();
  for (const [que, sel] of Object.entries(cosas)) {
    const b = await page.locator(`#${id}`).locator(sel).first().boundingBox();
    if (!b) { console.log('no está', que); continue; }
    const e = await page.evaluate((id) => { const p = document.getElementById(id); return p.getBoundingClientRect().width / p.offsetWidth; }, id);
    const c = [b.x + (que === 'envolvente' ? 40 * e : b.width / 2), b.y + b.height / 2], w = 105 * e, h = 62 * e;
    await page.screenshot({ path: `${SALIDA}/${que}.png`, clip: { x: Math.max(0, c[0] - w), y: Math.max(0, c[1] - h), width: 2 * w, height: 2 * h } });
    console.log(que, 'escala', e.toFixed(3), JSON.stringify(b));
  }
}
await cerrar();
