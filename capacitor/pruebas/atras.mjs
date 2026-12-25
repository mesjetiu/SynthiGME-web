/**
 * En un Android de verdad y en poco rato: la pantalla de carga, la franja de la cámara y el gesto de «atrás» por los
 * dos bordes, con algo abierto y sin nada. No abre nada más del aparato; para si otra aplicación se pone delante, y al
 * acabar deja el giro como estaba.
 *
 *   MOVIL=<ip:puerto> node capacitor/pruebas/atras.mjs <carpeta de capturas>
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { MOVIL, adb, conectar, lista, pausa, sh } from './cdp.mjs';

const APP = 'com.synthigme.prueba';
const carpeta = process.argv[2];
mkdirSync(carpeta, { recursive: true });
const delante = () => sh('dumpsys activity activities | grep topResumedActivity').includes(APP);
const captura = (nombre) => {
  if (!delante()) throw new Error('hay otra aplicación delante: paro');
  writeFileSync(`${carpeta}/${nombre}.png`, execFileSync('adb', ['-s', MOVIL, 'exec-out', 'screencap', '-p'], { maxBuffer: 64e6 }));
};
const abrir = () => sh(`am start -n ${APP}/.MainActivity -a android.intent.action.MAIN -c android.intent.category.LAUNCHER`);
const giro = { auto: sh('settings get system accelerometer_rotation').trim(), lado: sh('settings get system user_rotation').trim() };
console.log('giro al empezar:', JSON.stringify(giro));
let mal = 0;
const decir = (bien, que) => { if (!bien) mal++; console.log(`${bien ? '✓' : '✗'} ${que}`); };

try {
  sh(`am force-stop ${APP}`);
  abrir();
  for (const n of [1, 2, 3, 4]) { captura(`carga-${n}`); await pausa(250); }
  adb('forward', 'tcp:9341', `localabstract:webview_devtools_remote_${sh(`pidof ${APP}`).trim()}`);
  const { evaluar, cerrar } = await conectar('http://127.0.0.1:9341', () => true, 40000);
  await evaluar(lista);
  await pausa(4000);
  console.log('guardado de antes:', await evaluar(() => Object.keys(localStorage).filter(k => k.startsWith('synthigme-')).length), 'claves');

  const medir = () => evaluar(() => {
    const e = getComputedStyle(document.documentElement);
    const barra = document.querySelector('.mobile-quickbar__tab').getBoundingClientRect();
    return { ventana: [innerWidth, innerHeight], pantalla: [screen.width, screen.height], izquierda: e.getPropertyValue('--libre-left'), derecha: e.getPropertyValue('--libre-right'), barra: Math.round(barra.right), giro: screen.orientation.type };
  });
  for (const lado of ['1', '3']) {
    sh(`settings put system accelerometer_rotation 0; settings put system user_rotation ${lado}`);
    await pausa(2000);
    const m = await medir();
    console.log(`giro ${lado}:`, JSON.stringify(m));
    decir(m.ventana[0] >= Math.max(...m.pantalla) - 1, `giro ${lado}: la página llega de lado a lado`);
    captura(`giro-${lado}`);
  }

  const [ancho, alto] = [2400, 1080];
  // La tecla primero: si ella cierra y el barrido no, el fallo está en el gesto y no en la página
  const gesto = { tecla: 'input keyevent 4', izquierdo: `input swipe 1 ${alto / 2} ${ancho / 3} ${alto / 2} 180`, derecho: `input swipe ${ancho - 2} ${alto / 2} ${ancho * 2 / 3} ${alto / 2} 180` };
  const COSAS = {
    menu: [() => document.querySelector('.mobile-quickbar__tab').click(), () => !!document.querySelector('.mobile-quickbar--expanded')],
    ajustes: [() => document.dispatchEvent(new CustomEvent('synth:toggleSettings')), () => !!document.querySelector('.settings-overlay--visible')],
    sesion: [() => document.dispatchEvent(new CustomEvent('sesion:ventana')), () => document.querySelector('.ventana--sesion')?.hidden === false]
  };
  for (const [borde, orden] of Object.entries(gesto)) {
    for (const [cosa, [abre, abierta]] of Object.entries(COSAS)) {
      await evaluar(abre);
      await pausa(700);
      if (!await evaluar(abierta)) { decir(false, `${cosa}: no se ha abierto`); continue; }
      if (borde === 'tecla') captura(cosa);
      sh(orden);
      await pausa(900);
      decir(delante() && !await evaluar(abierta), `borde ${borde}: «atrás» cierra ${cosa} y no se va`);
      if (!delante()) { abrir(); await pausa(1200); }
      if (await evaluar(abierta)) await evaluar(() => window.synthCerrarElDeEncima());
    }
    sh(orden);
    await pausa(1200);
    decir(!delante(), `borde ${borde}: sin nada abierto, se minimiza`);
    abrir();
    await pausa(1500);
    decir(await evaluar(() => !!window._synthApp), `borde ${borde}: al volver, sigue viva`);
  }
  cerrar();
} finally {
  sh(`settings put system user_rotation ${giro.lado}; settings put system accelerometer_rotation ${giro.auto}`);
  try { adb('forward', '--remove', 'tcp:9341'); } catch { /* no llegó a ponerse */ }
}
console.log(mal ? `✗ ${mal} cosas mal` : '✓ todo');
process.exit(mal ? 1 : 0);
