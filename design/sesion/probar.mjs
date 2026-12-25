// Grabar, guardar, recargar, abrir y reproducir una sesión, en un navegador de verdad y por el menú.
// Uso: WEB=http://127.0.0.1:8123/ NAVEGADOR=chromium|firefox|webkit [WEBKIT=ruta] node design/sesion/probar.mjs <carpeta> [un .seq]
import * as playwright from 'playwright';
import { readFileSync } from 'node:fs';

const [carpeta, seq] = process.argv.slice(2);
const cual = process.env.NAVEGADOR ?? 'chromium';
const navegador = await playwright[cual].launch(cual === 'chromium'
  ? { args: ['--autoplay-policy=no-user-gesture-required'] } : { executablePath: process.env.WEBKIT });
const contexto = await navegador.newContext({ viewport: { width: 1280, height: 800 }, locale: 'es-ES', acceptDownloads: true, serviceWorkers: 'block' });
await contexto.addInitScript(() => { try { localStorage.setItem('synthigme-encender-al-abrir', 'true'); } catch { /* sin almacén */ } });
const p = await contexto.newPage();
const fallos = [];
p.on('pageerror', e => fallos.push(`error en la página: ${e.message}`));
const mal = (que, bien) => { if (!bien) fallos.push(que); };

async function abrir() {
  await p.goto(process.env.WEB, { waitUntil: 'load' });
  await p.waitForFunction(() => window._synthApp?.sesiones && !document.querySelector('#splash:not(.hidden)'), null, { timeout: 90000 }).catch(() => {});
  await p.waitForTimeout(3000);
  // «¿Seguir con lo último?»: no
  const no = p.locator('.confirm-dialog__btn--cancel');
  if (await no.isVisible().catch(() => false)) await no.click();
}
async function pedir(id) {
  await p.click('.mobile-quickbar__tab');
  await p.click('#btnSesion');
  await p.click(`#${id}`);
}
const como = () => p.evaluate(() => {
  const app = window._synthApp;
  return { mandos: app._oscillatorUIs['panel3-osc-3'].knobs.map(k => Math.round(k.getValue() * 1e4) / 1e4), pines: app.largeMatrixAudio.pinesPuestos(), estado: app.sesiones.estado };
});

await abrir();
await pedir('btnSesionGrabar');
await p.evaluate(async () => {
  const app = window._synthApp;
  const espera = (ms) => new Promise(r => setTimeout(r, ms));
  const knobs = app._oscillatorUIs['panel3-osc-3'].knobs;
  for (let i = 0; i <= 40; i++) { knobs[2].setValue(i / 50); knobs[6].setValue(4 + i / 40); await espera(25); }
  app.largeMatrixAudio.ponerPin(91, 36, 'RED');
  await espera(4000);
  app._outputFadersModule.channels[0].ponerNivel(7);
  document.dispatchEvent(new CustomEvent('synth:keyboardMIDI', { detail: { keyboardId: 'upper', type: 'noteon', note: 60, velocity: 90, mano: 'midi/x/1' } }));
  await espera(300);
  document.dispatchEvent(new CustomEvent('synth:keyboardMIDI', { detail: { keyboardId: 'upper', type: 'noteoff', note: 60, velocity: 0, mano: 'midi/x/1' } }));
});
await p.waitForTimeout(300);
await p.screenshot({ path: `${carpeta}/${cual}-grabando.png` });
await p.click('.ventana--sesion [data-pide=grabar]');
const antes = await como();
for (const [nombre, width, height] of [['pc', 1280, 800], ['pie', 390, 780], ['tumbado', 764, 324]]) {
  await p.setViewportSize({ width, height });
  await p.waitForTimeout(500);
  const caja = await p.locator('.ventana--sesion').boundingBox();
  mal(`la ventana se sale en ${nombre}: ${JSON.stringify(caja)}`, caja.x >= 0 && caja.y >= 0 && caja.x + caja.width <= width && caja.y + caja.height <= height);
  await p.screenshot({ path: `${carpeta}/${cual}-${nombre}-ventana.png` });
  await p.click('.mobile-quickbar__tab');
  await p.waitForTimeout(300);
  await p.click('#btnSesion');
  await p.waitForTimeout(200);
  await p.screenshot({ path: `${carpeta}/${cual}-${nombre}-sesion.png` });
  await p.keyboard.press('Escape');
  await p.keyboard.press('Escape');
}
await p.setViewportSize({ width: 1280, height: 800 });
// Se arrastra por donde no hay botón, y no se sale de la pantalla
const asa = await p.locator('.ventana--sesion .ventana__titulo').boundingBox();
await p.mouse.move(asa.x + 5, asa.y + 5);
await p.mouse.down();
await p.mouse.move(700, 300, { steps: 4 });
await p.mouse.move(1278, 300); // fuera de la página, Firefox se queda con el ratón cogido
await p.mouse.up();
const lado = await p.locator('.ventana--sesion').boundingBox();
mal(`arrastrada: ${JSON.stringify(lado)}`, Math.abs(lado.x + lado.width - 1280) < 1.5 && Math.abs(lado.y - 300) < 40);
const [descarga] = await Promise.all([p.waitForEvent('download'), pedir('btnSesionGuardar')]);
const fichero = `${carpeta}/${cual}.sesion.json`;
await descarga.saveAs(fichero);
const guardada = JSON.parse(readFileSync(fichero, 'utf8'));
console.log(cual, descarga.suggestedFilename(), guardada.eventos.length, 'eventos', guardada.duracion, 'ms', readFileSync(fichero).length, 'bytes');

await abrir();
const elegir = async (cual_) => { const [e] = await Promise.all([p.waitForEvent('filechooser', { timeout: 15000 }), pedir('btnSesionAbrir')]).catch(async (err) => { await p.screenshot({ path: `${carpeta}/${cual}-atasco.png` }); throw err; }); await e.setFiles(cual_); await p.waitForTimeout(500); };
await elegir({ name: 'patch.sgme.json', mimeType: 'application/json', buffer: Buffer.from('{"modules":{}}') });
mal('un patch no se ha rechazado', !(await como()).estado.hay);
await p.screenshot({ path: `${carpeta}/${cual}-rechazo.png` });
await elegir(fichero);
await p.selectOption('.sesion-espera select', '1000');
const t0 = Date.now();
await p.click('.ventana--sesion [data-pide=tocar]');
await p.waitForTimeout(1500);
const mitad = await como();
await p.screenshot({ path: `${carpeta}/${cual}-sonando.png` });
mal('la cuenta no anda', await p.waitForFunction(() => /0:0[1-9]/.test(document.querySelector('.sesion-avance__va').textContent), null, { timeout: 6000 }).then(() => true, () => false));
mal('no está sonando', mitad.estado.estado === 'sonando');
mal('el mando no se mueve a la vista', mitad.mandos[2] > 0);
await p.waitForFunction(() => window._synthApp.sesiones.estado.estado === 'parado', null, { timeout: 30000 });
console.log(cual, 'reproducida en', Date.now() - t0, 'ms');
const despues = await como();
mal(`no queda igual: ${JSON.stringify([antes.mandos, despues.mandos, antes.pines, despues.pines])}`,
  JSON.stringify([antes.mandos, antes.pines]) === JSON.stringify([despues.mandos, despues.pines]));
if (seq) {
  await elegir(seq);
  await pedir('btnSesionTocar');
  await p.waitForTimeout(3000);
  mal('el .seq no suena', (await como()).estado.estado === 'sonando');
  console.log(cual, '.seq', JSON.stringify(await p.evaluate(() => {
    const app = window._synthApp;
    const r = app.sesiones.reproductor;
    r.sesion.eventos.forEach((e) => { e[0] = 0; });
    r.sesion.duracion = 0;
    r._medir();
    return new Promise(ok => setTimeout(() => ok({ estado: r.estado, pines: app.largeMatrixAudio.pinesPuestos().length, sale: app._outputFadersModule.channels[0].values.level }), 4000));
  })));
}
// Lo que cuesta mirar la interfaz, que mientras se graba es treinta veces por segundo
console.log(cual, 'una muestra:', await p.evaluate(() => { const g = window._synthApp.sesiones.grabadora; const t = performance.now(); for (let i = 0; i < 200; i++) g.leer(); return ((performance.now() - t) / 200).toFixed(3); }), 'ms');
// Irse sin guardar pregunta. Lo último: Firefox, manejado así, no atiende más clics tras quedarse
await p.evaluate(() => document.dispatchEvent(new CustomEvent('sesion:grabar')));
await p.waitForTimeout(500);
let pregunta = 0;
p.once('dialog', (d) => { pregunta++; d.type() === 'beforeunload' ? d.dismiss() : d.accept(); });
await p.evaluate(() => { setTimeout(() => location.reload(), 0); });
await p.waitForTimeout(1500);
mal('se va sin avisar', pregunta === 1);
for (const f of fallos) console.error('✗', cual, f);
console.log(cual, fallos.length ? 'MAL' : 'bien');
await navegador.close();
process.exit(fallos.length ? 1 : 0);
