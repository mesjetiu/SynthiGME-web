#!/usr/bin/env node
/**
 * Si los sonidos de ejemplo, las demos y las obras le caben a un móvil de verdad: cada uno, sonando con el Synthi delante, y lo que
 * gasta el hilo del audio, en qué núcleos corre, los vacíos que oye quien escucha y los fotogramas que quedan.
 *   MOVIL=<serie de adb> node capacitor/pruebas/sonidos.mjs <url> <sonido,sonido…|todos> [segundos=20]
 *   La url, servida aquí: `python3 -m http.server 8141 -d docs` y `adb reverse tcp:8141 tcp:8141`, para no tocar los datos del
 *   sitio publicado que haya en ese Chrome. Con APP=<paquete>, en la aplicación ya instalada, que ha de estar abierta.
 *   LATENCIA=playback|0.1|…  la del Synthi (la clave, solo en esa dirección) · PREVIA='código' se ejecuta en la página antes de medir
 *   GESTOS=1  con un dedo moviendo la vista y acercándola mientras tanto, que es como se usa
 *   TRAZA=<fichero>  además, cuatro segundos de traza del último, para `TRAZA=<fichero> node design/coste/traza.mjs`
 * Acaba mal si alguno, ya arrancado, deja un solo hueco.
 * Baja el volumen y lo devuelve; cierra su pestaña y deja delante VOLVER=<paquete> (el que estuviera).
 */
import { writeFileSync } from 'node:fs';
import { promisify } from 'node:util';
import { execFile } from 'node:child_process';
import { adb, conectar, pausa, sh, MOVIL } from './cdp.mjs';
import { clasificar } from './cortes.mjs';
import { SONIDOS } from '../../src/assets/js/sonidos/catalogo.js';

const [url, cuales = 'todos', segundos = '20'] = process.argv.slice(2);
const { APP, LATENCIA, PREVIA, SALIDA } = process.env;
const PUERTO = 9226;
/** Sin parar este proceso, que mientras tanto mueve el dedo. */
const shLargo = async (orden) => (await promisify(execFile)('adb', ['-s', MOVIL, 'shell', orden], { encoding: 'utf8', maxBuffer: 64e6 })).stdout;
const lista = cuales === 'todos' ? SONIDOS.map(s => s.id) : cuales.split(',');
const delante = () => /mCurrentFocus=.* ([\w.]+)\//.exec(sh('dumpsys window | grep mCurrentFocus'))?.[1];
const linea = (s) => s.trim().split('\n').map(l => l.trim().split(' '));

/** Una expresión, en la página y con permiso para sonar, como si la hubieran tocado. */
const decir = async (pagina, expression) => {
  const r = await pagina.mandar('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true, userGesture: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
  return r.result.value;
};

/** Los hilos de esta página: el del audio (el que más ha gastado) y el principal de su proceso. */
const hilosDe = (patron) => linea(sh(`for p in $(ps -A -o PID,NAME | grep -E '${patron}' | sed 's/^ *//' | cut -d' ' -f1); do for t in /proc/$p/task/*; do grep -q AudioW $t/comm 2>/dev/null && echo "$(cut -d' ' -f1 $t/schedstat) $p $t"; done; done | sort -rn | head -1`))[0];

/** Acercar con dos dedos, arrastrar y alejar, sin parar hasta que se le diga. */
function moverElDedo(pagina) {
  let sigue = true;
  const tocar = (type, puntos) => pagina.mandar('Input.dispatchTouchEvent', { type, touchPoints: puntos.map(([x, y], id) => ({ x, y, id })) });
  const vida = (async () => {
    const [W, H] = await decir(pagina, '[innerWidth, innerHeight]'), cx = W / 2, cy = H / 2;
    const gesto = async (puntos, n = 50) => { await tocar('touchStart', puntos(0)); for (let i = 1; i <= n; i++) { await tocar('touchMove', puntos(i / n)); await pausa(12); } await tocar('touchEnd', []); await pausa(250); };
    while (sigue) {
      await gesto(t => [[cx - 30 - 110 * t, cy], [cx + 30 + 110 * t, cy]]);
      for (let i = 0; i < 3 && sigue; i++) await gesto(t => [[cx + 100 * Math.cos(6.3 * t), cy + 100 * Math.sin(6.3 * t)]]);
      await gesto(t => [[cx - 140 + 110 * t, cy], [cx + 140 - 110 * t, cy]]);
    }
  })();
  return { parar: () => { sigue = false; return vida; } };
}

export async function medir(pagina, segundos, patron) {
  const capacidad = sh('cat /sys/devices/system/cpu/cpu*/cpu_capacity').trim().split('\n').map(Number);
  const [, proceso, hilo] = hilosDe(patron);
  if (!hilo) throw new Error('no hay hilo de audio');
  const principal = sh(`grep -l CrRendererMain /proc/${proceso}/task/*/comm`).trim().split('/')[4];
  const desde = sh("date '+%m-%d %H:%M:%S.000'").trim();
  const antes = await decir(pagina, 'window.__medir()');
  const gestos = process.env.GESTOS ? moverElDedo(pagina) : null;
  const m = linea(await shLargo(`e=$(($(date +%s)+${segundos})); while [ $(date +%s) -lt $e ]; do read u r < /proc/uptime; read a b c < ${hilo}/schedstat; read d f g < /proc/${proceso}/task/${principal}/schedstat; s=$(cat ${hilo}/stat); set -- \${s##*) }; echo "$u $a $b $1 \${37} $d $(cat /sys/devices/system/cpu/cpu\${37}/cpufreq/scaling_cur_freq)"; done`));
  await gestos?.parar();
  const despues = await decir(pagina, 'window.__medir()');
  const [a, z] = [m[0], m.at(-1)], dura = z[0] - a[0], porCiento = (i) => Math.round((z[i] - a[i]) / 1e7 / dura);
  const marcha = m.filter(x => x[3] === 'R'), grande = Math.max(...capacidad);
  const v = clasificar(sh(`logcat -d -v threadtime -T '${desde}' | grep -E 'PushPullFIFO|setDisconnected setting' || true`).split('\n'));
  const mhz = marcha.reduce((s, x) => s + x[6] / 1000, 0) / marcha.length;
  return {
    audio: porCiento(1), espera: porCiento(2), principal: porCiento(5),
    enGrandes: Math.round(100 * marcha.filter(x => capacidad[x[4]] === grande).length / marcha.length), mhz: Math.round(mhz),
    vacios: v.porTiempo, deRuta: v.deRuta, reloj: Math.round(100 * (despues.audio - antes.audio) / (despues.pared - antes.pared)),
    fps: Math.round((despues.cuadros - antes.cuadros) / (despues.pared - antes.pared)), bufer: Math.round(1000 * despues.bufer), salida: Math.round(1000 * despues.salida),
    huecos: despues.huecos && (despues.huecos - (antes.huecos ?? 0))
  };
}

const ESPIA = `(() => { if (window.__medir) return; let n = 0; (function r() { n++; requestAnimationFrame(r); })();
  const pulso = window.__pulso = []; setInterval(() => { const x = window.__medir(); pulso.push([x.pared, x.audio, x.huecos]); }, 1000);
  window.__medir = () => { const c = window._synthApp.engine.audioCtx, p = c.playbackStats ?? c.playoutStats; return { audio: c.currentTime, pared: performance.now() / 1000, cuadros: n, bufer: c.baseLatency, salida: c.outputLatency, huecos: p && (p.underrunEvents ?? p.fallbackFramesEvents) }; }; })()`;

let cerrar = async () => {};
async function abrirEnChrome() {
  adb('forward', `tcp:${PUERTO}`, 'localabstract:chrome_devtools_remote');
  const vacia = `${new URL('vacia.html', url)}?${Date.now()}`;
  sh(`am start -a android.intent.action.VIEW -d '${vacia}' --ez create_new_tab true -n com.android.chrome/com.google.android.apps.chrome.Main`);
  const p = await conectar(`http://127.0.0.1:${PUERTO}`, u => u === vacia);
  cerrar = () => p.mandar('Page.close').catch(() => {});
  for (let i = 0; i < 40 && !await decir(p, "location.protocol.startsWith('http') && document.readyState === 'complete'"); i++) await pausa(250);
  await decir(p, `(localStorage.setItem('synthigme-encender-al-abrir', 'true'), localStorage.setItem('synthigme-invitacion-vista', 'true'), ${LATENCIA ? `localStorage.setItem('synthigme-latency-mode', '${LATENCIA}')` : "localStorage.removeItem('synthigme-latency-mode')"}, 0)`);
  await p.mandar('Page.navigate', { url });
  return p;
}
/** Cuatro segundos de todo lo que hace el hilo del audio, por la puerta del navegador entero. */
async function trazar(fichero) {
  const ws = new WebSocket((await (await fetch(`http://127.0.0.1:${PUERTO}/json/version`)).json()).webSocketDebuggerUrl);
  await new Promise(r => { ws.onopen = r; });
  const sucesos = [];
  const acabada = new Promise(r => { ws.onmessage = ({ data }) => { const m = JSON.parse(data); if (m.method === 'Tracing.dataCollected') sucesos.push(...m.params.value); if (m.method === 'Tracing.tracingComplete') r(); }; });
  ws.send(JSON.stringify({ id: 1, method: 'Tracing.start', params: { categories: 'disabled-by-default-v8.cpu_profiler,disabled-by-default-webaudio.audionode', transferMode: 'ReportEvents' } }));
  await pausa(4000);
  ws.send(JSON.stringify({ id: 2, method: 'Tracing.end' }));
  await acabada; ws.close();
  writeFileSync(fichero, JSON.stringify({ traceEvents: sucesos }));
}
async function abrirEnLaAplicacion() {
  const pid = sh(`pidof ${APP}`).trim();
  adb('forward', `tcp:${PUERTO}`, `localabstract:webview_devtools_remote_${pid}`);
  return conectar(`http://127.0.0.1:${PUERTO}`, () => true);
}

if (process.argv[1] === new URL(import.meta.url).pathname) {
  const era = process.env.VOLVER ?? delante();
  const volumen = /is (\d+)/.exec(sh('cmd media_session volume --stream 3 --get'))?.[1];
  const suyo = APP ?? 'com.android.chrome';
  console.log(`delante: ${era} · volumen: ${volumen}`);
  let pagina;
  const mal = [];
  try {
    sh('cmd media_session volume --stream 3 --set 0');
    pagina = await (APP ? abrirEnLaAplicacion() : abrirEnChrome());
    for (let i = 0; i < 90 && !await decir(pagina, "!!window._synthApp && !document.querySelector('.splash, #splash')").catch(() => false); i++) await pausa(500);
    await decir(pagina, ESPIA);
    if (PREVIA) await decir(pagina, PREVIA);
    console.log(await decir(pagina, "[window.__synthBuildVersion, innerWidth + 'x' + innerHeight, 'latencia ' + localStorage.getItem('synthigme-latency-mode')].join(' · ')"));
    const todo = [];
    for (const id of lista) {
      if (delante() !== suyo) { console.log('PARO: hay otra cosa delante'); break; }
      if (id !== 'nada') {
        await decir(pagina, `document.dispatchEvent(new CustomEvent('${/^demo:/.test(id) ? 'synth:demos' : 'synth:sonidos'}', { detail: { id: '${id.replace(/^demo:/, '')}' } })); window._synthApp.engine.audioCtx.resume(); 0`);
        await pausa(4000);
      }
      const r = { id, ...await medir(pagina, +segundos, APP ? 'webview.*sandboxed' : 'chrome.*sandboxed') };
      todo.push(r);
      if (r.huecos > 0 || r.vacios > 0) mal.push(id);
      // Segundo a segundo, lo que ha avanzado el reloj del audio, y los huecos: por encima de 100 % se está tirando sonido
      if (process.env.PULSO) console.log(await decir(pagina, "window.__pulso.slice(1).map((x, i) => Math.round(100 * (x[1] - __pulso[i][1]) / (x[0] - __pulso[i][0])) + (x[2] - __pulso[i][2] ? '(' + (x[2] - __pulso[i][2]) + ')' : '')).join(' ') + ' · ' + _synthApp.engine.audioCtx.sampleRate + ' Hz ' + JSON.stringify(_synthApp.engine.audioCtx.playbackStats ?? 0)"));
      console.log(`${id.padEnd(16)} audio ${r.audio} % (+${r.espera} esperando) · en los grandes ${r.enGrandes} % a ${r.mhz} MHz · VACÍOS ${r.vacios} (+${r.deRuta} de ruta; navegador ${r.huecos}) · reloj ${r.reloj} % · principal ${r.principal} % · ${r.fps} fps · búfer ${r.bufer}/${r.salida} ms`);
    }
    if (process.env.TRAZA) await trazar(process.env.TRAZA);
    if (SALIDA) writeFileSync(SALIDA, JSON.stringify(todo, null, 1));
  } finally {
    await cerrar();
    if (volumen) sh(`cmd media_session volume --stream 3 --set ${volumen}`);
    if (era) sh(`monkey -p ${era} -c android.intent.category.LAUNCHER 1 >/dev/null 2>&1`);
    console.log(`volumen ${volumen}, delante ${delante()}`);
  }
  if (mal.length) console.log(`MAL, con huecos: ${mal.join(', ')}`);
  process.exit(mal.length ? 1 : 0);
}
