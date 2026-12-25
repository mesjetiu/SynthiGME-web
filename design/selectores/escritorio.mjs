// Los selectores en la aplicación de escritorio, sin empaquetar: node design/selectores/escritorio.mjs <raíz del repo>
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { _electron } from 'playwright';
import { probar } from './comun.mjs';
// Perfil vacío: si no, pregunta si restaurar la última sesión, y ese diálogo tapa los mandos
const perfil = mkdtempSync(path.join(tmpdir(), 'synthi-'));
const app = await _electron.launch({ args: ['.', `--user-data-dir=${perfil}`, '--no-sandbox', '--enable-unsafe-swiftshader'], cwd: process.argv[2] });
const page = await app.firstWindow();
await page.evaluate(() => { for (const [k, v] of Object.entries({ 'synthigme-encender-al-abrir': 'true', 'synthigme-invitacion-vista': 'true', 'synthigme-telemetry-enabled': 'false', 'synthigme-modo-trabajo': 'zoom' })) localStorage.setItem(k, v); });
await page.reload();
await page.waitForFunction(() => window._synthApp && !document.querySelector('.splash, #splash'), null, { timeout: 180000 });
const espera = (ms) => new Promise(r => setTimeout(r, ms));
const { width, height } = await page.evaluate(() => ({ width: innerWidth, height: innerHeight }));
page.viewportSize = () => ({ width, height });
const errores = []; page.on('pageerror', e => errores.push(e.message));
await espera(6000);
const mal = await probar({ page, espera, parada: () => espera(4000), errores, toca: ([x, y]) => page.mouse.click(x, y), conDedo: false });
app.process().kill(); await espera(1000); rmSync(perfil, { recursive: true, force: true }); process.exit(mal ? 1 : 0);
