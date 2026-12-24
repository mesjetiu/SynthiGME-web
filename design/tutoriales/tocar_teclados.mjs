#!/usr/bin/env node
// Lo que no es un mando, tocado de verdad con el ratón o el dedo en los tutoriales de los teclados: ir al teclado con un
// doble clic, teclas flojas y fuertes donde brilla, el pulsador de una envolvente, ligar y la palanca. Sale con 1 si algo no va.
// Uso: node design/tutoriales/tocar_teclados.mjs <carpeta> [pc|movil|pie|ventanas] [web compilada]
import { mkdirSync } from 'node:fs';
import { abrir } from './servir.mjs';

const [SALIDA = '/tmp/tocar', QUE = 'pc', web] = process.argv.slice(2);
mkdirSync(SALIDA, { recursive: true });
const pie = QUE === 'pie';
const movil = pie || QUE === 'movil';
const ventanas = QUE === 'ventanas';
const { page, ctx, espera, parada, errores, cerrar } = await abrir({
  ...(web && { web }), ...(movil ? { ancho: pie ? 390 : 764, alto: pie ? 780 : 324, tactil: true, dpr: 2 } : { ancho: 1440, alto: 810 }),
  ...(ventanas && { almacen: { 'synthigme-modo-trabajo': 'pip' } })
});
let mal = 0;
const comprobar = (que, ok, detalle = '') => { if (!ok) mal++; console.log(`${ok ? 'BIEN' : 'MAL '} ${que} ${detalle}`); };
const foto = (nombre) => page.screenshot({ path: `${SALIDA}/${QUE}-${nombre}.png` });
const cdp = await ctx.newCDPSession(page);
const dedo = (type, ...puntos) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: puntos.map(([x, y], id) => ({ x, y, id })) });
const llegar = async () => { await espera(1300); await parada(); await espera(400); };
const pulsar = async (texto) => {
  const b = page.locator('.tutorial-tarjeta button', { hasText: new RegExp(`^${texto}$`) });
  if (movil) await b.tap({ timeout: 8000 }); else await b.click({ timeout: 8000 });
};
const aro = async () => {
  const r = await page.locator('.tutorial-luz__aro').boundingBox();
  return { ...r, cx: r.x + r.width / 2, cy: r.y + r.height / 2 };
};
/** Un toque de `ms` en un punto. */
const tocar = async (x, y, ms = 200) => {
  if (movil) { await dedo('touchStart', [x, y]); await espera(ms); await dedo('touchEnd'); }
  else { await page.mouse.move(x, y); await page.mouse.down(); await espera(ms); await page.mouse.up(); }
  await espera(350);
};
const doble = async (x, y) => {
  if (!movil) { await page.mouse.dblclick(x, y); return; }
  for (let i = 0; i < 2; i++) { await dedo('touchStart', [x, y]); await espera(40); await dedo('touchEnd'); await espera(90); }
};
const pide = () => page.evaluate(() => !!document.querySelector('.tutorial-tarjeta__texto--acercate'));
const hecho = () => page.evaluate(() => !!document.querySelector('.tutorial-tarjeta.esta-hecho'));
const titulo = () => page.evaluate(() => document.querySelector('.tutorial-tarjeta__cuerpo h2')?.innerText.trim());
/** Como quien aprende: doble clic y, si aún es pequeño, separar los dedos o Ctrl y la rueda. */
const acercarse = async () => {
  if (await pide()) { const a = await aro(); await doble(a.cx, a.cy); await llegar(); }
  for (let n = 0; n < 5 && await pide(); n++) {
    const a = await aro();
    if (movil) {
      // Con los dedos fuera de lo que brilla: encima, un pulsador se dispara al posarlos
      const lejos = Math.min(a.height / 2 + 12, 60);
      const [de, desde] = [Math.min(30, a.cx - 5), pie && a.cy > 200 ? -lejos : lejos];
      await dedo('touchStart', [a.cx - de, a.cy + desde], [a.cx + 30, a.cy + desde]);
      for (let i = 1; i <= 12; i++) { await dedo('touchMove', [a.cx - de - i * 2.5, a.cy + desde], [a.cx + 30 + i * 2.5, a.cy + desde]); await espera(30); }
      await dedo('touchEnd');
    } else {
      await page.mouse.move(a.cx, a.cy); await page.keyboard.down('Control'); await page.mouse.wheel(0, -240); await page.keyboard.up('Control');
    }
    await llegar();
  }
  comprobar(`   cerca: ${await titulo()}`, !await pide());
};
/** Lo último que ha sonado del teclado de arriba: «nota/fuerza». */
const retenida = () => page.evaluate(() => window._synthApp._keyboardModules.upper.retenida);
/** El centro de una tecla blanca de lo que brilla, contadas desde su izquierda; `alto`, de 0 a 1 dentro del aro. */
const enTecla = (a, n, de, alto = 0.5) => [a.x + a.width * (n + 0.5) / de, a.y + a.height * alto];
const empezar = async (id) => {
  if (await page.locator('.tutorial-tarjeta').count()) { await pulsar('Salir'); await espera(1200); }
  await page.evaluate(async (id) => { (await import('./assets/js/tutoriales/index.js')).abrir(window._synthApp, id); }, id);
  await espera(500);
  await pulsar(await page.locator('.tutorial-tarjeta button', { hasText: /^Continuar$/ }).count() ? 'Empezar de nuevo' : 'Empezar');
  await llegar();
  console.log(`\n— ${id}`);
};
const siguiente = async () => { await pulsar('Siguiente'); await llegar(); };
const hazlo = async () => {
  await pulsar('Hazlo por mí');
  await page.waitForFunction(() => [...document.querySelectorAll('.tutorial-tarjeta button')].some(b => b.textContent === 'Siguiente' && !b.disabled), null, { timeout: 40000 });
};

await espera(500);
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

const suyos = errores.filter(e => !/404|ServiceWorker/i.test(e));
comprobar('sin errores en la consola', !suyos.length, suyos.slice(0, 4).join(' | '));
await cerrar();
console.log(mal ? `\n${mal} mal` : '\ntodo bien');
process.exit(mal ? 1 : 0);
