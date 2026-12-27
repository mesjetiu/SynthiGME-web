#!/usr/bin/env node
// Un tutorial de micrófono, sin micrófono: el aviso sale, el botón vuelve a pedirlo, se puede seguir, y si llega, se conecta y el
// aviso se va. El micrófono es imitado, así que vale en cualquier navegador, con src/ o con lo compilado. Sale con 1 si algo no va.
// Uso: node design/tutoriales/sin_microfono.mjs <carpeta> [pc|movil|pie] [tutorial]   (WEB=../../docs; NAVEGADOR y WEBKIT, como en servir.mjs)
import { mkdirSync } from 'node:fs';
import { abrir } from './servir.mjs';

const [SALIDA = '/tmp/sin-microfono', QUE = 'pc', id = 'tu-voz-en-el-synthi'] = process.argv.slice(2);
mkdirSync(SALIDA, { recursive: true });
const TAMANO = { pc: { ancho: 1440, alto: 810 }, movil: { ancho: 764, alto: 324, tactil: true }, pie: { ancho: 390, alto: 780, tactil: true } }[QUE];
let mal = 0;
const comprobar = (que, ok, detalle = '') => { if (!ok) mal++; console.log(`${ok ? 'BIEN' : 'MAL '} ${que} ${detalle}`); };

for (const [falla, primero, luego, otra] of [
  ['NotAllowedError', /No hay permiso/, /Sigue sin haber permiso/, 'Pedirlo otra vez'],
  ['NotFoundError', /No encuentro ningún micrófono/, /Sigo sin encontrar/, 'Buscarlo otra vez']
]) {
  console.log(`\n— ${falla}`);
  const { page, espera, cerrar } = await abrir({
    ...TAMANO, ...(process.env.WEB && { web: process.env.WEB }), busqueda: '?tutorial',
    antes: `window.__falla = '${falla}'; window.__pedidos = 0;
      const md = navigator.mediaDevices ?? {};
      if (!navigator.mediaDevices) Object.defineProperty(navigator, 'mediaDevices', { value: md });
      md.enumerateDevices ??= async () => [];
      md.getUserMedia = async () => {
        window.__pedidos++;
        if (window.__falla) throw new DOMException('imitado', window.__falla);
        const c = new AudioContext(), o = c.createOscillator(), d = c.createMediaStreamDestination();
        o.connect(d); o.start();
        return d.stream;
      };`
  });
  const boton = (texto) => page.locator('.tutorial-tarjeta button', { hasText: new RegExp(`^${texto}$`) });
  // Sin tocar de verdad: lo que se prueba es lo que contesta, no el dedo
  const pulsar = async (texto) => { await boton(texto).waitFor({ timeout: 60000 }); await boton(texto).evaluate(b => b.click()); };
  const siguiente = () => page.waitForFunction(() => [...document.querySelectorAll('.tutorial-tarjeta button')].some(b => b.textContent === 'Siguiente' && !b.disabled), null, { timeout: 60000 });
  const tarjeta = () => page.locator('.tutorial-tarjeta').innerText();
  const foto = (que) => page.screenshot({ path: `${SALIDA}/${QUE}-${falla}-${que}.png` });
  await page.waitForSelector('.es-menu [data-tutorial]', { timeout: 120000 });
  await page.evaluate(q => document.querySelector(`.es-menu [data-tutorial="${q}"]`).click(), id);
  await espera(600);
  comprobar('la portada no se queja aún', !primero.test(await tarjeta()));
  await pulsar('Empezar');
  await espera(1500);
  await pulsar('Hazlo por mí');
  await siguiente();
  await espera(1000);
  comprobar('avisa', primero.test(await tarjeta()));
  comprobar('y no cuenta que se oye la voz', /no lo puedes oír sin micrófono/.test(await tarjeta()));
  comprobar('y tiene su botón', await boton(otra).count() === 1);
  await foto('aviso');
  const antes = await page.evaluate(() => window.__pedidos);
  await pulsar(otra);
  await espera(1500);
  comprobar('el botón vuelve a pedirlo', await page.evaluate(() => window.__pedidos) > antes, await page.evaluate(() => window.__pedidos));
  comprobar('y si sigue sin haber, se dice', luego.test(await tarjeta()));
  await foto('sigue');
  await pulsar('Siguiente');
  await espera(1500);
  comprobar('deja seguir', /Paso 2 de/.test(await tarjeta()) && await boton(otra).count() === 1);
  await page.evaluate(() => { window.__falla = null; });
  await pulsar(otra);
  await espera(2500);
  comprobar('si llega, se conecta', await page.evaluate(() => !!window._synthApp._systemAudioConnected));
  comprobar('y el aviso se va', await boton(otra).count() === 0 && !luego.test(await tarjeta()));
  await foto('llega');
  await cerrar();
}
console.log(mal ? `\n${mal} mal` : '\ntodo bien');
process.exit(mal ? 1 : 0);
