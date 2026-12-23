#!/usr/bin/env node
// El tutorial donde el aro no se coloca con la cuenta del lienzo o la ventana es rara: el modo Ventanas,
// sin vista híbrida y con la ventana de pie (quitando el aviso de que se gire). Mira que en cada paso el centro del aro caiga sobre lo que hay
// que tocar, que la tarjeta no lo tape y que el último botón acabe el tutorial. Sale con 1 si algo no va.
// Uso: node design/tutoriales/otras.mjs <carpeta de capturas>
import { mkdirSync } from 'node:fs';
import { abrir } from './servir.mjs';

const [SALIDA = '/tmp/tutorial'] = process.argv.slice(2);
mkdirSync(SALIDA, { recursive: true });
const CASOS = {
  ventanas: { ancho: 1440, alto: 810, almacen: { 'synthigme-modo-trabajo': 'pip' } },
  'sin-hibrida': { ancho: 1440, alto: 810, busqueda: '&hibrida=0' },
  'de-pie': { ancho: 820, alto: 1180 }
};
let mal = 0;
for (const [caso, { busqueda = '', ...o }] of Object.entries(CASOS)) {
  const { page, espera, parada, errores, cerrar } = await abrir({ ...o, busqueda: `?tutorial=primer-sonido${busqueda}` });
  const comprobar = (que, ok, detalle = '') => { if (!ok) mal++; console.log(`${ok ? 'BIEN' : 'MAL '} ${caso}: ${que} ${detalle}`); };
  const pulsar = (texto) => page.locator('.tutorial-tarjeta button', { hasText: new RegExp(`^${texto}$`) }).click({ timeout: 8000 });
  await page.waitForSelector('.tutorial-tarjeta');
  if (caso === 'de-pie') await page.locator('#portraitBlocker button').click();
  await pulsar('Empezar');
  for (let n = 1; n <= 5; n++) {
    await espera(1500); await parada(); await espera(400);
    await page.screenshot({ path: `${SALIDA}/${caso}-${n}.png` });
    const r = await page.evaluate((paso) => {
      const a = document.querySelector('.tutorial-luz__aro').getBoundingClientRect();
      const [x, y] = [a.x + a.width / 2, a.y + a.height / 2];
      const app = window._synthApp;
      const osc = app._oscillatorUIs['panel3-osc-1'].knobs;
      const canal = app._outputFadersModule.channels[0];
      const debajo = document.elementFromPoint(x, y);
      const tapado = !!debajo?.closest('.tutorial-tarjeta');
      const panel = debajo?.closest('.panel')?.id;
      const caja = (el) => el.getBoundingClientRect();
      const dentro = (el) => { const c = caja(el); return x > c.left && x < c.right && y > c.top && y < c.bottom; };
      let sobre;
      if (paso === 2) {
        const p = app.largeMatrixAudio.getPinElement(24, 36);
        sobre = panel === 'panel-5' && (!p?.isConnected || dentro(p));
      } else {
        const el = [osc[2].rootEl, null, canal.powerSwitch.element ?? canal.powerSwitch.el, canal._sliderWrapEl, osc[6].rootEl][paso - 1];
        sobre = el ? dentro(el) : panel === 'panel-output';
      }
      return { sobre, tapado, panel, x: Math.round(x), y: Math.round(y), w: Math.round(a.width) };
    }, n);
    comprobar(`paso ${n}: el aro está sobre lo suyo y a la vista`, r.sobre && !r.tapado, JSON.stringify(r));
    await pulsar('Hazlo por mí');
    await espera(n === 5 ? 2600 : 1200);
    comprobar(`paso ${n}: hecho`, await page.locator('.tutorial-tarjeta.esta-hecho').count() === 1);
    await pulsar('Siguiente');
  }
  await espera(500);
  await page.screenshot({ path: `${SALIDA}/${caso}-fin.png` });
  await page.locator('.tutorial-tarjeta__boton--principal').click();
  await espera(800);
  comprobar('acaba y se quita', await page.locator('.tutorial-tarjeta, .tutorial-luz').count() === 0);
  const suyos = errores.filter(e => !/404|ServiceWorker/i.test(e));
  comprobar('sin errores en la consola', !suyos.length, suyos.slice(0, 3).join(' | '));
  await cerrar();
}
console.log(mal ? `\n${mal} mal` : '\ntodo bien');
process.exit(mal ? 1 : 0);
