// Cuánto tarda la escena en estar entera, sin grabar la pantalla (que también cuesta), y la mayor espera
// entre avance y avance de la barra (ATASCO_MS tiene que quedar muy por encima).
//   node design/primera-visita/escena_lista.mjs <carpeta> [vueltas]      (SOLO='pc lento', un caso; QUIETA=1, con «reducir movimiento»)
import { createRequire } from 'node:module';
import { servir } from './servidor.mjs';
const { chromium, devices } = createRequire(import.meta.url)(process.env.PW || 'playwright');
const s = await servir(process.argv[2] || 'docs');
const pc = { viewport: { width: 1366, height: 768 } };
for (const [n, freno, op] of [['pc', 1, pc], ['pc lento', 4, pc], ['móvil lento', 6, devices['Pixel 7 landscape']]]) {
  if (process.env.SOLO && process.env.SOLO !== n) continue;
  const r = [];
  for (let i = 0; i < (Number(process.argv[3]) || 1); i++) {
    const nav = await chromium.launch(); const ctx = await nav.newContext({ ...op, locale: 'es-ES', reducedMotion: process.env.QUIETA ? 'reduce' : 'no-preference' }); const p = await ctx.newPage();
    await p.addInitScript(() => {
      window.__pasos = [];
      new MutationObserver(() => {
        const b = document.querySelector('.splash__barra')?.getAttribute('aria-valuenow');
        if (b && b !== window.__b) { window.__b = b; window.__pasos.push([Math.round(performance.now()), +b]); }
      }).observe(document, { subtree: true, childList: true, attributes: true, attributeFilter: ['aria-valuenow'] });
      document.addEventListener('synth:escenaLista', (e) => { window.__lista = [Math.round(performance.now()), e.detail.motivo]; });
    });
    const cdp = await ctx.newCDPSession(p); await cdp.send('Emulation.setCPUThrottlingRate', { rate: freno });
    await p.goto(s.url, { waitUntil: 'commit' });
    await p.waitForFunction(() => window.__lista, null, { timeout: 90000, polling: 200 });
    // Las primeras fotos de los paneles van a media resolución: cuándo están las buenas
    const buenas = process.env.SOLO ? '-' : await p.waitForFunction(() => !window.__synthVistaHibrida?.estado().borradores && Math.round(performance.now()), null, { timeout: 120000, polling: 100 }).then(h => h.jsonValue());
    const { lista, pasos } = await p.evaluate(() => ({ lista: window.__lista, pasos: window.__pasos }));
    r.push(`${lista.join(' ')} (mayor espera ${Math.max(...pasos.map((x, j) => x[0] - (pasos[j - 1]?.[0] ?? 0)))}; fotos buenas, ${buenas})`);
    await nav.close();
  }
  console.log(`${n}: ${r.join(' · ')}`);
}
await s.cerrar();
