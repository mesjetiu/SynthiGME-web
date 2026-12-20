// Quien vuelve: gira un mando, cierra y abre otra vez. ¿Cuándo se le pregunta por la sesión anterior,
// y arranca el audio? Con la política de reproducción de verdad.
import { createRequire } from 'node:module';
import { servir } from './servidor.mjs';
const { chromium, firefox } = createRequire(import.meta.url)(process.env.PW || 'playwright');
const s = await servir(process.argv[2] || 'docs');
const estado = p => p.evaluate(() => ({ t: Math.round(performance.now()), audio: window._synthApp?.engine?.audioCtx?.state, dialogo: document.querySelector('.confirm-dialog-overlay--visible h2')?.textContent || null,
  guardado: Object.keys(localStorage).filter(k => /session|last|state/i.test(k)).map(k => k + ':' + localStorage[k].length) }));
const girar = async p => {
  await p.mouse.dblclick(300, 180); await p.waitForTimeout(1500); // el doble clic acerca el panel 1
  const m = await p.evaluate(() => { const k = [...document.querySelectorAll('.knob')].map(e => ({ e, r: e.getBoundingClientRect() })).find(({ e, r }) => r.width && r.top > 0 && e.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2))); return k && { x: k.r.x + k.r.width / 2, y: k.r.y + k.r.height / 2, w: k.r.width }; });
  if (!m) return 'sin mando a la vista';
  await p.mouse.move(m.x, m.y); await p.mouse.down(); await p.mouse.move(m.x, m.y - 30, { steps: 6 }); await p.mouse.up(); return `mando de ${m.w.toFixed(1)} px`;
};
for (const [n, motor, op] of [
  ['chromium', chromium, { ignoreDefaultArgs: ['--autoplay-policy=no-user-gesture-required'], args: ['--autoplay-policy=document-user-activation-required'] }],
  ['firefox', firefox, { firefoxUserPrefs: { 'media.autoplay.default': 1, 'media.autoplay.blocking_policy': 0 } }]]) {
  const nav = await motor.launch(op); const ctx = await nav.newContext({ locale: 'es-ES', viewport: { width: 1366, height: 768 } });
  let p = await ctx.newPage(); await p.goto(s.url); await p.waitForTimeout(6500);
  if (await p.$('.confirm-dialog-overlay--visible')) await p.click('.confirm-dialog__btn--cancel');
  await p.waitForTimeout(500); console.log(n, await girar(p)); await p.waitForTimeout(1000);
  console.log(n, 'tras girar un mando', JSON.stringify(await estado(p)));
  await p.close({ runBeforeUnload: false }); p = await ctx.newPage(); await p.goto(s.url); await p.waitForTimeout(7000);
  console.log(n, 'segunda visita, sin tocar', JSON.stringify(await estado(p)));
  await p.mouse.click(60, 60); await p.waitForTimeout(800); console.log(n, 'un clic en la pared', JSON.stringify(await estado(p)));
  if (!await p.$('.confirm-dialog-overlay--visible')) { await girar(p); await p.waitForTimeout(1500); console.log(n, 'gira un mando', JSON.stringify(await estado(p))); }
  await nav.close();
}
await s.cerrar();
