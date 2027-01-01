// La lista de demos, pedida desde el menú de la aplicación de escritorio, y tocar una.
// Uso: node scripts/build.mjs --outdir=dist-app && xvfb-run -a node design/demos/escritorio.mjs [id]
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { _electron } from 'playwright';

const id = process.argv[2] ?? 'del-pulso-a-la-nota';
const datos = mkdtempSync(join(tmpdir(), 'synthi-demos-'));
const app = await _electron.launch({ args: ['.', `--user-data-dir=${datos}`, ...(process.env.SIN_SANDBOX ? ['--no-sandbox'] : [])] });
try {
  const p = await app.firstWindow();
  await p.waitForFunction(() => window._synthApp?.sesiones, null, { timeout: 60000 });
  await p.waitForTimeout(4000);
  await app.evaluate(({ Menu }) => {
    const busca = (m) => m.items.map(i => (i.id === 'demos' ? i : i.submenu && busca(i.submenu))).find(Boolean);
    busca(Menu.getApplicationMenu()).click();
  });
  await p.click(`.patch-browser__ejemplos:not([hidden]) [data-sonido="${id}"]`);
  await p.waitForFunction(() => window._synthApp.sesiones.estado.parte === 1, null, { timeout: 40000 });
  assert.equal(await p.$('.patch-browser-modal--visible'), null);
  console.log('escritorio: bien,', await p.textContent('.sesion-parte'));
} finally {
  const cerrada = app.waitForEvent('close');   // app.close() no acaba: la aplicación pregunta antes de salir
  await app.evaluate(({ app }) => { setImmediate(() => app.exit(0)); }).catch(() => {});
  await cerrada;
  rmSync(datos, { recursive: true, force: true });
}
