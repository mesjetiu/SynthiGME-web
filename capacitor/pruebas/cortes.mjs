#!/usr/bin/env node
/**
 * Por qué se corta el sonido en Android. Solo mira: no toca la pantalla ni cambia nada.
 *   ADB_SERIAL=<aparato> node capacitor/pruebas/cortes.mjs [segundos=20] [paquete=com.synthigme.prueba]
 * Mientras corre, tocar mandos con el Synthi delante. Cuenta:
 *  - los vacíos («PushPullFIFO underflow»: el hilo de audio no llegó a tiempo), y cuántos vienen de que
 *    Android cerrara la salida («setDisconnected», un cambio de ruta: Bluetooth, dictar en otra aplicación);
 *  - lo que gasta el hilo de audio y en qué núcleos corre, con la capacidad de cada uno.
 */
import { execFileSync } from 'node:child_process';

/** Hora de una línea de logcat (-v threadtime), en ms. */
const hora = (l) => { const m = /(\d\d):(\d\d):(\d\d)\.(\d{3})/.exec(l); return m ? ((+m[1] * 60 + +m[2]) * 60 + +m[3]) * 1000 + +m[4] : NaN; };

/** Reparte los vacíos: detrás de una salida cerrada (a menos de `margen` ms) o por falta de tiempo. */
export function clasificar(lineas, margen = 400) {
  const cierres = lineas.filter(l => l.includes('setDisconnected setting')).map(hora);
  const vacios = lineas.filter(l => /PushPullFIFO.*underflow/.test(l)).map(hora);
  const deRuta = vacios.filter(v => cierres.some(c => v >= c && v - c < margen));
  return { cierres: cierres.length, vacios: vacios.length, deRuta: deRuta.length, porTiempo: vacios.length - deRuta.length };
}

if (process.argv[1] === new URL(import.meta.url).pathname) {
  const [segundos = '20', paquete = 'com.synthigme.prueba'] = process.argv.slice(2);
  const serie = process.env.ADB_SERIAL ? ['-s', process.env.ADB_SERIAL] : [];
  const sh = (orden) => execFileSync('adb', [...serie, 'shell', orden], { encoding: 'utf8', maxBuffer: 1 << 28 }).trim();
  // El hilo está en el proceso aislado del WebView que cuelga del mismo momento que la aplicación: el que más ha gastado
  const hilo = sh('for p in $(ps -A -o PID,NAME | grep webview:sandboxed | sed "s/^ *//" | cut -d" " -f1); do for t in /proc/$p/task/*; do grep -q "Realtime AudioW" $t/comm 2>/dev/null && echo "$(cut -d" " -f1 $t/schedstat) $t"; done; done | sort -rn | head -1').split(' ')[1];
  if (!hilo || !sh(`pidof ${paquete} || true`)) { console.error('No hay un Synthi sonando en el aparato'); process.exit(1); }
  const capacidad = sh('cat /sys/devices/system/cpu/cpu*/cpu_capacity').split('\n').map(Number);
  const desde = sh("date '+%m-%d %H:%M:%S.000'");
  const muestras = sh(`e=$(($(date +%s)+${+segundos})); while [ $(date +%s) -lt $e ]; do read u r < /proc/uptime; read a b c < ${hilo}/schedstat; s=$(cat ${hilo}/stat); set -- \${s##*) }; echo "$u $a $b $1 \${37}"; done`)
    .split('\n').map(l => l.split(' '));
  const [a, z] = [muestras[0], muestras.at(-1)], dura = z[0] - a[0];
  console.log(`hilo de audio: ${((z[1] - a[1]) / 1e7 / dura).toFixed(0)} % de un núcleo, y ${((z[2] - a[2]) / 1e7 / dura).toFixed(0)} % esperando turno (${dura.toFixed(0)} s)`);
  const enMarcha = muestras.filter(m => m[3] === 'R'), veces = {};
  for (const m of enMarcha) veces[capacidad[m[4]]] = (veces[capacidad[m[4]]] ?? 0) + 1;
  console.log('en marcha, según la capacidad del núcleo:', Object.entries(veces).map(([c, n]) => `${c}: ${(100 * n / enMarcha.length).toFixed(0)} %`).join(' · '));
  const r = clasificar(sh(`logcat -d -v threadtime -T '${desde}' | grep -E 'PushPullFIFO|setDisconnected setting' || true`).split('\n'));
  console.log(`vacíos: ${r.vacios} · tras cerrarse la salida: ${r.deRuta} · por falta de tiempo: ${r.porTiempo}`);
}
