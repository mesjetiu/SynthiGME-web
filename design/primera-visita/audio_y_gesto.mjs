// ¿Arranca el audio con el primer toque? Con la política de reproducción de verdad (no la permisiva
// de Playwright) en Chromium y Firefox. WebKit aquí no la aplica: Safari queda sin probar.
import { createRequire } from 'node:module';
import { servir } from './servidor.mjs';
const { chromium, firefox } = createRequire(import.meta.url)(process.env.PW || 'playwright');
const s = await servir(process.argv[2] || 'docs');
const estado = p => p.evaluate(() => ({ t: Math.round(performance.now()), audio: window._synthApp?.engine?.audioCtx?.state, worklets: window._synthApp?.engine?.workletReady, dialogo: document.querySelector('.confirm-dialog-overlay--visible h2')?.textContent || null }));
for (const [n, motor, op] of [
  ['chromium', chromium, { ignoreDefaultArgs: ['--autoplay-policy=no-user-gesture-required'], args: ['--autoplay-policy=document-user-activation-required'] }],
  ['firefox', firefox, { firefoxUserPrefs: { 'media.autoplay.default': 1, 'media.autoplay.blocking_policy': 0 } }]]) {
  const nav = await motor.launch(op); const ctx = await nav.newContext({ locale: 'es-ES', viewport: { width: 1366, height: 768 } });
  const p = await ctx.newPage(); await p.goto(s.url); await p.waitForTimeout(7000);
  console.log(n, 'sin tocar', JSON.stringify(await estado(p)));
  if (await p.$('.confirm-dialog-overlay--visible')) await p.click('.confirm-dialog__btn--cancel');
  await p.waitForTimeout(600); console.log(n, 'tras contestar', JSON.stringify(await estado(p)));
  await p.mouse.click(300, 120); await p.waitForTimeout(1000); console.log(n, 'tras un clic en un mando', JSON.stringify(await estado(p)));
  await nav.close();
}
await s.cerrar();
