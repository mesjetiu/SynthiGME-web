// Un viaje de la vista en la aplicación de escritorio, y que la rueda lo para.
// Uso: node scripts/build.mjs --outdir=dist-app && SIN_SANDBOX=1 xvfb-run -a node design/viajes/escritorio.mjs captura.png
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { _electron } from 'playwright';
const datos = mkdtempSync(join(tmpdir(), 'synthi-viajes-'));
const app = await _electron.launch({ args: ['.', `--user-data-dir=${datos}`, '--enable-unsafe-swiftshader', ...(process.env.SIN_SANDBOX ? ['--no-sandbox'] : [])] });
let mal = 0;
const dice = (bien, que) => { if (!bien) mal++; console.log(bien ? 'bien' : 'MAL ', que); };
try {
  await app.evaluate(({ dialog }) => { dialog.showMessageBox = async () => ({ response: 0 }); });
  const p = await app.firstWindow();
  p.on('pageerror', (e) => dice(false, e.message));
  await p.waitForFunction(() => window.__synthNavState && window.__synthAnimateToPanel && !document.querySelector('.splash'), null, { timeout: 90000 });
  await p.waitForTimeout(3000);
  const leer = () => p.evaluate(() => ({ s: window.__synthNavState.scale, va: window.__synthNavState.viajando }));
  const de = await leer();
  await p.evaluate(() => { window.__synthAnimateToPanel('panel-1'); });
  await p.waitForFunction(() => !window.__synthNavState.viajando);
  const cerca = await leer();
  dice(cerca.s > de.s * 1.5, `llega al panel (${de.s.toFixed(3)} → ${cerca.s.toFixed(3)})`);
  await p.waitForTimeout(800);
  await p.screenshot({ path: process.argv[2] });
  await p.mouse.move(400, 300);
  await p.evaluate(() => { window.__synthAnimateToPanel(null); });
  await p.waitForTimeout(250);
  await p.mouse.wheel(0, 3);
  await p.waitForTimeout(100);
  const a = await leer();
  dice(!a.va && a.s < cerca.s && a.s > de.s, `la rueda lo para a medias (${a.s.toFixed(3)})`);
} finally {
  await app.close();
  rmSync(datos, { recursive: true, force: true });
}
process.exit(mal ? 1 : 0);
