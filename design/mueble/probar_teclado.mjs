#!/usr/bin/env node
// El teclado en el mueble, en la web de verdad: se ve en su sitio en todos los modos, un toque lo acerca, suena, los
// acordes no mueven la vista, va a su ventana y vuelve. Deja capturas.
//
// Uso:  node design/mueble/probar_teclado.mjs <salida> [carpeta de la web: src]
import { chromium } from 'playwright';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { servir } from '../primera-visita/servidor.mjs';

const SALIDA = path.resolve(process.argv[2]);
await mkdir(SALIDA, { recursive: true });
const VENTANAS = [
  { nombre: 'movil', viewport: { width: 764, height: 324 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true },
  { nombre: 'movil-de-pie', viewport: { width: 412, height: 785 }, deviceScaleFactor: 2.6, hasTouch: true, isMobile: true },
  { nombre: 'ordenador', viewport: { width: 1600, height: 900 }, deviceScaleFactor: 2 }
];
let fallos = 0;
const ver = (que, bien, dato = '') => { if (!bien) fallos++; console.log(`  ${bien ? 'bien' : 'MAL '}  ${que}${dato === '' ? '' : `  (${typeof dato === 'string' ? dato : JSON.stringify(dato)})`}`); };

const s = await servir(process.argv[3] || 'src');
const base = `${s.url}${s.url.endsWith('/') ? '' : '/'}index.html`;
const navegador = await chromium.launch();
const SOLO = process.env.SOLO?.split(',');

async function abrir({ nombre: _, ...op }, { busqueda = '', modo = 'zoom' } = {}) {
  const ctx = await navegador.newContext({ ...op, serviceWorkers: 'block' });
  await ctx.addInitScript((m) => {
    if (sessionStorage.getItem('ya')) return;
    sessionStorage.setItem('ya', '1');
    localStorage.clear();
    localStorage.setItem('synthigme-telemetry-enabled', 'false'); localStorage.setItem('synthigme-invitacion-vista', 'true');
    localStorage.setItem('synthigme-language', 'es');
    localStorage.setItem('synthigme-modo-trabajo', m);
    window.__notas = [];
    document.addEventListener('synth:keyboardMIDI', e => window.__notas.push(`${e.detail.type} ${e.detail.keyboardId.slice(9)} ${e.detail.note}`));
  }, modo);
  const p = await ctx.newPage();
  p.on('pageerror', e => ver('sin errores en la página', false, e.message));
  // El servidor de pruebas no tiene service worker, y se queja
  p.on('console', m => { if (m.type() === 'error' && !/ServiceWorker|status of 404/.test(m.text())) ver('sin errores en la consola', false, m.text().slice(0, 200)); });
  p.on('response', r => { if (r.status() >= 400 && !/\/(sw\.js|package\.json)/.test(r.url())) ver('todo se carga', false, r.url()); });
  await p.goto(base + busqueda);
  await p.waitForFunction(() => document.querySelectorAll('.panel').length >= 7 && document.querySelector('#tecladoEnMueble svg'), null, { timeout: 60000 });
  await p.waitForFunction(() => !document.querySelector('.splash'), null, { timeout: 90000 }).catch(() => {});
  await p.evaluate(() => document.querySelectorAll('.toast, .orientation-hint').forEach(e => e.remove()));
  // De pie, la web pide girar el móvil: se cierra el aviso
  await p.locator('.portrait-blocker button').click({ timeout: 1500 }).catch(() => {});
  await p.waitForTimeout(1500);
  return { p, ctx };
}
const foto = (p, nombre) => p.screenshot({ path: path.join(SALIDA, `${nombre}.png`) });
const caja = (p, sel) => p.evaluate((q) => { const r = document.querySelector(q)?.getBoundingClientRect(); return r && { x: r.x, y: r.y, w: r.width, h: r.height }; }, sel);
const centro = (r) => [r.x + r.w / 2, r.y + r.h / 2];
const escala = (p) => p.evaluate(() => window.__synthNavState.scale);

for (const v of VENTANAS) {
  if (SOLO && !SOLO.includes(v.nombre)) continue;
  console.log(`${v.nombre}: modo zoom`);
  const { p, ctx } = await abrir(v);
  const tocar = (x, y) => (v.hasTouch ? p.touchscreen.tap(x, y) : p.mouse.click(x, y));
  // Entero, hasta los pies
  await foto(p, `${v.nombre}-encaje`);
  await p.evaluate(() => { const o = document.getElementById('viewportOuter'); const r = o.getBoundingClientRect();
    for (let i = 0; i < 12; i++) o.dispatchEvent(new WheelEvent('wheel', { deltaY: 400, ctrlKey: true, bubbles: true, cancelable: true, clientX: r.width / 2, clientY: r.height / 2 })); });
  await p.waitForTimeout(2500);
  await foto(p, `${v.nombre}-entero`);
  const lejos = await caja(p, '#tecladoEnMueble');
  const s0 = await escala(p);
  await tocar(lejos.x + lejos.w * .5, lejos.y + lejos.h * .7);
  await p.waitForTimeout(3500);
  const cerca = await caja(p, '#tecladoEnMueble');
  ver('un toque lo acerca', await escala(p) > s0 * 1.5 && cerca.w <= v.viewport.width && cerca.x >= 0, { antes: Math.round(lejos.w), ahora: Math.round(cerca.w) });
  ver('de lejos no suena', (await p.evaluate(() => window.__notas.length)) === 0);
  await foto(p, `${v.nombre}-cerca`);
  // Suena
  const do4 = await caja(p, '#upper-C4');
  const fas3 = await caja(p, '#lower-Fs3');
  const s1 = await escala(p);
  if (v.hasTouch) {
    const cdp = await ctx.newCDPSession(p);
    const puntos = [[do4.x + do4.w / 2, do4.y + do4.h * .85], centro(fas3)].map(([x, y], id) => ({ x, y, id }));
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [puntos[0]] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: puntos });
    await p.waitForTimeout(400);
    await foto(p, `${v.nombre}-acorde`);
    const [a, b] = puntos;
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ ...a, x: a.x - 30 }, { ...b, x: b.x + 30 }] });
    await p.waitForTimeout(100);
    ver('dos dedos en las teclas no amplían', await escala(p) === s1);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  } else {
    await p.mouse.move(do4.x + do4.w / 2, do4.y + do4.h * .85);
    await p.mouse.down();
    await p.waitForTimeout(400);
    await foto(p, `${v.nombre}-tecla`);
    await p.mouse.up();
  }
  await p.waitForTimeout(200);
  const notas = await p.evaluate(() => window.__notas);
  ver('suena y se calla', notas.includes('noteon upper 60') && notas.includes('noteoff upper 60'), notas.join(', '));
  ver('ninguna se queda pulsada', await p.evaluate(() => !document.querySelector('.key-pressed')));
  // Plano, el lienzo y el dibujo, en el mismo sitio
  const dentro = await p.evaluate(() => document.getElementById('viewportInner').classList.contains('solo-lienzo'));
  console.log(`        de cerca lo enseña ${dentro ? 'el lienzo' : 'el dibujo'}`);
  await p.evaluate(() => document.getElementById('viewportInner').classList.toggle('solo-lienzo'));
  await p.waitForTimeout(300);
  await foto(p, `${v.nombre}-cerca-el-otro`);
  await p.evaluate(() => document.getElementById('viewportInner').classList.toggle('solo-lienzo'));
  // A su ventana, por el menú, y de vuelta
  const cuero = await caja(p, '#tecladoEnMueble #front-panel');
  await p.mouse.click(...centro(cuero), { button: 'right' });
  await p.waitForTimeout(200);
  await p.locator('.keyboard-context-menu__item', { hasText: 'Extraer teclado' }).click();
  await p.waitForTimeout(1200);
  const ventana = await caja(p, '#keyboardWindow');
  ver('va a su ventana', await p.evaluate(() => !!document.querySelector('#keyboardWindow svg #upper-C4') && !document.querySelector('#tecladoEnMueble svg')));
  ver('la ventana cabe', ventana.x >= 0 && ventana.y >= 0 && ventana.x + ventana.w <= v.viewport.width && ventana.y + ventana.h <= v.viewport.height, ventana);
  await foto(p, `${v.nombre}-ventana`);
  await p.keyboard.press('Escape');
  await p.evaluate(async () => (await import(new URL('./assets/js/ui/keyboardWindow.js', location.href))).closeKeyboard());
  await p.waitForTimeout(800);
  ver('y vuelve a su sitio', await p.evaluate(() => !!document.querySelector('#tecladoEnMueble svg #upper-C4') && !document.querySelector('#keyboardWindow svg')));
  // El doble toque en el cuero, a la vista general; y con la vista de lejos, una nota de fuera baja su tecla en el lienzo
  const f = centro(await caja(p, '#tecladoEnMueble #front-panel'));
  await tocar(...f); await p.waitForTimeout(90); await tocar(...f);
  await p.waitForTimeout(3000);
  ver('el doble toque en el cuero aleja', await escala(p) < s1 * .8, { antes: s1, ahora: await escala(p) });
  await ctx.close();

  for (const [que, o] of [['sin la hibrida', { busqueda: '?hibrida=0' }], ['modo Ventanas', { modo: 'pip' }]]) {
    console.log(`${v.nombre}: ${que}`);
    const { p, ctx } = await abrir(v, o);
    await p.evaluate(() => { for (const id of ['upper-E3', 'lower-Cs4']) document.getElementById(id).classList.add('key-pressed'); });
    await p.waitForTimeout(700);
    await foto(p, `${v.nombre}-${que.split(' ').pop()}`);
    const r = await caja(p, '#tecladoEnMueble');
    const visible = Math.min(r.y + r.h, v.viewport.height) - Math.max(0, r.y);
    if (o.modo && visible > 6) {
      const donde = [r.x + r.w / 2, Math.max(0, r.y) + visible * .6];
      await (v.hasTouch ? p.touchscreen.tap(...donde) : p.mouse.click(...donde));
      await p.waitForTimeout(1000);
      ver('un toque lo saca', await p.evaluate(() => !!document.querySelector('#keyboardWindow svg')));
      await foto(p, `${v.nombre}-Ventanas-fuera`);
    }
    await ctx.close();
  }
}
await navegador.close();
await s.cerrar();
console.log(fallos ? `${fallos} cosas mal` : 'todo bien');
process.exit(fallos ? 1 : 0);
