// El modo concierto en Firefox y WebKit, sobre una web servida (WEB=http://…/). Playwright solo da ahí un dedo de
// verdad; el segundo se simula con sus sucesos.  NAVEGADOR=firefox|webkit [WEBKIT=ruta] node design/concierto/otros.mjs
import * as pw from 'playwright';
const { NAVEGADOR = 'firefox', WEBKIT, WEB } = process.env;
const nav = await pw[NAVEGADOR].launch(NAVEGADOR === 'webkit' && WEBKIT ? { executablePath: WEBKIT } : {});
const ctx = await nav.newContext({ viewport: { width: 764, height: 324 }, hasTouch: true, ...(NAVEGADOR === 'webkit' && { isMobile: true }) });
await ctx.addInitScript(() => { for (const [k, v] of Object.entries({ 'synthigme-encender-al-abrir': 'true', 'synthigme-invitacion-vista': 'true', 'synthigme-telemetry-enabled': 'false', 'synthigme-language': 'es' })) localStorage.setItem(k, v); });
const page = await ctx.newPage();
await page.goto(WEB); await page.waitForFunction(() => window._synthApp && !document.querySelector('.splash, #splash'), null, { timeout: 180000 });
let mal = 0; const bien = (q, ok) => { if (!ok) mal++; console.log(`${ok ? 'BIEN' : 'MAL '} ${NAVEGADOR}: ${q}`); };
const espera = (ms) => new Promise(r => setTimeout(r, ms));
const irA = async (id) => { await page.evaluate((id) => window.__synthAnimateToPanel(id, 300), id); await espera(5000); };
const pines = () => page.evaluate(() => JSON.stringify(_synthApp.largeMatrixAudio.serialize()));
const candado = (si) => page.evaluate((si) => { window.__synthNavLocks.panLocked = si; }, si);
const pin = (r, c) => page.evaluate(([r, c]) => { const m = _synthApp.largeMatrixAudio, b = m.table.getBoundingClientRect(); return [b.x + b.width * (c + .5) / m.cols, b.y + b.height * (r + .5) / m.rows]; }, [r, c]);
await irA('panel-5');
const p = await pin(20, 20); let a = await pines();
await page.touchscreen.tap(...p); await espera(600); bien('sin bloquear, el primer toque no lo pone', a === await pines());
await espera(6000); await candado(true);
await page.touchscreen.tap(...p); await espera(600); bien('bloqueado, un toque lo pone', a !== await pines());
await page.touchscreen.tap(...p); await espera(600); bien('y otro lo quita', a === await pines());
/** El segundo dedo, con uno ya puesto. */
const segundo = () => page.evaluate(async () => {
  const el = document.querySelector('.output-channel__switch'); let n = 0; el.addEventListener('click', () => n++);
  const r = el.getBoundingClientRect(); const x = r.x + r.width / 2, y = r.y + r.height / 2;
  const d = (t, q, id) => q.dispatchEvent(new PointerEvent(t, { bubbles: true, cancelable: true, pointerType: 'touch', pointerId: id, isPrimary: id === 71, clientX: x, clientY: y }));
  d('pointerdown', document.querySelector('#panel-output .knob-inner'), 71); d('pointerdown', el, 72); d('pointerup', el, 72); d('pointerup', document.querySelector('#panel-output .knob-inner'), 71);
  await new Promise(r => setTimeout(r, 100)); return n;
});
await candado(false); await irA('panel-output'); bien('sin bloquear, el segundo dedo no pulsa', await segundo() === 0);
await candado(true); bien('bloqueado, el segundo dedo pulsa, una vez', await segundo() === 1);
await nav.close(); process.exit(mal ? 1 : 0);
