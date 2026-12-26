// Los paneles que se digan, uno a uno, en la aplicación de escritorio: para mirar un fondo también allí.
// Uso: node scripts/build.mjs --outdir=dist-app && xvfb-run -a node design/repaso/escritorio.mjs <carpeta> 3 4
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { _electron } from 'playwright';

const [salida, ...paneles] = process.argv.slice(2);
mkdirSync(salida, { recursive: true });
const datos = mkdtempSync(join(tmpdir(), 'synthi-paneles-'));
const app = await _electron.launch({ args: ['.', `--user-data-dir=${datos}`, '--enable-unsafe-swiftshader', ...(process.env.SIN_SANDBOX ? ['--no-sandbox'] : [])] });
try {
  await app.evaluate(({ dialog }) => { dialog.showMessageBox = async () => ({ response: 0 }); });
  const p = await app.firstWindow();
  const errores = [];
  p.on('pageerror', e => errores.push(e.message));
  await p.waitForFunction(() => window.__synthAnimateToPanel && document.querySelectorAll('.panel').length >= 11, null, { timeout: 60000 });
  await p.waitForTimeout(8000);
  for (const n of paneles) {
    await p.evaluate((id) => window.__synthAnimateToPanel(id, 200), `panel-${n}`);
    await p.waitForTimeout(2500);
    await p.screenshot({ path: join(salida, `escritorio_${n}.png`) });
  }
  console.log('escritorio: errores', errores.length, errores.slice(0, 2));
} finally {
  await app.close();
  rmSync(datos, { recursive: true, force: true });
}
