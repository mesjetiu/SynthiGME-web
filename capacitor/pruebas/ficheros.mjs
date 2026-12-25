/**
 * Guardar en Descargas de verdad, con el APK instalado en un aparato o en un emulador: escribe dos ficheros por el
 * puente, los lee desde fuera, tira uno a medias y abre la ventana de compartir.
 *
 *   MOVIL=<serie de adb> node capacitor/pruebas/ficheros.mjs
 *
 * Deja dos ficheros en Descargas/SynthiGME y los borra al acabar.
 */
import assert from 'node:assert/strict';
import { adb, conectar, pausa, sh } from './cdp.mjs';

const APP = 'com.synthigme.prueba';
const DONDE = '/sdcard/Download/SynthiGME';
sh(`am start -n ${APP}/.MainActivity`);
let pid = '';
for (let i = 0; i < 120 && !pid; i++) { await pausa(1000); try { pid = sh(`pidof ${APP}`).trim(); } catch { /* aún no */ } }
adb('forward', 'tcp:9342', `localabstract:webview_devtools_remote_${pid}`);
let p;
for (let i = 0; !p; i++) { try { p = await conectar('http://127.0.0.1:9342', u => u.startsWith('https://localhost')); } catch (e) { if (i > 60) throw e; await pausa(2000); } }
// La página puede estar aún cargando, y al cargar cambia de contexto
for (let i = 0; ; i++) {
  if (await p.evaluar(() => Boolean(window.Capacitor?.nativePromise)).catch(() => false)) break;
  if (i > 60) throw new Error('la página no tiene el puente de Capacitor');
  await pausa(2000);
}

const guardar = (nombre, trozos) => p.evaluar(async ({ nombre, trozos }) => {
  const pedir = (m, d) => window.Capacitor.nativePromise('Synthi', m, d);
  const { id } = await pedir('empezarFichero', { nombre });
  for (const datos of trozos) await pedir('escribirFichero', { id, datos });
  return { id, ...(await pedir('acabarFichero', { id })) };
}, { nombre, trozos: trozos.map(t => Buffer.from(t).toString('base64')) });
const uno = await guardar('prueba c1.sgme.json', ['{"a":', '"ñ"}']);
console.log(uno);
assert.equal(sh(`cat '${DONDE}/${uno.nombre}'`).trim(), '{"a":"ñ"}');
assert.match(uno.nombre, /^prueba c1( \(\d+\))?\.sgme\.json$/);
for (const nombre of ['prueba.wav', 'prueba.webm', 'prueba.sgsesion']) {
  const otro = await guardar(nombre, ['x']);
  assert.equal(otro.nombre, nombre, 'la extensión se respeta');
}
await p.evaluar(async () => {
  const { id } = await window.Capacitor.nativePromise('Synthi', 'empezarFichero', { nombre: 'tirado.json' });
  await window.Capacitor.nativePromise('Synthi', 'tirarFichero', { id });
});
assert.doesNotMatch(sh(`ls -a ${DONDE}`), /tirado/);
await p.evaluar(id => window.Capacitor.nativePromise('Synthi', 'compartirFichero', { id }).then(() => true), uno.id);
await pausa(6000);
const delante = sh('dumpsys activity activities').match(/ResumedActivity[=:].*? (\S+\/\S+)/)?.[1];
console.log('al compartir, delante:', delante);
assert.match(delante, /Chooser|Resolver/);
sh('input keyevent KEYCODE_BACK');
sh(`rm -f ${DONDE}/prueba*`);
console.log('bien');
process.exit(0);
