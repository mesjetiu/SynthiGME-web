#!/usr/bin/env node
// Los añadidos de maqueta_hueco_pie.py, puestos sobre la web de verdad y capturados: todo a la vista en el
// móvil apaisado y en un ordenador, la vista de abrir, y de cerca. Con ?hibrida=0, que pinta en HTML, para
// poder meterlos entre el pie y el reposabrazos. No toca la web.
//
// Uso:  node design/mueble/capturar_hueco_pie.mjs <carpeta de los PNG> <salida>
import { chromium } from 'playwright';
import { readFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { servir } from '../primera-visita/servidor.mjs';

const [PIEZAS, SALIDA] = process.argv.slice(2).map(p => path.resolve(p));
await mkdir(SALIDA, { recursive: true });
const png = async (n) => `data:image/png;base64,${(await readFile(path.join(PIEZAS, `${n}.png`))).toString('base64')}`;
const cajones = async (n) => [await png(`${n}-cajon-izq`), await png(`${n}-cajon-der`)];
const OPCIONES = {
  ahora: {}, A: { cajones: await cajones('A') }, A2: { cajones: await cajones('A2') },
  B: { puerta: await png('B-puerta') }, C: { puerta: await png('C-puerta') },
  D: { cajones: await cajones('D'), puerta: await png('D-puerta') }
};
const VENTANAS = [
  { nombre: 'movil', viewport: { width: 764, height: 324 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true },
  { nombre: 'ordenador', viewport: { width: 1600, height: 900 }, deviceScaleFactor: 2 }
];
const s = await servir('src');
const navegador = await chromium.launch();
for (const { nombre, ...op } of VENTANAS) {
  const ctx = await navegador.newContext({ ...op, serviceWorkers: 'block' });
  await ctx.addInitScript(() => {
    localStorage.clear();
    localStorage.setItem('synthigme-telemetry-enabled', 'false'); localStorage.setItem('synthigme-encender-al-abrir', 'true'); localStorage.setItem('synthigme-invitacion-vista', 'true');
    localStorage.setItem('synthigme-language', 'es');
  });
  const page = await ctx.newPage();
  page.on('pageerror', e => console.error('  error en la página:', e.message));
  await page.goto(`${s.url}${s.url.endsWith('/') ? '' : '/'}index.html?hibrida=0`);
  await page.waitForFunction(() => document.querySelectorAll('.panel').length >= 7, null, { timeout: 60000 });
  await page.waitForTimeout(5000);
  await page.evaluate(() => document.querySelectorAll('.toast, .orientation-hint, .splash, #splash').forEach(e => e.remove()));
  const poner = (o) => page.evaluate(async ({ cajones, puerta }) => {
    document.querySelectorAll('.maqueta-hueco').forEach(e => e.remove());
    const espera = [];
    (cajones || []).forEach((url, i) => {
      const caja = document.querySelector(`.mueble-sala-genelec-${i}`);
      const c = caja.cloneNode(false);
      c.classList.add('maqueta-hueco');
      c.style.backgroundImage = `url(${url})`;
      caja.after(c);
      const im = new Image(); im.src = url; espera.push(im.decode());
    });
    if (puerta) {
      const pie = document.querySelector('.mueble-pie');
      const NS = 'http://www.w3.org/2000/svg';
      const svg = document.createElementNS(NS, 'svg');
      svg.setAttribute('class', `${pie.getAttribute('class')} maqueta-hueco`);
      svg.setAttribute('viewBox', '0 0 3280 1289');
      svg.setAttribute('preserveAspectRatio', 'none');
      svg.style.overflow = 'visible';
      const im = document.createElementNS(NS, 'image');
      for (const [k, v] of Object.entries({ href: puerta, x: 0, y: 0, width: 3280, height: 1500 })) im.setAttribute(k, v);
      svg.append(im);
      pie.after(svg);
      espera.push(im.decode());
    }
    await Promise.all(espera);
  }, o);
  const fotos = async (vista, cuales, clip) => {
    for (const q of cuales) {
      await poner(OPCIONES[q]);
      await page.waitForTimeout(500);
      await page.screenshot({ path: path.join(SALIDA, `${nombre}-${vista}-${q}.png`), caret: 'initial', ...(clip && { clip }) });
    }
    await poner({});
  };
  await fotos('abrir', Object.keys(OPCIONES));
  await page.evaluate(() => { for (let i = 0; i < 12; i++) document.dispatchEvent(new CustomEvent('synth:zoomOut')); });
  await page.waitForTimeout(1500);
  await fotos('entero', Object.keys(OPCIONES));
  console.log(nombre, await page.evaluate(() => {
    const r = (q) => { const b = document.querySelector(q).getBoundingClientRect(); return [b.x, b.y, b.width, b.height].map(Math.round); };
    return { escala: window.__synthNavState.scale, pie: r('.mueble-pie'), genelec: r('.mueble-sala-genelec-1') };
  }));
  if (nombre === 'ordenador') {
    // De cerca, ampliando de verdad (Ctrl + rueda) sobre el cajón izquierdo y sobre el centro de la puerta
    for (const [vista, tope, cuales, donde] of [['cajon', 0.35, ['A', 'A2', 'D'], (g, p) => [g.x + g.width * 0.49, g.y + g.height * 0.6]],
      ['puerta', 0.6, ['B', 'C', 'D'], (g, p) => [p.x + p.width / 2, p.y + p.height * 0.62]]]) {
      await page.evaluate(() => { for (let i = 0; i < 12; i++) document.dispatchEvent(new CustomEvent('synth:zoomOut')); });
      await page.waitForTimeout(1500);
      for (let i = 0; i < 14; i++) {
        const [g, p] = await page.evaluate(() => ['.mueble-sala-genelec-0', '.mueble-pie'].map(q => document.querySelector(q).getBoundingClientRect().toJSON()));
        const [x, y] = donde(g, p);
        // El punto se lleva hacia el centro y se amplía ahí
        await page.evaluate(([dx, dy]) => document.getElementById('viewportOuter').dispatchEvent(
          new WheelEvent('wheel', { deltaX: dx, deltaY: dy, bubbles: true, cancelable: true })), [x - 800, y - 450]);
        await page.waitForTimeout(150);
        if (await page.evaluate(() => window.__synthNavState.scale) > tope) continue;
        await page.mouse.move(800, 450);
        await page.keyboard.down('Control'); await page.mouse.wheel(0, -120); await page.keyboard.up('Control');
        await page.waitForTimeout(400);
      }
      console.log(vista, 'a escala', await page.evaluate(() => window.__synthNavState.scale));
      await fotos(vista, cuales);
    }
  }
  await ctx.close();
}
await navegador.close();
await s.cerrar();
