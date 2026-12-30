#!/usr/bin/env node
// Al encender una perilla con un toque, ¿se queda negro el resto de su panel? Se toca en varios momentos tras
// acercarse y se cuenta cuánto de lo que se veía del panel, fuera del recuadro del mando, pasa a negro.
// Los momentos: ms desde que se pide el zoom; `telon`, en cuanto sale; `piezas`, con el telón aún puesto y el
// mueble en HTML ya enseñado (lo último antes de quitarlo); `quieta`, con todo acabado hace rato; y `volver`,
// igual, tras esconder la página y enseñarla. En cada momento, dos perillas seguidas, tocando fuera entre medias.
// Uso: [WEB=../../src] [MODO=quality|performance] [PANELES=panel-1,panel-3] [MOMENTOS=telon,piezas,quieta,900]
//      [FRENO=4] [FOTOS=<carpeta>] [NAVEGADOR=…] node design/zoom-general/probar_negro.mjs
import { abrir } from '../tutoriales/servir.mjs';

const { WEB = '../../src', MODO = 'quality', PANELES = 'panel-1,panel-3,panel-4', MOMENTOS = 'telon,piezas,quieta,volver,700,1100,1500,1900,2500', FRENO = '4', FOTOS = '', NAVEGADOR = 'chromium' } = process.env;
const chromium = NAVEGADOR === 'chromium';
const { page, ctx, errores, espera, parada, cerrar } = await abrir({ web: WEB, tactil: NAVEGADOR !== 'firefox', ancho: 1280, alto: 800, dpr: 2,
  almacen: { 'synthigme-efectos-forzados': MODO },
  args: chromium ? ['--ignore-gpu-blocklist', '--enable-gpu-rasterization', '--use-gl=angle', '--use-angle=swiftshader',
    '--enable-unsafe-swiftshader', '--disable-software-compositing-fallback'] : [] });
await page.evaluate(() => document.querySelectorAll('.toast, .orientation-hint').forEach(e => e.remove()));
const aparte = await ctx.newPage();                      // para mirar las fotos sin tocar la página
await page.bringToFront();
const cdp = chromium ? await ctx.newCDPSession(page) : null;
if (cdp) await cdp.send('Emulation.setCPUThrottlingRate', { rate: Number(FRENO) });
/** Un toque corto. Donde no hay protocolo para el dedo, los sucesos, a mano: el resto de la página no nota la diferencia. */
async function tocar({ x, y }) {
  if (cdp) {
    const baja = cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y, id: 0 }] });
    await espera(60);
    await Promise.all([baja, cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })]);
    return;
  }
  await page.evaluate(async ({ x, y }) => {
    const manda = (que) => {
      const o = { bubbles: true, cancelable: true, composed: true, pointerId: 7, pointerType: 'touch', isPrimary: true, clientX: x, clientY: y, button: 0, buttons: que === 'pointerdown' ? 1 : 0 };
      document.elementFromPoint(x, y)?.dispatchEvent(new PointerEvent(que, o));
    };
    manda('pointerdown');
    await new Promise(r => setTimeout(r, 60));
    manda('pointerup');
  }, { x, y });
}
const estado = () => page.evaluate(() => {
  const e = window.__synthVistaHibrida.estado();
  const mueble = !document.getElementById('viewportInner').classList.contains('solo-lienzo');
  return `${e.telon ? 'telón' : 'sin telón'}${e.apartado ? ' apartado' : ''}, mueble en HTML ${mueble ? 'a la vista' : 'escondido'}, por pintar ${e.porPintar.length}, trozo ${e.alToque.length}`;
});
const foto = async (nombre) => (await page.screenshot({ scale: 'css', ...FOTOS && nombre ? { path: `${FOTOS}/${nombre}.png` } : {} })).toString('base64');
/** De lo que se veía del panel en `antes`, fuera de un cuadrado alrededor de `q`: qué parte está negra en `luego`. */
const negro = (antes, luego, caja, q) => aparte.evaluate(async ([a, b, c, q]) => {
  const leer = async (s) => {
    const i = new Image(); i.src = `data:image/png;base64,${s}`; await i.decode();
    const l = document.createElement('canvas'); l.width = i.width; l.height = i.height;
    const x = l.getContext('2d'); x.drawImage(i, 0, 0);
    return x.getImageData(0, 0, i.width, i.height);
  };
  const [A, B] = [await leer(a), await leer(b)];
  const luz = (d, i) => (d.data[i] + d.data[i + 1] + d.data[i + 2]) / 3;
  let [veia, negra] = [0, 0];
  for (let y = Math.max(50, c.y | 0); y < Math.min(A.height, c.y + c.h); y += 2) for (let x = Math.max(0, c.x | 0); x < Math.min(A.width, c.x + c.w); x += 2) {
    if (Math.abs(x - q.x) < 90 && Math.abs(y - q.y) < 90) continue;
    const i = (y * A.width + x) * 4;
    if (luz(A, i) < 70) continue;
    veia++;
    if (luz(B, i) < 40) negra++;
  }
  return Math.round(100 * negra / Math.max(1, veia));
}, [antes, luego, caja, q]);

let mal = 0;
for (const id of PANELES.split(',')) {
  const ir = (a) => page.evaluate((a) => { window.__synthAnimateToPanel(a, 300); }, a);
  let ancho = 0;
  for (let i = 0; i < 4 && ancho < 600; i++) {
    await ir(id); await espera(4000); await parada(); await espera(1500);
    ancho = await page.evaluate((id) => document.getElementById(id).getBoundingClientRect().width, id);
    console.log(`${id}: zoom ${i + 1}, ${Math.round(ancho)} px de ancho`);
  }
  if (ancho < 600) { console.log(`MAL ${id}: no se ha acercado`); mal++; continue; }
  const { caja, perillas } = await page.evaluate((id) => {
    const r = document.getElementById(id).getBoundingClientRect();
    const p = [...document.querySelectorAll(`#${id} .knob:has(> .knob-inner)`)].map(e => e.getBoundingClientRect())
      .map(k => ({ x: k.left + k.width / 2, y: k.top + k.height / 2 })).filter(k => k.x > 150 && k.x < 1130 && k.y > 120 && k.y < 680);
    return { caja: { x: r.left, y: r.top, w: r.width, h: r.height }, perillas: [p[Math.floor(p.length / 3)], p[Math.floor(p.length * 2 / 3)]] };
  }, id);
  if (!perillas[0]) { console.log(`${id}: sin perillas a la vista`); continue; }
  // La primera foto ha salido alguna vez con la vista general: vale cuando dos seguidas dicen lo mismo
  let antes, reposo = 100;
  for (let i = 0; i < 4 && reposo > 1; i++) {
    antes = await foto(`${MODO}-${id}-antes`);
    await espera(1000);
    reposo = await negro(antes, await foto(''), caja, perillas[0]);
  }
  console.log(`      en reposo, sin tocar nada: ${reposo} % negro`);
  for (const momento of MOMENTOS.split(',')) {
    if (momento !== 'quieta' && momento !== 'volver') {
      await ir(null); await espera(3000); await parada(); await espera(500);
      await page.evaluate(([id, momento]) => new Promise((si) => {
        const t = performance.now();
        window.__synthAnimateToPanel(id, 300);
        const inner = document.getElementById('viewportInner');
        (function mirar() {
          const pasado = performance.now() - t;
          const { telon } = window.__synthVistaHibrida.estado();
          const ya = momento === 'telon' ? telon : momento === 'piezas' ? telon && !inner.classList.contains('solo-lienzo') : pasado >= Number(momento);
          if (ya || pasado > 15000) si(); else requestAnimationFrame(mirar);
        })();
      }), [id, momento]);
    } else if (momento === 'volver') { await aparte.bringToFront(); await espera(3000); await page.bringToFront(); await espera(300); }
    for (const [i, q] of perillas.entries()) {
      const como = await estado();
      await tocar(q);
      await espera(500);
      const luego = await estado();
      const encendido = await page.evaluate(() => !!document.querySelector('.brillo-mando, .mando-encendido, .is-armed'));
      const n = negro(antes, await foto(`${MODO}-${id}-${momento}-${i + 1}`), caja, q);
      const sale = await n;
      if (sale > 10) mal++;
      console.log(`${sale > 10 ? 'NEGRO' : 'bien '} ${MODO} ${id} ${momento} perilla ${i + 1}: ${sale} % negro · al tocar: ${como} · luego: ${luego}${encendido ? '' : ' · (no se ha encendido)'}`);
      await tocar({ x: 640, y: 792 });
      await espera(momento === 'quieta' ? 800 : 250);
    }
    await espera(2500);
    console.log(`      después de tocar fuera: ${await negro(antes, await foto(''), caja, perillas[0])} % negro (${await estado()})`);
  }
}
if (errores.length) console.log('Errores:', errores.slice(0, 4));
console.log(mal ? `${mal} veces en negro` : 'Ninguna vez en negro');
await cerrar();
process.exit(mal ? 1 : 0);
