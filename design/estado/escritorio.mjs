// La ventana «Cómo está el Synthi», pedida desde el menú de la aplicación de escritorio.
// Uso: node scripts/build.mjs --outdir=dist-app && xvfb-run -a node design/estado/escritorio.mjs
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { _electron } from 'playwright';

const datos = mkdtempSync(join(tmpdir(), 'synthi-estado-'));
const app = await _electron.launch({ args: ['.', `--user-data-dir=${datos}`, ...(process.env.SIN_SANDBOX ? ['--no-sandbox'] : [])] });
try {
  const p = await app.firstWindow();
  await p.waitForFunction(() => window._synthApp?.sesiones, null, { timeout: 60000 });
  await p.waitForTimeout(4000);
  await app.evaluate(({ Menu }) => {
    const busca = (m) => m.items.map(i => (i.id === 'estado' ? i : i.submenu && busca(i.submenu))).find(Boolean);
    busca(Menu.getApplicationMenu()).click();
  });
  await p.waitForSelector('.ventana--estado:not([hidden])');
  const paneles = await p.locator('.estado-panel').count();
  assert.equal(paneles, 5);
  console.log('escritorio: bien,', await p.textContent('.estado-resumen'));
} finally {
  await app.close();
  rmSync(datos, { recursive: true, force: true });
}
