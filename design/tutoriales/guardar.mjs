#!/usr/bin/env node
// En mitad de un tutorial: guardar un patch desde su ventana y desde la tarjeta, y que lleve lo que suena; y al
// cargar otro, que pregunte: si no, se sigue; si sí, se carga y el tutorial queda a medias, para otro día.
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

  const nivelGuardado = (cual) => page.evaluate(async (cual) => {
    const dbs = await indexedDB.databases();
    for (const { name } of dbs) {
      const db = await new Promise((si, no) => { const r = indexedDB.open(name); r.onsuccess = () => si(r.result); r.onerror = no; });
      for (const s of db.objectStoreNames) {
        const todo = await new Promise(si => { const r = db.transaction(s).objectStore(s).getAll(); r.onsuccess = () => si(r.result); });
        const p = todo.find(x => x?.name === cual);
        if (p) return (p.modules ?? p.data?.modules ?? p.state?.modules)?.oscillators?.['panel3-osc-1']?.knobs?.[2];
      }
    }
    return null;
  }, cual);
  const guardado = await nivelGuardado('En mitad del tutorial');
  comprobar('y lleva el Synthi del tutorial', Math.abs(guardado - 0.6) < 0.01, String(guardado));

  // Desde la tarjeta, con otro nivel, y con el nombre ya propuesto
  const cerrarVentana = () => page.evaluate(() => window._synthApp.patchBrowser.close());
  const pon = (v) => page.evaluate((v) => {
    window._synthApp._oscillatorUIs['panel3-osc-1'].knobs[2].setValue(v);
    document.dispatchEvent(new CustomEvent('synth:userInteraction'));
  }, v);
  await cerrarVentana(); await pon(0.8); await espera(600);
  await boton('Guardar este sonido');
  await espera(500);
  const propuesto = await page.locator('.input-dialog__input').inputValue();
  comprobar('la tarjeta propone un nombre', propuesto === 'Haz sonar un oscilador, paso 1', propuesto);
  await page.screenshot({ path: `${SALIDA}/${QUE}-guardar-en-la-tarjeta.png` });
  await page.locator('.input-dialog__btn--confirm').click();
  await espera(900);
  comprobar('y lo guarda', Math.abs(await nivelGuardado(propuesto) - 0.8) < 0.01);
  comprobar('sin salir del paso', await paso() === antes);

  // Cargar otro sonido
  const cargar = async () => {
    await page.evaluate(async (n) => {
      const b = window._synthApp.patchBrowser;
      await b.open();
      const p = b.patches.find(x => x.name === n);
      b._loadPatchById(p.id, p.name);
    }, 'En mitad del tutorial');
    await page.waitForSelector('.confirm-dialog-overlay--visible', { timeout: 5000 });
    await espera(400);
  };
  await cargar();
  await page.screenshot({ path: `${SALIDA}/${QUE}-cargar.png` });
  await page.locator('.confirm-dialog__btn--cancel').click(); await espera(700);
  comprobar('si se dice que no, el tutorial sigue y no se carga nada', await paso() === antes && Math.abs(await nivel() - 0.8) < 0.01, String(await nivel()));
  await cargar();
  await page.locator('.confirm-dialog__btn--confirm').click(); await espera(1500);
  const queda = await page.evaluate(() => ({ tarjeta: !!document.querySelector('.tutorial-tarjeta, .tutorial-luz'), copia: localStorage.getItem('synthigme-tutorial-copia'),
    paso: JSON.parse(localStorage.getItem('synthigme-tutorial-progreso'))?.['primer-sonido']?.paso }));
  comprobar('si se dice que sí, se carga', Math.abs(await nivel() - 0.6) < 0.01, String(await nivel()));
  comprobar('el tutorial se cierra y queda a medias', !queda.tarjeta && queda.copia === null && queda.paso === 'subir-seno', JSON.stringify(queda));
  await cerrarVentana();
  await page.evaluate(() => document.dispatchEvent(new CustomEvent('synth:aprender')));
  await page.waitForSelector('.es-menu'); await espera(600);
  comprobar('y el menú lo dice', /Vas por el paso 1 de 5/.test(await page.locator('.es-menu [data-tutorial="primer-sonido"]').innerText()));
  await page.screenshot({ path: `${SALIDA}/${QUE}-menu-a-medias.png` });
} catch (e) { comprobar('la prueba ha llegado al final', false, e.message.split('\n')[0]); await page.screenshot({ path: `${SALIDA}/${QUE}-fallo.png` }); }
// El service worker va bloqueado a propósito (servir.mjs) y se queja; lo demás, no
const propios = errores.filter(e => !/ServiceWorker|404/.test(e));
comprobar('sin errores en la consola', propios.length === 0, propios.join(' | '));
await cerrar();
process.exit(mal ? 1 : 0);
