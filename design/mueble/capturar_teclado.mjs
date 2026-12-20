#!/usr/bin/env node
// La maqueta del teclado (maqueta-teclado/teclado3d.js) y el logo en los cajones, sobre la web de verdad. No toca la web.
// Con ?hibrida=0, que pinta en HTML, para poder meter el lienzo del teclado entre el pie y el reposabrazos.
//
// Uso:  node design/mueble/capturar_teclado.mjs <PNG de los cajones> <salida> [vista,vista…]
import { chromium } from 'playwright';
import { readFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { servir } from '../primera-visita/servidor.mjs';

const [PIEZAS, SALIDA] = process.argv.slice(2, 4).map(p => path.resolve(p));
const SOLO = process.argv[4]?.split(',');
const AJ = process.env.AJ ? JSON.parse(process.env.AJ) : {};
const LOGO = process.env.LOGO || 'A';
await mkdir(SALIDA, { recursive: true });
const b64 = async (f, tipo) => `data:${tipo};base64,${(await readFile(f)).toString('base64')}`;
const AQUI = path.dirname(new URL(import.meta.url).pathname);
const cajones = LOGO === 'no' ? [] : await Promise.all(['izq', 'der'].map(l => b64(path.join(PIEZAS, `${LOGO}-cajon-${l}.png`), 'image/png')));
const svg = await b64(path.join(AQUI, 'maqueta-teclado/teclado.svg'), 'image/svg+xml');
const modulo = await b64(path.join(AQUI, 'maqueta-teclado/teclado3d.js'), 'text/javascript');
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
    localStorage.setItem('synthigme-telemetry-enabled', 'false');
    localStorage.setItem('synthigme-language', 'es');
  });
  const page = await ctx.newPage();
  // Al alejar del todo tienen que caber también los pies del teclado, que están más cerca que el mueble
  await page.route('**/utils/muebleGeometry.js', async (ruta) => {
    const de = 'const altoConPie = yPupitre + suelo * kPie;';
    const js = await readFile('src/assets/js/utils/muebleGeometry.js', 'utf8');
    if (!js.includes(de)) throw new Error('muebleGeometry.js ha cambiado: no encuentro altoConPie');
    const t = '(Math.cos(a) - Math.cos(67 * RAD)) / (1 - Math.cos(67 * RAD))';
    await ruta.fulfill({ contentType: 'text/javascript', body: js.replace(de, `const altoConPie = yPupitre + suelo * Math.max(kPie, P / (P - 1520 * (1 - Math.max(0, ${t}))));`) });
  });
  page.on('pageerror', e => console.error('  error en la página:', e.message));
  await page.goto(`${s.url}${s.url.endsWith('/') ? '' : '/'}index.html?hibrida=0`);
  await page.waitForFunction(() => document.querySelectorAll('.panel').length >= 7, null, { timeout: 60000 });
  await page.waitForTimeout(5000);
  await page.evaluate(() => document.querySelectorAll('.toast, .orientation-hint, .splash, #splash').forEach(e => e.remove()));
  await page.evaluate(async ({ cajones, svg, modulo, AJ }) => {
    const { crearTeclado, AJUSTES } = await import(modulo);
    const { calcularMueble } = await import(new URL('./assets/js/utils/muebleGeometry.js', location.href));
    const im = new Image(); im.src = svg; await im.decode();
    const c = document.createElement('canvas'); c.width = 4096; c.height = Math.round(4096 * 481 / 980);
    c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
    const teclado = crearTeclado(c);
    document.querySelector('.mueble-pie').after(teclado);
    const recto = calcularMueble({ inclinacion: 70 }).margenX;
    window.__teclado = (inclinacion, pulsadas = []) => {
      const inner = document.getElementById('viewportInner');
      const k = inner.getBoundingClientRect().width / inner.offsetWidth * devicePixelRatio;
      const pie = document.querySelector('.mueble-pie');
      // El margen es el de la hoja: el del mueble que está puesto
      const g = calcularMueble({ inclinacion, margenMinimo: Math.max(0, parseFloat(getComputedStyle(pie).left) - 57) });
      return { k, margen: g.margenX, recto, ...teclado.pintar(g, k, { aj: { ...AJUSTES, ...AJ }, pulsadas: new Set(pulsadas) }) };
    };
    for (const [i, url] of cajones.entries()) {
      const caja = document.querySelector(`.mueble-sala-genelec-${i}`);
      const n = caja.cloneNode(false);
      n.style.backgroundImage = `url(${url})`;
      caja.after(n);
      const im = new Image(); im.src = url; await im.decode();
    }
  }, { cajones, svg, modulo, AJ });
  const estado = () => page.evaluate(() => Number(document.body.dataset.inclinacionPupitre));
  const foto = async (vista, pulsadas) => {
    console.log(nombre, vista, JSON.stringify(await page.evaluate(([i, p]) => window.__teclado(i, p), [await estado(), pulsadas])),
      'escala', await page.evaluate(() => window.__synthNavState.scale));
    await page.waitForTimeout(400);
    await page.screenshot({ path: path.join(SALIDA, `${nombre}-${vista}.png`), caret: 'initial' });
  };
  const toca = (v) => !SOLO || SOLO.includes(v);
  const alejar = async () => {
    await page.evaluate(() => { for (let i = 0; i < 12; i++) document.dispatchEvent(new CustomEvent('synth:zoomOut')); });
    await page.waitForTimeout(1500);
  };
  // Ampliar de verdad (Ctrl + rueda) llevando un punto del teclado al centro
  const acercar = async (tope, fy) => {
    let llego = 0;
    for (let i = 0; i < 60; i++) {
      await page.evaluate(i => window.__teclado(i), await estado());
      const r = await page.evaluate(() => document.querySelector('.mueble-pie').getBoundingClientRect().toJSON());
      const { width: w, height: h } = op.viewport;
      await page.evaluate(([dx, dy]) => document.getElementById('viewportOuter').dispatchEvent(
        new WheelEvent('wheel', { deltaX: dx, deltaY: dy, bubbles: true, cancelable: true })), [r.x + r.width * .5 - w / 2, r.y + r.height * fy - h / 2]);
      await page.waitForTimeout(150);
      if (await page.evaluate(() => window.__synthNavState.scale) >= tope) { if (++llego > 4) break; continue; }
      await page.mouse.move(w / 2, h / 2);
      await page.keyboard.down('Control'); await page.mouse.wheel(0, -100); await page.keyboard.up('Control');
      await page.waitForTimeout(450);
    }
    await page.waitForTimeout(1200);
  };
  if (toca('abrir')) await foto('abrir');
  await alejar();
  if (toca('entero')) await foto('entero');
  if (toca('aplanado')) {
    // Todo el mueble a la vez, de la perspectiva a plano: la inclinación de Ajustes, paso a paso
    const n = nombre === 'movil' ? 0 : 20;
    for (let i = 0; i <= n && n; i++) {
      const x = i / n, e = x * x * (3 - 2 * x), g = Math.round(67 * (1 - e) * 10) / 10;
      await page.evaluate(async g => {
        const m = await import(new URL('./assets/js/utils/muebleState.js', location.href));
        m.setInclinacionPupitre(g);
      }, g);
      await page.waitForTimeout(500);
      await alejar();   // al aplanarse crece hacia abajo: que siga cabiendo entero
      await foto(`aplanado-${String(i).padStart(2, '0')}`);
    }
    await page.evaluate(async () => (await import(new URL('./assets/js/utils/muebleState.js', location.href))).setInclinacionPupitre(67));
    await page.waitForTimeout(700);
  }
  if (toca('bajar')) { await acercar(nombre === 'movil' ? .2 : .4, .4); await foto('bajar'); await alejar(); }
  if (toca('plano')) { await acercar(nombre === 'movil' ? .24 : .5, .42); await foto('plano'); await alejar(); }
  if (toca('cerca')) { await acercar(nombre === 'movil' ? .42 : .86, .34); await foto('cerca'); }
  await ctx.close();
}
await navegador.close();
await s.cerrar();
