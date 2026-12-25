// Los selectores en Firefox y WebKit, con el ratón, sobre una web servida (WEB=http://…/):
// (src/, y no lo compilado, para mirar también una ventana)
//   NAVEGADOR=firefox|webkit [WEBKIT=ruta] node design/selectores/otros.mjs
import * as pw from 'playwright';
import { probar } from './comun.mjs';
const { NAVEGADOR = 'firefox', WEBKIT, WEB } = process.env;
const nav = await pw[NAVEGADOR].launch(NAVEGADOR === 'webkit' && WEBKIT ? { executablePath: WEBKIT } : {});
const page = await (await nav.newContext({ viewport: { width: 1280, height: 720 }, serviceWorkers: 'block' })).newPage();
await page.addInitScript(() => { for (const [k, v] of Object.entries({ 'synthigme-encender-al-abrir': 'true', 'synthigme-invitacion-vista': 'true', 'synthigme-telemetry-enabled': 'false', 'synthigme-language': 'es', 'synthigme-modo-trabajo': 'zoom' })) localStorage.setItem(k, v); });
const errores = [];
page.on('pageerror', e => errores.push(e.message));
await page.goto(WEB); await page.waitForFunction(() => window._synthApp && !document.querySelector('.splash, #splash'), null, { timeout: 180000 });
const espera = (ms) => new Promise(r => setTimeout(r, ms));
const mal = await probar({ page, espera, parada: () => espera(4000), errores, toca: ([x, y]) => page.mouse.click(x, y), conDedo: false });
await nav.close();
process.exit(mal ? 1 : 0);
