#!/usr/bin/env node
// El menú rápido y la invitación de la primera visita, en un navegador de verdad y con capturas.
// Uso: node design/menu-rapido/ver.mjs <carpeta> [movil|pie|pc] [idioma] [web: ../../src (o ../../docs)]
import { mkdirSync } from 'node:fs';
import { abrir } from '../tutoriales/servir.mjs';

const [SALIDA = '/tmp/menu-rapido', QUE = 'movil', idioma = 'es', web = '../../src'] = process.argv.slice(2);
mkdirSync(SALIDA, { recursive: true });
const TAMANO = { pc: { ancho: 1440, alto: 810 }, movil: { ancho: 764, alto: 324, tactil: true, dpr: 2 }, pie: { ancho: 390, alto: 780, tactil: true, dpr: 2 } };
const { page, errores, espera, montada, cerrar } = await abrir({ ...TAMANO[QUE], web, almacen: { 'synthigme-language': idioma, 'synthigme-invitacion-vista': null } });
const foto = (n) => page.screenshot({ path: `${SALIDA}/${QUE}-${idioma}-${n}.png` });
let mal = 0;
const comprobar = (que, ok, detalle = '') => { if (!ok) mal++; console.log(`${ok ? 'BIEN' : 'MAL '} ${que} ${ok ? '' : detalle}`); };
const pulsar = (s) => (QUE === 'pc' ? page.click(s) : page.tap(s));
const tocar = (x, y) => (QUE === 'pc' ? page.mouse.click(x, y) : page.touchscreen.tap(x, y));
const seVe = (s) => page.locator(s).first().isVisible();
/** Lo que se sale de la pantalla, y los textos que no caben en su sitio */
const loQueNoCabe = (dentroDe) => page.evaluate((d) => [...document.querySelectorAll(`${d} button, ${d} h2, ${d} h3, ${d} p, ${d} .quick-panel__nombre, ${d} .quick-panel__detalle`)]
  .filter(b => b.offsetParent).filter(b => {
    const r = b.getBoundingClientRect();
    return r.top < 0 || r.left < 0 || r.bottom > innerHeight + 1 || r.right > innerWidth + 1 || b.scrollWidth > b.clientWidth + 1;
  }).map(b => `${b.id || b.className} «${b.textContent.trim()}»`), dentroDe);

if (QUE === 'pie') await page.locator('#portraitBlocker button').click();
await page.waitForSelector('.invitacion');
await espera(1300);
await foto('invitacion');
comprobar('la invitación cabe', !(await loQueNoCabe('.invitacion')).length, (await loQueNoCabe('.invitacion')).join(', '));
comprobar('sin nada hecho, solo silencio y ☰', !(await seVe('#btnUndo')) && (await seVe('#btnGlobalMute')) && (await seVe('.mobile-quickbar__tab')));

await pulsar('.mobile-quickbar__tab');
await espera(400);
await foto('abierta');
const fuera = await loQueNoCabe('#mobileQuickbar');
comprobar('todo cabe en la pantalla', !fuera.length, fuera.join(', '));
comprobar('sin tener que desplazar el panel', await page.evaluate(() => { const p = document.getElementById('quickPanel'); return p.scrollHeight <= p.clientHeight + 1; }));
const bajas = await page.evaluate(() => [...document.querySelectorAll('.quick-panel__opcion')].filter(b => b.offsetParent && b.getBoundingClientRect().height < 40).map(b => b.id));
comprobar('las opciones se aciertan con el dedo', !bajas.length, bajas.join());
await pulsar('#btnPip');
await espera(200);
await foto('paneles');
comprobar('los paneles flotantes caben', !(await loQueNoCabe('#mobileQuickbar')).length, (await loQueNoCabe('#mobileQuickbar')).join(', '));
await page.keyboard.press('Escape');
comprobar('Escape vuelve', await seVe('#btnAprender'));

// Tocar fuera cierra, y no hace nada en el Synthi: justo encima de la matriz de audio
const antes = await page.evaluate(() => JSON.stringify(window._synthApp._serializeCurrentState?.() ?? null));
// (al lado del panel o, de pie, debajo)
const p = await page.locator('#quickPanel').boundingBox();
await tocar(...(QUE === 'pie' ? [p.x + 60, p.y + p.height + 6] : [p.x - 6, p.y + p.height * 0.6]));
await espera(300);
comprobar('tocar fuera cierra', !(await seVe('#quickPanel')));
comprobar('y no toca nada', antes === await page.evaluate(() => JSON.stringify(window._synthApp._serializeCurrentState?.() ?? null)));

// Con algo hecho, deshacer y rehacer
await page.evaluate(async () => {
  const { undoRedoManager } = await import('./assets/js/state/undoRedoManager.js').catch(() => ({}));
  undoRedoManager?._listeners.forEach(f => f(true, false));
});
await espera(100);
if (web.endsWith('src')) {
  comprobar('con algo hecho, deshacer y rehacer', (await seVe('#btnUndo')) && (await seVe('#btnRedo')));
  await foto('con-deshacer');
}

// Se cierra y no vuelve
await pulsar('.invitacion__cerrar');
comprobar('la invitación se cierra', !(await seVe('.invitacion')));
await page.reload();
await montada();
await espera(1500);
comprobar('y no vuelve', !(await page.locator('.invitacion').count()));
await page.evaluate(() => { localStorage.removeItem('synthigme-invitacion-vista'); localStorage.removeItem('synthigme-last-state'); });

// Los tutoriales, desde el panel
if (QUE === 'pie') await page.locator('#portraitBlocker button').click();
if (await page.locator('.confirm-dialog button').count()) await page.keyboard.press('Escape');
await pulsar('.mobile-quickbar__tab');
await pulsar('#btnAprender');
await page.waitForSelector('.es-menu');
await espera(300);
await foto('tutoriales');
comprobar('el panel se quita de en medio', !(await seVe('#quickPanel')));
const avisos = await page.locator('.es-menu .tutorial-tarjeta__texto--aviso').allTextContents();
comprobar('dice que están en español solo con otro idioma', (avisos.length === 1) === (idioma !== 'es'), avisos.join());
await pulsar('[data-tutorial="primer-sonido"]');
await page.waitForSelector('.es-portada:not(.es-menu)');
await page.locator('.tutorial-tarjeta button', { hasText: /^Empezar$/ }).click();
await espera(2500);
comprobar('el tutorial empieza', await page.locator('.tutorial-tarjeta__paso').isVisible());
const suyos = errores.filter(e => !/404|ServiceWorker/i.test(e));
comprobar('sin errores', !suyos.length, suyos.join(' | '));
await cerrar();
process.exit(mal ? 1 : 0);
