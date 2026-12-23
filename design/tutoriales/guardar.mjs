#!/usr/bin/env node
// En mitad de un tutorial: ¿se puede guardar un patch, y guarda lo que suena? ¿Y qué pasa al cargar otro?
// Uso: node design/tutoriales/guardar.mjs <carpeta> [movil]
import { mkdirSync } from 'node:fs';
import { abrir } from './servir.mjs';

const [SALIDA = '/tmp/tutorial-guardar', QUE = 'pc'] = process.argv.slice(2);
mkdirSync(SALIDA, { recursive: true });
const { page, espera, parada, errores, cerrar } = await abrir({
  ...(QUE === 'movil' ? { ancho: 764, alto: 324, tactil: true, dpr: 1 } : { ancho: 1440, alto: 810 }), busqueda: '?tutorial=primer-sonido'
});
let mal = 0;
const comprobar = (que, ok, detalle = '') => { if (!ok) mal++; console.log(`${ok ? 'BIEN' : 'MAL '} ${que} ${detalle}`); };
const boton = async (texto) => {
  const b = page.locator('.tutorial-tarjeta button', { hasText: new RegExp(`^${texto}$`) });
  if (QUE === 'movil') await b.tap({ timeout: 15000 }); else await b.click({ timeout: 15000 });
};
const paso = () => page.evaluate(() => document.querySelector('.tutorial-tarjeta__paso')?.textContent ?? null);
const nivel = () => page.evaluate(() => window._synthApp._serializeCurrentState().modules.oscillators['panel3-osc-1'].knobs[2]);
try {
  await boton('Empezar');
  await espera(1500); await parada(); await espera(800);
  await boton('Hazlo por mí'); await page.waitForSelector('.tutorial-tarjeta.esta-hecho', { timeout: 30000 }); await espera(800); await parada();
  comprobar('el seno del oscilador 1 está subido', Math.abs(await nivel() - 0.6) < 0.01, String(await nivel()));
  const antes = await paso();

  const aLaVista = await page.evaluate(() => {
    const b = document.getElementById('btnPatches').getBoundingClientRect();
    const e = document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2);
    return { ancho: b.width, encima: !!e?.closest('#btnPatches'), que: e?.className?.toString() };
  });
  console.log('botón de patches:', JSON.stringify(aLaVista));
  if (!aLaVista.encima) await page.evaluate(() => document.querySelector('.mobile-quickbar__tab, .mobile-quickbar__toggle')?.click());
  await espera(600);
  await page.locator('#btnPatches').click({ timeout: 5000 });
  await espera(800);
  await page.locator('.patch-browser__name-input').fill('En mitad del tutorial');
  await page.screenshot({ path: `${SALIDA}/${QUE}-patches.png` });
  await page.locator('.patch-browser__btn--primary').click({ timeout: 5000 });
  await espera(1000);
  const nombres = await page.locator('.patch-browser__item').allInnerTexts();
  comprobar('el patch está en la lista', nombres.some(n => n.includes('En mitad del tutorial')), JSON.stringify(nombres));
  comprobar('el tutorial sigue en su paso', await paso() === antes, String(await paso()));
  await page.screenshot({ path: `${SALIDA}/${QUE}-guardado.png` });

  const guardado = await page.evaluate(async () => {
    const dbs = await indexedDB.databases();
    for (const { name } of dbs) {
      const db = await new Promise((si, no) => { const r = indexedDB.open(name); r.onsuccess = () => si(r.result); r.onerror = no; });
      for (const s of db.objectStoreNames) {
        const todo = await new Promise(si => { const r = db.transaction(s).objectStore(s).getAll(); r.onsuccess = () => si(r.result); });
        const p = todo.find(x => x?.name === 'En mitad del tutorial');
        if (p) return (p.modules ?? p.data?.modules ?? p.state?.modules)?.oscillators?.['panel3-osc-1']?.knobs?.[2];
      }
    }
    return null;
  });
  comprobar('y lleva el Synthi del tutorial', Math.abs(guardado - 0.6) < 0.01, String(guardado));
} catch (e) { comprobar('la prueba ha llegado al final', false, e.message.split('\n')[0]); await page.screenshot({ path: `${SALIDA}/${QUE}-fallo.png` }); }
// El service worker va bloqueado a propósito (servir.mjs) y se queja; lo demás, no
const propios = errores.filter(e => !/ServiceWorker|404/.test(e));
comprobar('sin errores en la consola', propios.length === 0, propios.join(' | '));
await cerrar();
process.exit(mal ? 1 : 0);
