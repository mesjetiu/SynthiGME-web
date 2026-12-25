#!/usr/bin/env node
// Capturas y vídeo del teclado en la web de verdad, para enseñarlo: entero, al abrir, acercándose (fotograma a
// fotograma: aquí el lienzo lo pinta la CPU y grabado a su ritmo iría a saltos), de cerca y en su ventana.
//
// Uso:  node design/mueble/retratar_teclado.mjs <carpeta de la web> <salida>
import { chromium } from 'playwright';
import { mkdir, rm } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { servir } from '../primera-visita/servidor.mjs';

const SALIDA = path.resolve(process.argv[3]);
const CUADROS = path.join(SALIDA, 'cuadros');
await mkdir(CUADROS, { recursive: true });
const s = await servir(process.argv[2]);
const navegador = await chromium.launch();
const VENTANAS = [
  { nombre: 'ordenador', viewport: { width: 1600, height: 900 }, deviceScaleFactor: 2 },
  { nombre: 'movil', viewport: { width: 764, height: 324 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true }
];
const PASOS = 72;

for (const { nombre, ...op } of VENTANAS) {
  const ctx = await navegador.newContext({ ...op, locale: 'es-ES', serviceWorkers: 'block' });
  await ctx.addInitScript(() => { localStorage.setItem('synthigme-telemetry-enabled', 'false'); localStorage.setItem('synthigme-encender-al-abrir', 'true'); localStorage.setItem('synthigme-invitacion-vista', 'true'); });
  const p = await ctx.newPage();
  await p.goto(s.url);
  await p.waitForFunction(() => !document.querySelector('.splash') && document.querySelector('#tecladoEnMueble svg'), null, { timeout: 90000 });
  await p.waitForTimeout(2500);
  const foto = (n) => p.screenshot({ path: path.join(SALIDA, `${nombre}-${n}.jpg`), type: 'jpeg', quality: 88 });
  const rueda = (deltaY, x, y) => p.evaluate(([d, cx, cy]) => document.getElementById('viewportOuter').dispatchEvent(
    new WheelEvent('wheel', { deltaY: d, ctrlKey: true, bubbles: true, cancelable: true, clientX: cx, clientY: cy })), [deltaY, x, y]);
  const caja = (sel) => p.evaluate((q) => { const r = document.querySelector(q).getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; }, sel);
  const { width: w, height: h } = op.viewport;
  await foto('1-al-abrir');
  for (let i = 0; i < 12; i++) await rueda(400, w / 2, h / 2);
  await p.waitForTimeout(2500);
  await foto('2-entero');
  // Un toque, y mientras se acerca
  const lejos = await caja('#tecladoEnMueble');
  const [x, y] = [lejos.x + lejos.w / 2, lejos.y + lejos.h * .7];
  if (nombre === 'ordenador') {
    const tope = await p.evaluate(() => window.__synthNavState.scale);
    let n = 0;
    for (; n < PASOS * 4; n++) {
      await p.screenshot({ path: path.join(CUADROS, `${String(n).padStart(3, '0')}.jpg`), type: 'jpeg', quality: 85, scale: 'css' });
      if ((await caja('#tecladoEnMueble')).w > w * .8) break;
      await rueda(-12, x, y);
      await p.waitForTimeout(60);
    }
    console.log(`${n} cuadros, escala ${tope} → ${await p.evaluate(() => window.__synthNavState.scale)}`);
    for (let i = 0; i < 12; i++) await rueda(400, w / 2, h / 2);
    await p.waitForTimeout(2500);
  }
  const otra = await caja('#tecladoEnMueble');
  const donde = [otra.x + otra.w / 2, otra.y + otra.h * .7];
  await (op.hasTouch ? p.touchscreen.tap(...donde) : p.mouse.click(...donde));
  await p.waitForTimeout(3500);
  await foto('3-de-cerca');
  await ctx.close();
}
await navegador.close();
await s.cerrar();
execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', '24', '-i', path.join(CUADROS, '%03d.jpg'), '-vf', 'scale=-2:720,tpad=start_mode=clone:start_duration=1:stop_mode=clone:stop_duration=1.5',
  '-c:v', 'libx264', '-crf', '27', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', path.join(SALIDA, 'al-acercarse.mp4')]);
await rm(CUADROS, { recursive: true });
