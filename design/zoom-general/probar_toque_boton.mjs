#!/usr/bin/env node
// Un interruptor o un pin que se tocan justo después de un zoom oyen el toque, también si cae antes de
// que la vista se dé por parada (su panel aún estaba en el lienzo). El de los mandos: probar_toque.mjs.
//   - el interruptor cambia al primer toque;
//   - el pin, como siempre: con «Pines con un solo toque», se pone; sin él, el primero solo enseña el
//     cartelito, y el segundo lo pone;
//   - un arrastre que empieza encima no los toca.
// Sale con 1 si algo falla.
// Uso:  [WEB=../../docs] node design/zoom-general/probar_toque_boton.mjs [frenado=4] [esperas=30,120,450,1000]
import { abrir } from '../tutoriales/servir.mjs';

const FRENO = Number(process.argv[2] || 4);
const ESPERAS = (process.argv[3] || '30,120,450,1000').split(',').map(Number);
const { page, ctx, errores, espera, parada, cerrar } = await abrir({ web: process.env.WEB || '../../src', tactil: true, ancho: 764, alto: 324, dpr: 2 });
await page.evaluate(() => document.querySelectorAll('.toast, .orientation-hint').forEach(e => e.remove()));
const cdp = await ctx.newCDPSession(page);
const dedos = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map((p, id) => ({ ...p, id })) });
const toque = async (q) => { const baja = dedos('touchStart', [q]); await espera(60); await Promise.all([baja, dedos('touchEnd', [])]); };
const arrastre = async (q) => {
  await dedos('touchStart', [q]);
  for (let i = 1; i <= 6; i++) { await dedos('touchMove', [{ x: q.x - 12 * i, y: q.y }]); await espera(16); }
  await dedos('touchEnd', []);
};
const ir = async (id) => { await page.evaluate((p) => window.__synthAnimateToPanel(p, 300), id); await espera(1500); await parada(); await espera(300); };
let fallos = 0;
const dice = (bien, que) => { if (!bien) fallos++; console.log(`${bien ? 'BIEN ' : 'FALLA'} ${que}`); };

const CASOS = {
  interruptor: {
    panel: 'panel-output',
    donde: () => [...document.querySelectorAll('#panel-output .output-channel__switch')].map(e => e.getBoundingClientRect())
      .map(r => ({ x: r.left + r.width / 2, y: r.top + r.height / 2 })).filter(q => q.x > 60 && q.x < 700 && q.y > 40 && q.y < 300),
    como: () => [...document.querySelectorAll('#panel-output .output-channel__switch')].map(e => e.getAttribute('aria-checked') ?? e.getAttribute('aria-pressed') ?? e.className).join().split('').reduce((h, c) => (h * 31 + c.charCodeAt(0)) | 0, 0)
  },
  pin: {
    panel: 'panel-5',
    donde: () => Array.from({ length: 14 }, (_, i) => ({ x: 300 + 17 * i, y: 130 + 9 * i })),
    como: () => document.querySelectorAll('#panel-5 .pin-btn.active').length
  }
};
const cartel = () => page.evaluate(() => [...document.querySelectorAll('.matrix-tooltip')].some(e => e.offsetWidth && getComputedStyle(e).opacity > 0.1 && getComputedStyle(e).visibility !== 'hidden'));

/** Zoom al panel, y a los `ms` de quedarse quieta la escala, lo que haya que hacer. */
async function trasElZoom(panel, ms, hacer) {
  await page.evaluate(() => window.__synthAnimateToPanel(null, 300));
  await espera(1500);
  await parada();
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: FRENO });
  await page.evaluate(([p, ms]) => new Promise((si) => {
    window.__synthAnimateToPanel(p, 300);
    const v = document.getElementById('viewportInner');
    let antes = ''; let desde = performance.now(); const t0 = desde;
    (function mirar() {
      const t = performance.now();
      if (v.style.transform !== antes || t - t0 < 320) { antes = v.style.transform; desde = t; }
      if (t - desde >= ms) si(); else requestAnimationFrame(mirar);
    })();
  }), [panel, ms]);
  const estaba = await page.evaluate((p) => { const e = window.__synthVistaHibrida.estado(); return e.vivos.includes(p) ? (e.telon ? 'con telón' : 'vivo') : e.moviendo ? 'sin darse por parada' : 'preparado'; }, panel);
  await hacer();
  await espera(700);
  return estaba;
}
for (const [que, { panel, donde, como }] of Object.entries(CASOS)) {
  await ir(panel);
  const ahora = () => page.evaluate(como);
  // Uno que con todo quieto responda (no en todos los puntos de una matriz se puede poner un pin), y se deja como estaba
  await page.evaluate(() => localStorage.setItem('synthigme-single-tap-pins', 'true'));
  let q = null;
  for (const punto of await page.evaluate(donde)) {
    const antes = await ahora();
    await toque(punto);
    await espera(700);
    if (await ahora() === antes) continue;
    await toque(punto);
    await espera(700);
    q = punto;
    break;
  }
  if (!q) { dice(false, `${que}: ninguno responde en ${panel}`); continue; }
  for (const ms of ESPERAS) {
    for (const modo of que === 'pin' ? ['un toque', 'dos toques'] : ['un toque']) {
      await page.evaluate((si) => localStorage.setItem('synthigme-single-tap-pins', String(si)), modo === 'un toque');
      const antes = await ahora();
      const estaba = await trasElZoom(panel, ms, () => toque(q));
      const uno = await ahora();
      const donde = `${que} (${modo}) a ${ms} ms del zoom (${estaba})`;
      if (modo === 'un toque') dice(uno !== antes, `${donde}: cambia (${antes} → ${uno})`);
      else {
        dice(uno === antes && await cartel(), `${donde}: el primero enseña el cartelito y no lo pone (${antes} → ${uno}${await cartel() ? '' : ', sin cartelito'})`);
        await toque(q);
        await espera(700);
        dice(await ahora() !== uno, `${donde}: el segundo, sí (${uno} → ${await ahora()})`);
      }
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
      await espera(3500);
    }
  }
  const antes = await ahora();
  await trasElZoom(panel, ESPERAS[0], () => arrastre(q));
  dice(await ahora() === antes, `${que}: arrastrar desde él no lo toca`);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  await espera(1500);
}
dice(!errores.filter(e => !/404|ervice/.test(e)).length, `sin errores en la consola ${errores.filter(e => !/404|ervice/.test(e)).slice(0, 3)}`);
await cerrar();
process.exit(fallos ? 1 : 0);
