/**
 * El apartado de rótulos de Ajustes, en dos capturas (ordenador y móvil de pie), y lo que dice el rótulo de un pin puesto con cada interruptor solo.
 *
 *   node design/rotulos/ajustes_y_pines.mjs <carpeta de las capturas>
 */
import { abrir } from '../tutoriales/servir.mjs';

const [carpeta] = process.argv.slice(2);
for (const [nombre, opciones] of [['ordenador', { ancho: 1280, alto: 800, dpr: 2 }], ['movil', { ancho: 390, alto: 780, dpr: 2, tactil: true }]]) {
  const { page, espera, cerrar, errores } = await abrir(opciones);
  if (nombre === 'ordenador') {
    await page.evaluate(() => window.__synthAnimateToPanel('panel-5', 300));
    await espera(2000);
    const [x, y] = await page.evaluate(() => { const t = document.querySelector('#panel-5 table'), r = t.getBoundingClientRect(), m = Object.values(window._synthApp).find(o => o?.table === t); return [r.x + r.width * 20.5 / m.cols, r.y + r.height * 20.5 / m.rows]; });
    await page.mouse.click(x, y);
    const CLAVES = ['tooltip-show-position', 'tooltip-show-voltage', 'tooltip-show-audio-values', 'tooltip-drawings'];
    for (const solo of [null, ...CLAVES, 'ninguno']) {
      await page.evaluate(([claves, s]) => claves.forEach(c => localStorage.setItem(`synthigme-${c}`, String(!s || c === s))), [CLAVES, solo]);
      await page.mouse.move(5, 5); await espera(300); await page.mouse.move(x, y); await espera(700);
      console.log(`${solo ?? 'todo'}: ${await page.evaluate(() => document.querySelector('.matrix-tooltip.is-visible')?.innerText.replace(/\s*\n\s*/g, ' / ') ?? 'sin rótulo')}`);
    }
    await page.evaluate(claves => claves.forEach(c => localStorage.removeItem(`synthigme-${c}`)), CLAVES);
    await page.mouse.move(5, 5);
  }
  await page.evaluate(() => document.dispatchEvent(new CustomEvent('synth:toggleSettings', { detail: { tabId: 'interface', control: 'tooltipsCheckbox' } })));
  await espera(1200);
  await page.evaluate(() => document.getElementById('tooltipPositionCheckbox').scrollIntoView({ block: 'center' }));
  await espera(1500);
  await page.screenshot({ path: `${carpeta}/rotulos-ajustes-${nombre}.png` });
  console.log(nombre, errores.length ? errores.slice(0, 3) : 'sin errores');
  await cerrar();
}
