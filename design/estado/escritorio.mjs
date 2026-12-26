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
  // Los avisos, y el informe copiado de verdad
  await p.click('[data-pestana="orders"]');
  await p.evaluate(() => window._synthApp._oscillatorUIs['panel3-osc-2'].knobs[6].setValue(8));
  await p.waitForFunction(() => /Oscilador 2 · Frequency|Oscillator 2 · Frequency/.test(document.querySelector('.estado-orden')?.textContent), null, { timeout: 3000 });
  await p.click('[data-pestana="alerts"]');
  await p.click('.estado-avisos__copiar');
  await p.waitForTimeout(400);
  const copiado = await app.evaluate(({ clipboard }) => clipboard.readText());
  assert.equal(copiado, await p.textContent('.estado-avisos__informe'));
  assert.match(copiado, /^SynthiGME .*\(escritorio\)\nNavegador: Electron \d+/);
  assert.doesNotMatch(copiado, /home|file:/);
  console.log(await p.textContent('.estado-avisos__lista'), '\n' + copiado);
  await p.click('[data-pestana="modules"]');
  console.log('escritorio: bien,', await p.textContent('.estado-resumen'));
} finally {
  // Con algo tocado, al cerrar pregunta si se guarda
  await app.evaluate(({ app }) => app.exit(0)).catch(() => {});
  rmSync(datos, { recursive: true, force: true });
}
