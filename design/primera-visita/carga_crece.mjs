// ¿Crece poco a poco lo que se ve en la pantalla de carga? Graba la carga y cuenta cuánto dibujo encendido hay en cada
// fotograma, solo en los paneles: el punto que corre por la línea de debajo se mueve siempre, y engaña.
//   node design/primera-visita/carga_crece.mjs <carpeta de salida> [docs | https://…] [frenos: 1,2.5,4]
// VISITA=primera|segunda (sin ella, las dos); TUMBADO=1; QUIETA=1, con «reducir movimiento».
// Solo Chromium: el freno y la grabación son suyos. El freno solo frena el hilo de la página, no los workers.
import fs from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright';
import { servir } from './servidor.mjs';

const [salida, que = 'docs', frenos = '1,2.5,4'] = process.argv.slice(2);
if (!salida) throw new Error('Falta la carpeta de salida');
const { VISITA, TUMBADO, QUIETA } = process.env;
const INSTANTES = [300, 600, 900, 1200, 1600, 2000, 2500, 3000, 3500, 4000, 5000, 6000, 8000, 10000];
/** Lo que se pide: que empiece antes de esto, y que no se pare más que esto otro (ms). */
const EMPIEZA = 1000;
const PARON = 500;
/** Lo que ha de cambiar para decir que ha crecido: la parte de los puntos del dibujo. */
const CAMBIO = 0.0004;

const servidor = /^https?:/.test(que) ? null : await servir(que);
const url = servidor?.url ?? que;
const viewport = TUMBADO ? { width: 764, height: 324 } : { width: 390, height: 780 };

/** Lo encendido de cada fotograma, dentro de la caja: se mira en otra página, con la carga ya acabada. */
async function contar(ctx, fotos, caja) {
  const p = await ctx.newPage();
  await p.goto('about:blank');
  const luces = [];
  for (const [, datos] of fotos) {
    luces.push(await p.evaluate(async ({ datos, caja, ancho }) => {
      const img = new Image();
      img.src = `data:image/jpeg;base64,${datos}`;
      await img.decode();
      const c = Object.assign(document.createElement('canvas'), { width: img.width, height: img.height });
      const x = c.getContext('2d', { willReadFrequently: true });
      x.drawImage(img, 0, 0);
      const k = img.width / ancho;
      const { data } = x.getImageData(caja.x * k, caja.y * k, caja.w * k, caja.h * k);
      // Cada franja por su lado, que lo que se apaga en un panel no tape lo que crece en otro
      let suma = 0;
      for (let i = 0; i < data.length; i += 4) suma += Math.max(data[i], data[i + 1], data[i + 2]) / 255;
      return suma / (data.length / 4);
    }, { datos, caja, ancho: viewport.width }));
  }
  await p.close();
  return luces;
}

async function cargar(ctx, freno, nombre) {
  const p = await ctx.newPage();
  const errores = [];
  p.on('pageerror', e => errores.push(e.message));
  const c = await ctx.newCDPSession(p);
  await c.send('Emulation.setCPUThrottlingRate', { rate: freno });
  const fotos = [];
  c.on('Page.screencastFrame', f => {
    fotos.push([f.metadata.timestamp * 1000, f.data]);
    c.send('Page.screencastFrameAck', { sessionId: f.sessionId }).catch(() => {});
  });
  await p.addInitScript(() => {
    const mirar = () => {
      const d = document.querySelector('.splash__dibujo')?.getBoundingClientRect();
      const b = document.querySelector('.splash__texto')?.getBoundingClientRect();
      if (!(d?.width > 0)) return requestAnimationFrame(mirar);
      const x = Math.max(0, d.left);
      window.__caja = { x, y: Math.max(0, d.top), w: Math.min(innerWidth, d.right) - x, h: Math.min(b.top, d.bottom) - Math.max(0, d.top) };
    };
    requestAnimationFrame(mirar);
  });
  await c.send('Page.startScreencast', { format: 'jpeg', quality: 80 });
  await p.goto(url, { waitUntil: 'commit' });
  await p.waitForFunction(() => window.synthEscenaLista, null, { timeout: 180000, polling: 100 });
  const { fin, motivo, origen, caja } = await p.evaluate(() => ({
    fin: performance.now(), motivo: window.synthEscenaLista, origen: performance.timeOrigin, caja: window.__caja
  }));
  await c.send('Page.stopScreencast');
  await p.waitForTimeout(freno > 1 ? 4000 : 2000); // que el service worker acabe de guardar
  await p.close();

  const suyas = fotos.map(([t, d]) => [t - origen, d]).filter(([t]) => t > 0 && t < fin - 300);
  const luces = await contar(ctx, suyas, caja);
  // Cada vez que cambia algo en los paneles
  const cambios = [];
  let ultima = luces[0];
  luces.forEach((luz, i) => { if (Math.abs(luz - ultima) > CAMBIO) { cambios.push(suyas[i][0]); ultima = luz; } });
  let paron = 0;
  let en = 0;
  cambios.forEach((t, i) => { if (i && t - cambios[i - 1] > paron) { paron = t - cambios[i - 1]; en = cambios[i - 1]; } });
  const bien = cambios[0] < EMPIEZA && paron < PARON;
  console.log(`${bien ? 'bien' : 'MAL '} ${nombre}: ${motivo} a los ${Math.round(fin)} ms; crece desde los ${Math.round(cambios[0])}; mayor parón, ${Math.round(paron)} en ${Math.round(en)}; ${suyas.length} fotogramas${errores.length ? `; ERRORES: ${errores[0]}` : ''}`);
  const tira = INSTANTES.filter(t => t < fin).map(t => {
    const i = suyas.findLastIndex(([cuando]) => cuando <= t);
    return i < 0 ? null : [t, luces[i], suyas[i][1]];
  }).filter(Boolean);
  console.log('   ', tira.map(([t, luz]) => `${t}:${(luz * 1000).toFixed(1)}`).join('  '));
  await fs.mkdir(path.join(salida, nombre), { recursive: true });
  for (const [t, , datos] of tira) await fs.writeFile(path.join(salida, nombre, `${String(t).padStart(5, '0')}.jpg`), Buffer.from(datos, 'base64'));
  return bien;
}

let todo = true;
for (const freno of frenos.split(',').map(Number)) {
  const nav = await chromium.launch();
  const ctx = await nav.newContext({ viewport, isMobile: true, hasTouch: true, locale: 'es-ES', reducedMotion: QUIETA ? 'reduce' : 'no-preference' });
  for (const visita of ['primera', 'segunda']) {
    const bien = await cargar(ctx, freno, `x${freno}-${visita}`);
    if (!VISITA || VISITA === visita) todo &&= bien;
  }
  await nav.close();
}
await servidor?.cerrar();
process.exitCode = todo || QUIETA ? 0 : 1;
