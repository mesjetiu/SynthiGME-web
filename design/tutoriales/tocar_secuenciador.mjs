#!/usr/bin/env node
// Los tutoriales del secuenciador, tocados de verdad con el ratón o el dedo, sin «Hazlo por mí»: sus palancas, sus
// botones, el joystick mientras graba, y escribir nota a nota con la tecla y el botón que brillan. Sale con 1 si algo no va.
// Uso: node design/tutoriales/tocar_secuenciador.mjs <carpeta> [pc|movil|pie|ventanas] [web compilada]
import { conManos } from './manos.mjs';

const [SALIDA = '/tmp/tocar', QUE = 'pc', web] = process.argv.slice(2);
const { page, espera, movil, comprobar, foto, dedo, pulsar, aro, tocar, hecho, titulo, acercarse, empezar, siguiente, hazlo, acabar } = await conManos(QUE, SALIDA, web);

const marcha = () => page.evaluate(() => window._synthApp._sequencerModule.marcha);
const grabado = () => page.evaluate(() => window._synthApp._sequencerModule.getMemoria().length);
/** Toca el centro de lo que brilla; un mando, con el dedo, se enciende con el primer toque. */
const brilla = async (ms = 60) => {
  await acercarse();
  const a = await aro();
  await tocar(a.cx, a.cy, ms);
  await espera(300);
  return a;
};
const palanca = async () => {
  await brilla();
  if (movil && !await page.evaluate(() => window._synthApp._sequencerModule.graba)) await brilla();
  await espera(300);
};

await empezar('grabadora-de-gestos');
await siguiente();
await palanca();
await foto('sec-palanca');
comprobar('la palanca, con un toque donde brilla', await hecho());
await siguiente();
await brilla();
comprobar('Run Forward lo arranca, y la luz pasa al joystick', (await marcha()).transporte === 1 && /2 de 3/.test(await titulo()), await titulo());
await espera(1200);
await acercarse();
let a = await aro();
await foto('sec-joystick');
// Arriba y abajo, despacio, como dice el texto
const alto = a.height * 0.4;
if (movil) {
  // El primer toque lo enciende
  await tocar(a.cx, a.cy, 60);
  await dedo('touchStart', [a.cx, a.cy]);
  for (let i = 1; i <= 60; i++) { await dedo('touchMove', [a.cx, a.cy - alto * Math.sin(Math.PI * i / 60)]); await espera(40); }
  await dedo('touchEnd');
} else {
  await page.mouse.move(a.cx, a.cy); await page.mouse.down();
  for (let i = 1; i <= 60; i++) { await page.mouse.move(a.cx, a.cy - alto * Math.sin(Math.PI * i / 60)); await espera(40); }
  await page.mouse.up();
}
await espera(1500);
comprobar('el gesto queda grabado, y la luz pasa a Stop', await grabado() > 0 && /3 de 3/.test(await titulo()), `${await titulo()} ${JSON.stringify(await marcha())}`);
await foto('sec-gesto');
await brilla();
comprobar('Stop lo para, y el paso está hecho', (await marcha()).transporte === 0 && await hecho());
await siguiente();
await brilla();
if (movil && /1 de 3/.test(await titulo())) await brilla();
await espera(1200);
await brilla();
comprobar('Reset Sequence lo lleva al principio', (await marcha()).paso === 0, JSON.stringify(await marcha()));
await espera(1200);
await brilla();
await foto('sec-repite');
comprobar('y Run Forward lo toca', (await marcha()).transporte === 1 && await hecho());
const antes = await grabado();
await pulsar('Repetir');
await espera(1500);
comprobar('Repetir lo deja parado donde estaba, con lo grabado', (await marcha()).transporte === 0 && (await marcha()).paso > 0 && await grabado() === antes && !await hecho(), JSON.stringify(await marcha()));

await empezar('escribir-sin-tocar');
await palanca();
comprobar('empieza sin nada grabado, y parado en el 0', await grabado() === 0 && (await marcha()).paso === 0);
await siguiente();
await brilla(150);
await espera(1000);
await foto('sec-step');
await brilla();
await espera(500);
comprobar('la tecla y, después, Step Forward', await hecho() && (await marcha()).paso === 1, JSON.stringify(await marcha()));
await siguiente();
for (let i = 0; i < 6; i++) { await brilla(150); await espera(1000); }
comprobar('re, mi y do, siguiendo la luz', await hecho() && (await marcha()).paso === 4, JSON.stringify(await marcha()));
await siguiente();
// El sol, dos veces: seis toques y uno más
for (let i = 0; i < 7; i++) { await brilla(150); await espera(1000); }
comprobar('y la nota larga, con un Step de más', await hecho() && (await marcha()).paso === 8, JSON.stringify(await marcha()));
await pulsar('Atrás');
await espera(1500);
comprobar('Atrás borra lo de este paso, y nada más', !await hecho() && (await marcha()).paso === 1, JSON.stringify(await marcha()));
// Un Step sin la nota que toca
await hazlo();
await siguiente();
await page.evaluate(() => document.querySelector('[data-pulsa="boton/stepForward"]').click());
await espera(800);
comprobar('una nota que no era se avisa', /Ese paso ya está escrito/.test(await page.locator('.tutorial-tarjeta').innerText()));
await foto('sec-otra-nota');
await page.locator('.tutorial-tarjeta__aviso button, .tutorial-tarjeta__texto--aviso button, .tutorial-tarjeta button', { hasText: /^Repetir$/ }).first().click();
await espera(1500);
comprobar('y repetir la quita', !/Ese paso ya está escrito/.test(await page.locator('.tutorial-tarjeta').innerText()) && (await marcha()).paso === 4, JSON.stringify(await marcha()));

// Se acaba la memoria grabando
await page.evaluate(() => window._synthApp._sequencerModule.ponerMarcha({ paso: 1022, transporte: 0, desborde: false, salida: 0, vista: 0 }));
for (let i = 0; i < 2; i++) await page.evaluate(() => document.querySelector('[data-pulsa="boton/stepForward"]').click());
await espera(800);
comprobar('sin memoria por delante se dice, con su botón', await page.locator('.tutorial-tarjeta button', { hasText: /^Volver al principio$/ }).count() === 1);
await foto('sec-ofof');
await pulsar('Volver al principio');
await espera(800);
comprobar('y vuelve al 0', (await marcha()).paso === 0, JSON.stringify(await marcha()));
await pulsar('Salir');
await espera(1500);
comprobar('al salir, el secuenciador como estaba: parado, en el 0 y en blanco', (await marcha()).paso === 0 && await grabado() === 0);
await acabar();
