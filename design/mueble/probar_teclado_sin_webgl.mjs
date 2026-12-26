#!/usr/bin/env node
// El teclado bajo la mesa, con y sin WebGL: que esté en el mismo sitio y se parezca, que las teclas bajen, y que al
// acercarlo y al volver haya siempre uno y solo uno. Deja las capturas de los dos y su diferencia media.
//
// Uso:  [NAVEGADOR=chromium|firefox|webkit] [WEBKIT=…/pw_run.sh] [SOLO=pc,movil,pie] node design/mueble/probar_teclado_sin_webgl.mjs <salida> [carpeta: src]
import * as playwright from 'playwright';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { servir } from '../primera-visita/servidor.mjs';

const SALIDA = path.resolve(process.argv[2]);
await mkdir(SALIDA, { recursive: true });
const CUAL = process.env.NAVEGADOR || 'chromium';
const VENTANAS = {
  pc: { viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1 },
  movil: { viewport: { width: 764, height: 324 }, deviceScaleFactor: 2, hasTouch: true },
  pie: { viewport: { width: 390, height: 780 }, deviceScaleFactor: 2, hasTouch: true }
};
let fallos = 0;
const ver = (que, bien, dato = '') => { if (!bien) fallos++; console.log(`  ${bien ? 'bien' : 'MAL '}  ${que}  ${dato}`); };
const s = await servir(process.argv[3] || 'src');
const base = `${s.url.replace(/\/$/, '')}/index.html`;
const navegador = await playwright[CUAL].launch({
  ...(CUAL === 'webkit' && process.env.WEBKIT ? { executablePath: process.env.WEBKIT } : {}),
  ...(CUAL === 'chromium' ? { args: ['--enable-unsafe-swiftshader'] } : {})
});

async function abrir(ventana, sinWebGL) {
  const ctx = await navegador.newContext({ ...ventana, serviceWorkers: 'block' });
  await ctx.addInitScript((sin) => {
    localStorage.clear();
    for (const k of ['encender-al-abrir', 'invitacion-vista']) localStorage.setItem(`synthigme-${k}`, 'true');
    localStorage.setItem('synthigme-telemetry-enabled', 'false');
    localStorage.setItem('synthigme-language', 'es');
    localStorage.setItem('synthigme-modo-trabajo', 'zoom');
    if (!sin) return;
    const antes = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (tipo, ...o) { return /webgl/.test(tipo) ? null : antes.call(this, tipo, ...o); };
  }, sinWebGL);
  const p = await ctx.newPage();
  p.on('pageerror', e => ver('sin errores en la página', false, e.message));
  await p.goto(base);
  await p.waitForFunction(() => document.querySelector('#tecladoEnMueble svg') && window.__synthAnimateToPanel && !document.querySelector('#splash, .splash'), null, { timeout: 90000 }).catch(() => {});
  // Los avisos (en una máquina sin sonido, el de que no hay por dónde sonar) tapan el teclado
  await p.addStyleTag({ content: '[class*="toast"], [id*="toast"] { display: none !important }' });
  await p.waitForTimeout(6000);
  return { p, ctx };
}
const recorte = (p) => p.evaluate(() => {
  const r = document.querySelector('#tecladoEnMueble').getBoundingClientRect();
  const x = Math.max(0, r.x - 10), y = Math.max(0, r.y - 10);
  return { x, y, width: Math.min(innerWidth, r.right + 10) - x, height: Math.min(innerHeight, r.bottom + 10) - y };
});
/** La diferencia media (0 a 255) entre dos capturas; `baja`, los px que la segunda está más abajo. */
const diferencia = async (p, a, b, baja = 0) => p.evaluate(async ([fotos, baja]) => {
  const [d, e] = await Promise.all(fotos.map(async (f, n) => {
    const img = new Image(); img.src = `data:image/png;base64,${f}`; await img.decode();
    const c = Object.assign(document.createElement('canvas'), { width: img.width, height: img.height });
    const cx = c.getContext('2d'); cx.drawImage(img, 0, n ? -baja : 0);
    return cx.getImageData(0, Math.max(0, -baja), c.width, c.height - Math.abs(baja)).data;
  }));
  let suma = 0;
  for (let i = 0; i < d.length; i++) suma += Math.abs(d[i] - (e[i] ?? 0));
  return suma / d.length * 4 / 3;
}, [[a.toString('base64'), b.toString('base64')], baja]);

for (const nombre of (process.env.SOLO || 'pc,movil,pie').split(',')) {
  console.log(`${CUAL} ${nombre}`);
  const fotos = {};
  let clip;
  for (const [cual, sin] of [['con', false], ['sin', true]]) {
    const { p, ctx } = await abrir(VENTANAS[nombre], sin);
    const estado = await p.evaluate(() => ({ hibrida: !!window.__synthVistaHibrida?.activa(), lienzo: !document.querySelector('.mueble-teclado-lienzo').classList.contains('escondido') }));
    ver(`${cual} WebGL: lo pinta quien debe`, estado.hibrida !== sin && estado.lienzo === sin, JSON.stringify(estado));
    clip ??= await recorte(p);
    await p.screenshot({ path: `${SALIDA}/${CUAL}-${nombre}-${cual}.png` });
    fotos[cual] = await p.screenshot({ clip });
    if (sin) {
      const dif = await diferencia(p, fotos.con, fotos.sin);
      // Con el hueco vacío daba de 45 a 72; Chromium da unos 4 y Firefox unos 10: reparte de otra manera las filas (menos de un píxel)
      ver('se parece al de WebGL (diferencia media, de 255)', dif < 12, dif.toFixed(2));
      const tecla = await p.evaluate(async () => {
        const c = document.querySelector('.mueble-teclado-lienzo');
        const foto = () => c.toDataURL();
        const espera = () => new Promise(r => setTimeout(r, 100));
        const antes = foto();
        const k = document.getElementById('lower-C4');
        k.classList.add('key-pressed'); await espera();
        const baja = foto() !== antes;
        k.classList.remove('key-pressed'); await espera();
        const sube = foto() === antes;
        // Lo que cuesta pintarlo: la tecla cambia, el observador lo pinta, y se lee un píxel para que acabe de verdad
        const t = performance.now();
        for (let i = 0; i < 20; i++) { k.classList.toggle('key-pressed'); await null; await null; c.getContext('2d').getImageData(0, 0, 1, 1); }
        return { baja, sube, ms: Math.round((performance.now() - t) / 2) / 10, lienzo: `${c.width}x${c.height}` };
      });
      ver('la tecla baja y sube', tecla.baja && tecla.sube, JSON.stringify(tecla));
      const viaje = (adonde) => p.evaluate(([a, acaba]) => new Promise((fin) => {
        const c = document.querySelector('.mueble-teclado-lienzo');
        const caja = document.querySelector('#tecladoEnMueble');
        const r = { fotogramas: 0, dos: 0, ninguno: 0, peor: 0 };
        let antes = performance.now();
        const t0 = antes;
        window.__synthAnimateToPanel(a);
        const paso = () => {
          const ahora = performance.now();
          r.peor = Math.max(r.peor, Math.round(ahora - antes)); antes = ahora; r.fotogramas++;
          const [enLienzo, enSvg] = [!c.classList.contains('escondido'), !caja.classList.contains('en-volumen')];
          if (enLienzo && enSvg) r.dos++;
          if (!enLienzo && !enSvg) r.ninguno++;
          // WebKit sin tarjeta gráfica va a un fotograma por segundo: se le espera
          if (ahora - t0 < 3000 || (enSvg !== (acaba === 'svg') && ahora - t0 < 20000)) requestAnimationFrame(paso); else fin({ ...r, acaba: enSvg ? 'svg' : 'lienzo' });
        };
        requestAnimationFrame(paso);
      }), [adonde, adonde ? 'svg' : 'lienzo']);
      for (const [que, adonde, acaba] of [['acercarlo', 'tecladoEnMueble', 'svg'], ['volver', null, 'lienzo']]) {
        const r = await viaje(adonde);
        ver(`${que}: siempre uno y solo uno`, r.dos === 0 && r.ninguno === 0 && r.acaba === acaba, JSON.stringify(r));
        if (acaba === 'svg') await p.screenshot({ path: `${SALIDA}/${CUAL}-${nombre}-cerca.png` });
      }
      // Que acabe del todo: en WebKit, a los tres segundos aún va por medio viaje
      await p.waitForTimeout(CUAL === 'webkit' ? 8000 : 1000);
      // En su caja de ahora: en WebKit, de pie, la vista entera vuelve 1,5 px más abajo (TODO.md), y no es del teclado
      const ahora = await recorte(p);
      const queda = await diferencia(p, fotos.sin, await p.screenshot({ clip }), Math.round((ahora.y - clip.y) * VENTANAS[nombre].deviceScaleFactor));
      ver('a la vuelta, igual que antes', queda < 4, `${queda.toFixed(2)}, la vista a ${(ahora.y - clip.y).toFixed(1)} px`);
    }
    await ctx.close();
  }
}
await navegador.close();
await s.cerrar?.();
console.log(fallos ? `${fallos} MAL` : 'Todo bien');
process.exit(fallos ? 1 : 0);
