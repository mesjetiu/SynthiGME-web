#!/usr/bin/env node
// Que el viaje se para con lo que se haga, sin salto; «reducir movimiento»; y la tira de ?viajes=1.
// Uso:  node design/viajes/probar.mjs http://127.0.0.1:PUERTO/ carpeta-de-capturas chromium|firefox|webkit
import * as pw from 'playwright';
const [web, carpeta, cual = 'chromium'] = process.argv.slice(2);
const opciones = cual === 'chromium' ? { args: ['--enable-unsafe-swiftshader'] } : {};
if (cual === 'webkit' && process.env.WEBKIT) opciones.executablePath = process.env.WEBKIT;
const nav = await pw[cual].launch(opciones);
let mal = 0;
const dice = (bien, que) => { if (!bien) mal++; console.log(bien ? 'bien' : 'MAL ', cual, que); };
for (const [tam, width, height] of [['pc', 1180, 820], ['tumbado', 764, 324], ['pie', 390, 780]]) {
  for (const reducido of tam === 'pc' ? [false, true] : [false]) {
    const ctx = await nav.newContext({ viewport: { width, height }, serviceWorkers: 'block', reducedMotion: reducido ? 'reduce' : 'no-preference' });
    await ctx.addInitScript(() => localStorage.setItem('synthigme-encender-al-abrir', 'true'));
    const p = await ctx.newPage();
    p.on('pageerror', (e) => dice(false, `error: ${e.message}`));
    await p.goto(`${web}?viajes=1`);
    await p.waitForFunction(() => window.__synthNavState && window.__synthAnimateToPanel && document.getElementById('pruebaViajes') && !document.querySelector('.splash'), null, { timeout: 120000 });
    await p.waitForTimeout(3000);
    const leer = () => p.evaluate(() => {
      const m = new DOMMatrix(getComputedStyle(document.getElementById('viewportInner')).transform);
      return { s: window.__synthNavState.scale, x: m.e, y: m.f, va: window.__synthNavState.viajando };
    });
    const ir = (q) => p.evaluate((x) => { window.__synthAnimateToPanel(x); }, q);
    if (reducido) {
      await ir('panel-1'); await p.waitForTimeout(250);
      dice(!(await leer()).va, `${tam}: reducir movimiento, llega sin viaje`);
      await ctx.close(); continue;
    }
    const como = {
      dedo: () => p.evaluate(({ x, y }) => document.elementFromPoint(x, y).dispatchEvent(new PointerEvent('pointerdown', { pointerId: 7, pointerType: 'touch', clientX: x, clientY: y, bubbles: true, cancelable: true })), { x: width / 2, y: height / 3 }),
      rueda: async () => { await p.mouse.move(width / 2, height / 3); await p.mouse.wheel(0, 3); },
      flecha: () => p.keyboard.press('ArrowRight')
    };
    for (const [que, hacer] of Object.entries(como)) {
      await ir(null); await p.waitForFunction(() => !window.__synthNavState.viajando); await p.waitForTimeout(700);
      await ir('panel-1');
      await p.waitForTimeout(300);
      const antes = await leer();
      await hacer();
      await p.waitForTimeout(100); // en Firefox la rueda llega después de pedirla
      const a = await leer(); await p.waitForTimeout(700); const b = await leer();
      dice(antes.va && !a.va && Math.abs(a.s / b.s - 1) < 0.02, `${tam}: ${que} lo para (iba: ${antes.va}; ${a.s.toFixed(3)} → ${b.s.toFixed(3)})`);
      if (que === 'dedo') {
        const mover = (dx) => p.evaluate(({ x, y, dx }) => document.elementFromPoint(x, y).dispatchEvent(new PointerEvent(dx ? 'pointermove' : 'pointerup', { pointerId: 7, pointerType: 'touch', clientX: x + dx, clientY: y, bubbles: true, cancelable: true })), { x: width / 2, y: height / 3, dx });
        await mover(-20); await mover(-40); await p.waitForTimeout(100);
        const c = await leer(); await mover(0);
        dice(c.x < b.x - 10 && c.x > b.x - 60, `${tam}: y ese dedo manda (${(c.x - b.x).toFixed(0)} px)`);
      }
    }
    await p.locator('#pruebaViajes button').nth(1).click();
    dice(await p.evaluate(() => localStorage.getItem('synthigme-viajes')) === 'b', `${tam}: la tira guarda la elegida`);
    await p.screenshot({ path: `${carpeta}/${cual}-${tam}.png` });
    await ctx.close();
  }
}
await nav.close();
process.exit(mal ? 1 : 0);
