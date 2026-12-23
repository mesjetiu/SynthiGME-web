#!/usr/bin/env node
// La invitación no se pisa con nada: espera a que se responda si se recupera la sesión, y cede ante ?tutorial.
// Uso: node design/menu-rapido/invitacion.mjs [web: ../../src (o ../../docs)]
import { abrir } from '../tutoriales/servir.mjs';

const web = process.argv[2] ?? '../../src';
const almacen = { 'synthigme-invitacion-vista': null };
let mal = 0;
const comprobar = (que, ok) => { if (!ok) mal++; console.log(`${ok ? 'BIEN' : 'MAL '} ${que}`); };

{
  const { page, espera, montada, cerrar } = await abrir({ web, almacen });
  await page.waitForSelector('.invitacion');
  // Irse sin responderla y con algo hecho
  await page.evaluate(() => {
    const estado = window._synthApp._serializeCurrentState();
    localStorage.setItem('synthigme-last-state', JSON.stringify({ timestamp: Date.now(), state: estado, isAutoSave: true }));
    window.addEventListener('pagehide', e => e.stopImmediatePropagation(), true);
  });
  await page.reload();
  await montada();
  await page.waitForSelector('.confirm-dialog button', { timeout: 30000 });
  await espera(1500);
  comprobar('con la pregunta de la sesión, la invitación no está', !(await page.locator('.invitacion').count()));
  await page.keyboard.press('Escape');
  comprobar('al responderla, sale', await page.waitForSelector('.invitacion', { timeout: 5000 }).then(() => true, () => false));
  await cerrar();
}
{
  const { page, espera, cerrar } = await abrir({ web, almacen, busqueda: '?tutorial' });
  await page.waitForSelector('.es-menu');
  await espera(2000);
  comprobar('con ?tutorial, no sale', !(await page.locator('.invitacion').count()));
  await page.keyboard.press('Escape');
  await espera(500);
  comprobar('ni después de cerrar el menú', !(await page.locator('.invitacion').count()));
  await cerrar();
}
process.exit(mal ? 1 : 0);
