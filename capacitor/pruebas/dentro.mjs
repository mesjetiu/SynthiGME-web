/**
 * La web como la ve la aplicación de Android, sin móvil: un Chromium con el puente de Capacitor imitado y sin lo
 * que el WebView no tiene. No prueba lo nativo; sí que la página pide lo que debe y no se cae por lo que falta.
 *
 *   python3 -m http.server 8123 --bind 127.0.0.1 -d docs
 *   WEB=http://127.0.0.1:8123/ node capacitor/pruebas/dentro.mjs [carpeta de capturas]
 */
import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const WEB = process.env.WEB ?? 'http://127.0.0.1:8123/';
const capturas = process.argv[2];
const navegador = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'] });
const pagina = await navegador.newPage({ viewport: { width: 764, height: 324 }, hasTouch: true, isMobile: true, locale: 'es-ES' });
const fallos = [];
pagina.on('pageerror', e => fallos.push(e.message));
pagina.on('console', m => { if (m.type() === 'error') console.log('  consola:', m.text().slice(0, 200)); });
await pagina.addInitScript(() => {
  localStorage.setItem('synthigme-encender-al-abrir', 'true');
  window.pedido = [];
  window.guardado = {};
  window.Capacitor = {
    isNativePlatform: () => true,
    nativePromise: async (plugin, metodo, datos) => {
      window.pedido.push([metodo, Math.round(performance.now())]);
      if (metodo === 'empezarFichero') { window.guardado = { nombre: datos.nombre, texto: '' }; return { id: 'f' }; }
      if (metodo === 'escribirFichero') window.guardado.texto += atob(datos.datos);
      if (metodo === 'acabarFichero') return { nombre: window.guardado.nombre, enDescargas: true };
      return {};
    }
  };
  for (const [de, que] of [[Navigator, 'serviceWorker'], [Navigator, 'share'], [Navigator, 'canShare']]) delete de.prototype[que];
  for (const que of ['Notification', 'showSaveFilePicker', 'showOpenFilePicker', 'PushManager']) delete window[que];
  delete AudioContext.prototype.setSinkId;
});
const captura = (n) => capturas && pagina.screenshot({ path: `${capturas}/${n}.png` });

await pagina.goto(WEB, { waitUntil: 'commit' });
await pagina.waitForSelector('.splash__icon');
const icono = await pagina.evaluate(() => {
  const r = document.querySelector('.splash__icon').getBoundingClientRect();
  return { lado: r.width, sube: Math.round(innerHeight / 2 - (r.top + r.height / 2)), animado: getComputedStyle(document.querySelector('.splash__content')).animationName };
});
console.log('icono de la carga', icono);
assert.equal(icono.lado, 96); assert.equal(icono.animado, 'none'); assert.ok(Math.abs(icono.sube - 45) <= 3, 'SUBE_EL_ICONO_DP, en MainActivity');
await captura('1-carga');
await pagina.waitForFunction(() => window.synthEscenaLista, null, { timeout: 90000 });
const cuando = await pagina.evaluate(() => [window.pedido.find(p => p[0] === 'cargaALaVista')?.[1], window.synthEscenaLista, Math.round(performance.now())]);
console.log('quitar la del sistema (ms), motivo, escena (ms)', cuando);
assert.ok(cuando[0] < 2000);
await captura('2-abierta');

// Fuera las preguntas de la primera visita, como con «atrás»
for (let i = 0; i < 4 && await pagina.evaluate(() => window.synthCerrarElDeEncima()); i++) await pagina.waitForTimeout(200);
assert.equal(await pagina.evaluate(() => window.synthCerrarElDeEncima()), false, 'sin nada abierto, «atrás» minimiza');
assert.equal(await pagina.evaluate(() => !document.querySelector('#btnFullscreen').hidden || !document.querySelector('#fullscreenBtn')?.hidden), false, 'sin botón de pantalla completa');

// Ajustes: dice su versión, y «atrás» lo cierra
await pagina.evaluate(() => document.dispatchEvent(new CustomEvent('synth:toggleSettings')));
await pagina.waitForTimeout(400); await captura('3-ajustes');
assert.equal(await pagina.evaluate(() => window.synthCerrarElDeEncima()), true);

// Patches: guardar uno, exportarlo, y volver a abrir ese mismo fichero
const patches = () => pagina.evaluate(() => window._synthApp.patchBrowser.patches.length);
await pagina.evaluate(async () => {
  const p = window._synthApp.patchBrowser;
  await p.open();
  p.nameInput.value = 'Prueba';
  await p._handleSave();
  p.selectedPatchId = p.patches[0].id;
  await p._handleExport();
});
await pagina.waitForSelector('.confirm-dialog-overlay--visible'); await pagina.waitForTimeout(400); await captura('4-guardado');
const { nombre, texto } = await pagina.evaluate(() => window.guardado);
assert.match(nombre, /^Prueba\.sgme\.json$/); assert.ok(Object.keys(JSON.parse(texto).modules).length > 10);
await pagina.click('.confirm-dialog__btn--confirm');
await pagina.waitForFunction(() => window.pedido.at(-1)[0] === 'compartirFichero');
const antes = await patches();
const [selector] = await Promise.all([pagina.waitForEvent('filechooser'), pagina.evaluate(() => { window._synthApp.patchBrowser._handleImport(); })]);
await selector.setFiles({ name: nombre, mimeType: 'application/octet-stream', buffer: Buffer.from(texto, 'latin1') });
await pagina.waitForFunction(n => window._synthApp.patchBrowser.patches.length === n + 1, antes);
assert.equal(await pagina.evaluate(() => window.synthCerrarElDeEncima()), true, '«atrás» cierra Patches');

// Grabar dos segundos
const grabar = () => pagina.evaluate(() => document.dispatchEvent(new CustomEvent('synth:toggleRecording')));
await pagina.touchscreen.tap(380, 160);
await grabar(); await pagina.waitForTimeout(3000); await grabar();
await pagina.waitForFunction(() => window.pedido.at(-1)[0] === 'acabarFichero', null, { timeout: 15000 });
const wav = await pagina.evaluate(() => ({ nombre: window.guardado.nombre, bytes: window.guardado.texto.length, cabeza: window.guardado.texto.slice(0, 4) }));
console.log('grabación', wav);
assert.ok(wav.bytes > 500, 'aquí es silencio, y en webm ocupa muy poco');
await pagina.evaluate(() => window.synthCerrarElDeEncima());

// La regleta, los tutoriales y los sonidos de ejemplo se cargan al usarlos: que lleguen desde dentro
for (const busqueda of ['?tutorial=moverte', '?sonido=viento']) {
  await pagina.goto(WEB + busqueda);
  await pagina.waitForFunction(() => window.synthEscenaLista, null, { timeout: 90000 });
  await pagina.waitForTimeout(3000); await captura(busqueda.slice(1).replace('=', '-'));
}
console.log('errores de la página:', fallos);
assert.deepEqual(fallos, []);
await navegador.close();
console.log('bien');
