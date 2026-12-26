// Lo que cuesta mirar el Synthi entero (los mandos y los pines) y lo que sale de cada clave. Se sirve src/, sin compilar.
// Uso: WEB=http://127.0.0.1:8124/ [FRENO=4] node design/estado/medir.mjs
import { chromium } from 'playwright';
const n = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const p = await (await n.newContext({ viewport: { width: 764, height: 324 }, serviceWorkers: 'block' })).newPage();
await p.goto(process.env.WEB, { waitUntil: 'load' });
await p.waitForFunction(() => window._synthApp?.sesiones && !document.querySelector('#splash:not(.hidden)'), null, { timeout: 90000 });
await p.waitForTimeout(3000);
if (process.env.FRENO) await (await p.context().newCDPSession(p)).send('Emulation.setCPUThrottlingRate', { rate: +process.env.FRENO });
const r = await p.evaluate(async () => {
  const { PuenteSynthi } = await import(new URL('assets/js/sala/puenteSynthi.js', location.href).href);
  const media = (v, fn) => { const a = performance.now(); for (let i = 0; i < v; i++) fn(); return +((performance.now() - a) / v).toFixed(3); };
  let u; const crear = media(5, () => { u = new PuenteSynthi(window._synthApp); });
  const claves = [...u.leer()];
  return { crear, leer: media(200, () => u.leer()), cuantas: claves.length,
    claves: Object.fromEntries(claves.filter(([k]) => !/memoria\/[1-9]|\/[2-9]\/|\/1\d\/|(lower|right)/.test(k)).map(([k, v]) => {
      const m = u._mandos.get(k); const el = m?.el?.(); return [k, [typeof v === 'string' ? v.slice(0, 8) : v, el?.getAttribute?.('aria-label'), el?.getAttribute?.('aria-valuetext')]]; })) };
});
const { claves, ...resto } = r;
console.log(JSON.stringify(resto));
if (process.env.CLAVES) for (const [k, v] of Object.entries(claves)) console.log(k, JSON.stringify(v));
await n.close();
