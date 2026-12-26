// El minimapa en la aplicación de escritorio: sale, se pulsa, se arrastra y se quita desde su menú.
// Uso: node scripts/build.mjs --outdir=dist-app && SIN_SANDBOX=1 xvfb-run -a node design/minimapa/escritorio.mjs captura.png
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { _electron } from 'playwright';
const datos = mkdtempSync(join(tmpdir(), 'synthi-minimapa-'));
const app = await _electron.launch({ args: ['.', `--user-data-dir=${datos}`, '--enable-unsafe-swiftshader', ...(process.env.SIN_SANDBOX ? ['--no-sandbox'] : [])] });
let mal = 0;
const dice = (bien, que) => { if (!bien) mal++; console.log(bien ? 'bien' : 'MAL ', que); };
try {
  await app.evaluate(({ dialog }) => { dialog.showMessageBox = async () => ({ response: 0 }); });
  const p = await app.firstWindow();
  p.on('pageerror', (e) => dice(false, e.message));
  await p.waitForFunction(() => window.__synthNavState && window.__synthAnimateToPanel && !document.querySelector('.splash'), null, { timeout: 90000 });
  await p.waitForTimeout(3000);
  const vista = () => p.evaluate(() => ({ ...window.__synthViewTransform }));
  const visible = () => p.evaluate(() => document.querySelector('.minimapa').classList.contains('es-visible'));
  const medio = () => p.evaluate(() => { const r = document.querySelector('.minimapa__dentro').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
  const parada = async () => { await p.waitForTimeout(100); await p.waitForFunction(() => !window.__synthNavState.viajando); await p.waitForTimeout(150); };
  // La opción del menú de la aplicación, como si se pulsara
  const menu = (pulsar) => app.evaluate(({ Menu }, cual) => {
    const m = Menu.getApplicationMenu();
    if (cual) m.getMenuItemById(`minimapa:${cual}`).click();
    return { rotulos: m.getMenuItemById('minimapa').submenu.items.map(i => i.label), vale: m.getMenuItemById('minimapa').enabled,
      puesta: ['siempre', 'movimiento', 'no'].filter(o => m.getMenuItemById(`minimapa:${o}`).checked).join() };
  }, pulsar);
  dice(!(await visible()), 'de lejos no sale');
  await p.evaluate(() => { window.__synthAnimateToPanel('panel-3'); });
  await parada();
  dice(await visible(), 'de cerca sale');
  await p.evaluate(() => document.querySelectorAll('.toast, .invitacion').forEach(e => e.remove()));
  const caja = await p.evaluate(() => { const r = document.querySelector('.minimapa').getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; });
  const v0 = await vista();
  await p.mouse.click(caja.x + caja.w * 0.35, caja.y + caja.h * 0.5);
  await parada();
  const v1 = await vista();
  dice(v1.offsetX > v0.offsetX && v1.scale === v0.scale, 'pulsando a la izquierda, va allí con el mismo zoom');
  const m0 = await medio();
  await p.mouse.move(m0.x, m0.y);
  await p.mouse.down();
  for (let k = 1; k <= 10; k++) { await p.mouse.move(m0.x + 6 * k, m0.y - 2 * k); await p.waitForTimeout(20); }
  await p.waitForTimeout(150);
  await p.screenshot({ path: process.argv[2] });
  const m1 = await medio();
  const v2 = await vista();
  const enY = (v2.offsetY - v1.offsetY) / (v2.offsetX - v1.offsetX);
  await p.mouse.up();
  dice(Math.abs(m1.x - m0.x - 60) < 2 && Math.abs(enY + 1 / 3) < 0.03 && v2.offsetX < v1.offsetX, `arrastrando el recuadro, la vista va con él ${JSON.stringify([m0, m1, v1, v2])}`);
  const antes = await menu();
  dice(antes.puesta === 'siempre' && antes.vale, `en el menú: ${JSON.stringify(antes)}`);
  const guardada = () => p.evaluate(() => localStorage.getItem('synthigme-minimapa'));
  await menu('movimiento');
  await p.waitForTimeout(500);
  dice((await visible()) && (await menu()).puesta === 'movimiento' && (await guardada()) === 'movimiento', 'desde el menú, solo al moverse: se ve al elegirlo');
  await p.waitForTimeout(1500);
  dice(!(await visible()), 'y con la vista quieta se va');
  await menu('no');
  await p.waitForTimeout(500);
  dice(!(await visible()) && (await menu()).puesta === 'no' && (await guardada()) === 'no', 'se quita, y queda guardado');
  await menu('siempre');
  await p.waitForTimeout(500);
  dice((await visible()) && (await menu()).puesta === 'siempre', 'y vuelve');
} finally {
  await app.close();
  rmSync(datos, { recursive: true, force: true });
}
process.exit(mal ? 1 : 0);
