#!/usr/bin/env node
// Lo que no es un mando, tocado de verdad con el ratón o el dedo en los tutoriales de los teclados: ir al teclado con un
// doble clic, teclas flojas y fuertes donde brilla, el pulsador de una envolvente, ligar y la palanca. Sale con 1 si algo no va.
// Uso: node design/tutoriales/tocar_teclados.mjs <carpeta> [pc|movil|pie|ventanas] [web compilada]
import { conManos } from './manos.mjs';

const [SALIDA = '/tmp/tocar', QUE = 'pc', web] = process.argv.slice(2);
const { page, espera, pie, movil, ventanas, comprobar, foto, llegar, pulsar, aro, tocar, doble, pide, hecho, acercarse, retenida, empezar, siguiente, hazlo, acabar } = await conManos(QUE, SALIDA, web);

await empezar('teclado-altura');
if (!ventanas) {
  comprobar('de lejos no está hecho', !await hecho() && await pide());
  const a = await aro();
  await doble(a.cx, a.cy);
  await llegar();
}
await foto('ir');
comprobar('ir al teclado con un doble toque', await hecho());
await siguiente();
await acercarse();
let a = await aro();
// Lo que no tapa la tarjeta, que de pie va abajo
const tarjeta = await page.locator('.tutorial-tarjeta').boundingBox();
const izquierda = Math.max(a.x, pie ? 0 : tarjeta.x + tarjeta.width);
const derecha = Math.min(a.x + a.width, pie ? 390 : movil ? 764 : 1440);
await tocar(izquierda + (derecha - izquierda) * 0.4, a.y + a.height * 0.85);
comprobar('con una tecla no basta', !await hecho(), await retenida());
await tocar(izquierda + (derecha - izquierda) * 0.7, a.y + a.height * 0.85);
await foto('nada');
comprobar('dos teclas tocadas', await hecho(), await retenida());

await empezar('teclado-pulsacion');
await acercarse();
a = await aro();
await foto('floja');
await tocar(a.cx, a.cy);
let v = await retenida();
comprobar('donde brilla para floja, suena floja', +v.split('/')[1] <= 50 && !await hecho(), v);
// Que el aro llegue a su sitio nuevo
await espera(1200);
a = await aro();
await foto('fuerte');
await tocar(a.cx, a.cy);
v = await retenida();
comprobar('y donde brilla para fuerte, fuerte', +v.split('/')[1] >= 85 && await hecho(), v);

await empezar('teclado-disparo');
await acercarse();
a = await aro();
await foto('gate');
await tocar(a.cx, a.cy, 300);
comprobar('un toque al pulsador no basta', !await hecho());
await tocar(a.cx, a.cy, 300);
comprobar('dos, sí', await hecho());

await empezar('teclado-ligar');
await acercarse();
a = await aro();
const [izq, der] = [Math.max(a.x, izquierda), Math.min(a.x + a.width, derecha)];
for (let i = 0; i < 4; i++) {
  if (i === 3) comprobar('tres teclas ligadas aún no', !await hecho());
  await tocar(izq + (der - izq) * (0.2 + i * 0.18), a.y + a.height * 0.85);
  if (process.env.VER) console.log(await retenida());
}
await foto('ligar');
comprobar('cuatro teclas ligadas', await hecho());
await siguiente();
await acercarse();
a = await aro();
await foto('palanca');
await tocar(a.cx, a.cy, 60);
if (movil && !await hecho()) await tocar(a.cx, a.cy, 60);
comprobar('la palanca', await hecho());
await pulsar('Salir');
await espera(1000);
comprobar('al salir no queda ninguna tecla bajada', await page.evaluate(async () => !(await import('./assets/js/core/teclasDeAqui.js')).teclasBajadas().length));
comprobar('y el teclado vuelve a soltarse solo', await page.evaluate(async () => (await import('./assets/js/ui/keyboardWindow.js')).modoDeToque() === 'normal'));

await empezar('dos-teclados');
for (let i = 0; i < 4; i++) { await hazlo(); await siguiente(); }
await acercarse();
a = await aro();
const [i2, d2] = [Math.max(a.x, izquierda), Math.min(a.x + a.width, derecha)];
// Primero, sin nada bajado abajo: no cuenta
await tocar(i2 + (d2 - i2) * 0.4, a.y + a.height * 0.85);
const abajo = await page.evaluate(async () => (await import('./assets/js/core/teclasDeAqui.js')).teclasBajadas().filter(k => k.includes('lower')).length);
await foto('juntos-antes');
const alto = a.height;
await tocar(i2 + (d2 - i2) * 0.4, Math.min(a.y + alto * 1.9, (pie ? 780 : movil ? 324 : 810) - 6));
const abajo2 = await page.evaluate(async () => (await import('./assets/js/core/teclasDeAqui.js')).teclasBajadas().filter(k => k.includes('lower')).length);
for (const p of [0.5, 0.6, 0.72]) await tocar(i2 + (d2 - i2) * p, a.y + a.height * 0.85);
await foto('juntos');
comprobar('una tecla abajo y tres arriba', abajo === 0 && abajo2 === 1 && await hecho(), `${abajo} ${abajo2}`);

await acabar();
