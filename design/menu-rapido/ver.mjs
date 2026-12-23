#!/usr/bin/env node
// La barra rápida abierta, y los tutoriales desde su botón, sin pedir nada en la dirección. Con capturas.
// Uso: node design/menu-rapido/ver.mjs <carpeta> [movil|pie|pc] [idioma]
import { mkdirSync } from 'node:fs';
import { abrir } from '../tutoriales/servir.mjs';

const [SALIDA = '/tmp/menu-rapido', QUE = 'movil', idioma = 'es'] = process.argv.slice(2);
mkdirSync(SALIDA, { recursive: true });
const TAMANO = { pc: { ancho: 1440, alto: 810 }, movil: { ancho: 764, alto: 324, tactil: true, dpr: 2 }, pie: { ancho: 390, alto: 780, tactil: true, dpr: 2 } };
const { page, errores, espera, cerrar } = await abrir({ ...TAMANO[QUE], almacen: { 'synthigme-language': idioma } });
const foto = (n) => page.screenshot({ path: `${SALIDA}/${QUE}-${idioma}-${n}.png` });
let mal = 0;
const comprobar = (que, ok, detalle = '') => { if (!ok) mal++; console.log(`${ok ? 'BIEN' : 'MAL '} ${que} ${detalle}`); };
const pulsar = (s) => (QUE === 'pc' ? page.click(s) : page.tap(s));

if (QUE === 'pie') await page.locator('#portraitBlocker button').click();
await espera(300);
await foto('cerrada');
await pulsar('.mobile-quickbar__tab');
await espera(400);
await foto('abierta');
const cabe = await page.evaluate(() => [...document.querySelectorAll('#mobileQuickbar button')].filter(b => b.offsetParent).map(b => {
  const r = b.getBoundingClientRect();
  return { id: b.id || b.className, dentro: r.top >= 0 && r.left >= 0 && r.bottom <= innerHeight + 1 && r.right <= innerWidth + 1 };
}));
comprobar('todos los botones caben en la pantalla', cabe.every(b => b.dentro), cabe.filter(b => !b.dentro).map(b => b.id).join(', '));
await pulsar('#btnAprender');
await page.waitForSelector('.es-menu');
await espera(300);
await foto('tutoriales');
const avisos = await page.locator('.es-menu .tutorial-tarjeta__texto--aviso').allTextContents();
comprobar('dice que están en español solo con otro idioma', (avisos.length === 1) === (idioma !== 'es'), avisos.join());
await pulsar('[data-tutorial="primer-sonido"]');
await page.waitForSelector('.es-portada:not(.es-menu)');
await espera(300);
await foto('portada');
await page.locator('.tutorial-tarjeta button', { hasText: /^Empezar$/ }).click();
await espera(2500);
await foto('paso');
comprobar('el tutorial empieza', await page.locator('.tutorial-tarjeta__paso').isVisible());
const suyos = errores.filter(e => !/404|ServiceWorker/i.test(e));
comprobar('sin errores', !suyos.length, suyos.join(' | '));
await cerrar();
process.exit(mal ? 1 : 0);
