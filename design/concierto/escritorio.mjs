// Escritorio, sin empaquetar
import { _electron } from 'playwright';
const app = await _electron.launch({ args: ['.', '--no-sandbox', '--enable-unsafe-swiftshader'], cwd: process.argv[2] });
const p = await app.firstWindow(); await p.evaluate(() => localStorage.setItem('synthigme-encender-al-abrir', 'true')); await p.reload();
await p.waitForFunction(() => window._synthApp && !document.querySelector('.splash, #splash'), null, { timeout: 180000 }); await p.waitForTimeout(8000);
const menu = () => app.evaluate(({ Menu }) => { const o = []; const r = (m) => m.items.forEach(i => { if (/splaz|moving|verschieben|déplacer/i.test(i.label)) o.push(i.label + ' ' + i.checked); if (i.submenu) r(i.submenu); }); r(Menu.getApplicationMenu()); return o; });
console.log('menú', await menu());
await app.evaluate(({ Menu }) => { const r = (m) => m.items.forEach(i => { if (/ · /.test(i.label) && /splaz|moving/i.test(i.label)) i.click(); if (i.submenu) r(i.submenu); }); r(Menu.getApplicationMenu()); });
await p.waitForTimeout(800); console.log('candado', await p.evaluate(() => window.__synthNavLocks.panLocked), await menu());
await p.evaluate(() => window.__synthAnimateToPanel('panel-5', 300)); await p.waitForTimeout(6000);
const cdp = await p.context().newCDPSession(p); await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
const pin = (r, c) => p.evaluate(([r, c]) => { const m = _synthApp.largeMatrixAudio, b = m.table.getBoundingClientRect(); return { x: b.x + b.width * (c + .5) / m.cols, y: b.y + b.height * (r + .5) / m.rows }; }, [r, c]);
const n = () => p.evaluate(() => JSON.stringify(_synthApp.largeMatrixAudio.serialize()).length);
const a = { ...await pin(20, 20), id: 1 }, b = { ...await pin(40, 50), id: 2 }; const t = (type, ...q) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: q });
const antes = await n(); await t('touchStart', a); await t('touchStart', a, b); await t('touchEnd', a); await t('touchEnd'); await p.waitForTimeout(600); console.log('dos pines a la vez', antes, await n());
await p.evaluate(() => window.__synthAnimateToPanel('panel-3', 300)); await p.waitForTimeout(8000);
await p.screenshot({ path: process.argv[3] }); await app.close();
