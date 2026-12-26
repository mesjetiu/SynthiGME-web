#!/usr/bin/env node
// Lo que tarda la vista en seguir al dedo, con el minimapa y sin él, en un móvil de verdad: por adb y la
// depuración remota de su Chrome. Se acerca a un panel con doble toque y arrastra con un dedo (adb shell
// input), alternando las opciones del minimapa y lo que se espera entre un arrastre y otro. De cada uno
// dice, desde que el dedo se mueve: cuándo cambia la vista (el guion) y cuándo está ese fotograma en la
// pantalla (la traza), y el fotograma más largo del principio.
//
// La opción del minimapa no se guarda en el aparato: la página la lee y la escribe en una copia de mentira.
// Antes: el móvil encendido y sin bloquear. Al acabar, el giro, la pestaña y la aplicación de delante quedan
// como estaban. Si alguien toca la pantalla de verdad a media medida, para y se lo devuelve.
// Uso:  node design/minimapa/medir_movil.mjs <url> <carpeta> [vueltas=4]
//       ADB='adb -s <serie>'   VOLVER_A=<paquete>   CDP=http://127.0.0.1:9223
//       MODOS=true,false        lo que se pone en `synthigme-minimapa`, por turno (los que admita esa versión)
//       PAUSAS=2600,700         lo que se espera tras soltar: con 2600 el minimapa que se va ya se ha ido
//       PRIMERA=1               además, el primer arrastre tras cada acercamiento, con cada opción
//       REVERSO=8101            «adb reverse» de ese puerto: para medir http://localhost:8101/, servido aquí
import { spawn, execFile } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

const [URL_WEB, CARPETA, VUELTAS = '4'] = process.argv.slice(2);
if (!URL_WEB || !CARPETA) { console.error('uso: medir_movil.mjs <url> <carpeta> [vueltas]'); process.exit(2); }
const ADB = (process.env.ADB || 'adb').split(' ').filter(Boolean);
const CDP = process.env.CDP || 'http://127.0.0.1:9223';
const PUERTO = new URL(CDP).port;
const MODOS = (process.env.MODOS || 'true,false').split(',');
const PAUSAS = (process.env.PAUSAS || '2600,700').split(',').map(Number);
const PANEL = process.env.PANEL || 'panel-1';
const REVERSO = process.env.REVERSO;

const esperar = (ms) => new Promise(r => setTimeout(r, ms));
const adb = (...args) => new Promise((ok, mal) => execFile(ADB[0], [...ADB.slice(1), ...args], { maxBuffer: 1 << 26 },
  (err, out, errTxt) => (err ? mal(new Error(`adb ${args.join(' ')}: ${errTxt || err.message}`)) : ok(out.trim()))));
const sh = (orden) => adb('shell', orden);
/** Una aplicación, delante. */
const delante = (paquete) => sh(`am start -a android.intent.action.MAIN -c android.intent.category.LAUNCHER -n $(cmd package resolve-activity --brief -c android.intent.category.LAUNCHER ${paquete} | tail -1)`);

async function conectar(ws) {
  const s = new WebSocket(ws);
  await new Promise((ok, mal) => { s.onopen = ok; s.onerror = mal; });
  let id = 0;
  const pend = new Map();
  const oyentes = new Map();
  s.onmessage = (m) => {
    const d = JSON.parse(m.data);
    if (d.method) { oyentes.get(d.method)?.(d.params); return; }
    const p = pend.get(d.id);
    if (!p) return;
    pend.delete(d.id);
    d.error ? p.mal(new Error(d.error.message)) : p.ok(d.result);
  };
  return {
    send: (method, params = {}) => new Promise((ok, mal) => { const i = ++id; pend.set(i, { ok, mal }); s.send(JSON.stringify({ id: i, method, params })); }),
    on: (method, f) => oyentes.set(method, f),
    close: () => s.close()
  };
}

const antes = { giro: await sh('settings get system user_rotation'), giroSolo: await sh('settings get system accelerometer_rotation') };
/** Un toque de verdad en la pantalla: los de `input` no pasan por getevent. */
let cogido = false;
const vigia = spawn(ADB[0], [...ADB.slice(1), 'shell', 'getevent', '-l'], { stdio: ['ignore', 'pipe', 'ignore'] });
vigia.stdout.on('data', (d) => { if (/BTN_TOUCH|ABS_MT_TRACKING_ID|KEY_POWER|KEY_VOLUME/.test(String(d))) cogido = true; });
const siLoCogen = () => { if (cogido) throw new Error('alguien ha tocado el móvil: se le devuelve'); };

let nav = null;
let pag = null;
let targetId = null;
let devuelto = false;
async function devolver() {
  if (devuelto) return;
  devuelto = true;
  vigia.kill();
  await sh(`cmd window user-rotation ${antes.giroSolo === '1' ? 'free' : `lock ${antes.giro}`}; cmd window fixed-to-user-rotation default; sleep 1; `
    + `settings put system accelerometer_rotation ${antes.giroSolo}; settings put system user_rotation ${antes.giro}`).catch(e => console.error(e.message));
  if (nav && targetId) await nav.send('Target.closeTarget', { targetId }).catch(() => {});
  pag?.close();
  nav?.close();
  await adb('forward', '--remove', `tcp:${PUERTO}`).catch(() => {});
  if (REVERSO) await adb('reverse', '--remove', `tcp:${REVERSO}`).catch(() => {});
  if (!cogido && process.env.VOLVER_A) await delante(process.env.VOLVER_A).catch(e => console.error(e.message));
}
for (const senal of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(senal, () => devolver().finally(() => process.exit(1)));
process.on('unhandledRejection', (err) => { console.error(`ERROR: ${err?.message || err}`); devolver().finally(() => process.exit(1)); });

/** Lo que va antes que la página: la opción de mentira, sin notas por medio, y el diario de fotogramas. */
const deEntrada = `(() => {
  const falso = { 'synthigme-minimapa': ${JSON.stringify(MODOS[0])}, 'synthigme-invitacion-vista': 'true' };
  const { getItem, setItem, removeItem } = Storage.prototype;
  Storage.prototype.getItem = function (k) { return k in falso ? falso[k] : getItem.call(this, k); };
  Storage.prototype.setItem = function (k, v) { if (k in falso) falso[k] = String(v); else if (!${JSON.stringify(!REVERSO)}) setItem.call(this, k, v); };
  Storage.prototype.removeItem = function (k) { if (!(k in falso) && !${JSON.stringify(!REVERSO)}) removeItem.call(this, k); };
  window.__opcion = () => falso['synthigme-minimapa'];
  const d = window.__pasos = [];
  window.addEventListener('pointerdown', ev => d.push(['baja', ev.timeStamp, performance.now(), ev.clientX, ev.clientY]), true);
  window.addEventListener('pointermove', ev => d.push(['mueve', ev.timeStamp, performance.now(), ev.clientX, ev.clientY]), true);
  window.addEventListener('pointerup', ev => d.push(['sube', ev.timeStamp, performance.now()]), true);
  new PerformanceObserver(l => { for (const e of l.getEntries()) d.push(['largo', e.startTime, e.startTime + e.duration, Math.round(e.renderStart - e.startTime), Math.round(e.styleAndLayoutStart - e.startTime),
    e.scripts.map(s => s.invoker + ' ' + Math.round(s.duration)).join('; ')]); }).observe({ type: 'long-animation-frame' });
  let ultima = '';
  (function mirar(t) {
    // Va al final del fotograma: lo que la navegación haya pintado en este ya está
    queueMicrotask(() => {
      const v = window.__synthViewTransform;
      const ahora = v ? v.offsetX.toFixed(2) + ',' + v.offsetY.toFixed(2) + ',' + v.scale.toFixed(4) : '';
      const m = document.querySelector('.minimapa');
      d.push(['cuadro', t, performance.now(), ahora !== ultima ? 1 : 0, m?.classList.contains('es-visible') ? 1 : 0]);
      if (ahora !== ultima) { ultima = ahora; }
    });
    requestAnimationFrame(mirar);
  })(0);
})()`;

const mediana = (v) => { const o = v.filter(x => x !== null && Number.isFinite(x)).sort((a, b) => a - b); return o.length ? o[Math.floor((o.length - 1) / 2)] : null; };

try {
  await mkdir(CARPETA, { recursive: true });
  await adb('forward', `tcp:${PUERTO}`, 'localabstract:chrome_devtools_remote');
  if (REVERSO) await adb('reverse', `tcp:${REVERSO}`, `tcp:${REVERSO}`);
  // Con `am`, y no con `monkey`, que al acabar deja puesto el giro automático
  await delante('com.android.chrome');
  await esperar(1500);
  const [largo, corto] = (await sh('wm size')).match(/(\d+)x(\d+)/).slice(1).map(Number).sort((a, b) => b - a);
  const version = await (await fetch(`${CDP}/json/version`)).json();
  nav = await conectar(version.webSocketDebuggerUrl);
  ({ targetId } = await nav.send('Target.createTarget', { url: 'about:blank' }));
  await nav.send('Target.activateTarget', { targetId });
  pag = await conectar(`${CDP.replace(/^http/, 'ws')}/devtools/page/${targetId}`);
  // Con la pestaña ya delante, que si no puede quedarse con las medidas de antes
  // Por los ajustes: con «cmd window user-rotation lock 1» hay móviles que no giran
  await sh('cmd window fixed-to-user-rotation enabled; settings put system accelerometer_rotation 0; settings put system user_rotation 1');
  await esperar(2000);
  await pag.send('Network.enable');
  await pag.send('Network.setBypassServiceWorker', { bypass: true });
  await pag.send('Page.enable');
  await pag.send('Page.addScriptToEvaluateOnNewDocument', { source: deEntrada });
  await pag.send('Page.navigate', { url: URL_WEB });
  const evaluar = async (expr) => {
    const r = await pag.send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
    return r.result.value;
  };
  const esperarA = async (expr, ms = 90000) => {
    const fin = Date.now() + ms;
    while (Date.now() < fin) { siLoCogen(); if (await evaluar(expr).catch(() => false)) return; await esperar(300); }
    throw new Error(`no llega: ${expr}`);
  };
  const REPOSADA = `(() => { const e = window.__synthVistaHibrida?.estado(); return !!(e?.fondosListos && e.alDia === 11 && !e.borradores && !e.moviendo && !e.enseñando && !e.haciendose.length); })()`;
  await esperarA(`document.querySelectorAll('.panel').length >= 7 && ${REPOSADA}`);
  const apartarDialogo = () => evaluar(`(() => { document.querySelectorAll('.toast, .orientation-hint').forEach(e => e.remove());
    const o = document.querySelector('.confirm-dialog-overlay--visible');
    if (o) { o.classList.remove('confirm-dialog-overlay--visible'); o.inert = true; } })()`);
  await apartarDialogo();
  await esperar(3000);
  await apartarDialogo();
  const web = await evaluar(`fetch('build-info.json').then(r => r.json()).then(j => j.version || JSON.stringify(j)).catch(() => '?')`);
  const ventana = await evaluar('({ w: innerWidth, h: innerHeight, dpr: devicePixelRatio })');
  console.log(`giro: ${await sh('settings get system accelerometer_rotation; settings get system user_rotation; dumpsys window displays | grep mCurrentRotation; dumpsys window | grep mCurrentFocus')} ${await evaluar('document.visibilityState + " " + screen.width + " " + screen.orientation.type')}`.replace(/\s+/g, ' '));
  console.log(`${version.Browser} · versión ${web} · ventana ${ventana.w}×${ventana.h} @${ventana.dpr} · pantalla ${largo}×${corto}`);

  const puntoLibre = () => evaluar(`(() => {
    const p = document.getElementById(${JSON.stringify(PANEL)});
    const r = p.getBoundingClientRect();
    const fuera = 'button, input, .knob, .knob-wrap, .slider, .switch, .toggle, .synth-toggle, .pin-btn, .rotary-switch, .panel-zoom-btn, [role="button"], [role="slider"], [data-prevent-pan="true"]';
    for (let fy = 0.3; fy < 0.95; fy += 0.04) for (let fx = 0.3; fx < 0.95; fx += 0.04) {
      const x = r.left + r.width * fx, y = r.top + r.height * fy;
      if (x < 20 || y < 20 || x > innerWidth - 20 || y > innerHeight - 20) continue;
      const el = document.elementFromPoint(x, y);
      if (el && p.contains(el) && !el.closest(fuera)) return { x, y };
    }
    return null;
  })()`);
  const dobleToque = async ({ x, y }) => {
    const t = Date.now() / 1000;
    for (const dt of [0, 0.12]) {
      await pag.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y, id: 0 }], timestamp: t + dt });
      await pag.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [], timestamp: t + dt + 0.04 });
    }
  };
  const veces = () => evaluar('window.__synthNavState.scale / window.__synthNavState.escalaDeEncaje()');
  const lejos = await veces();
  const alejar = async () => {
    for (let i = 0; i < 4 && await veces() > lejos * 1.2; i++) { await dobleToque(await puntoLibre()); await esperar(1800); }
    if (await veces() > lejos * 1.2) throw new Error('no vuelve a la vista de abrir');
    await esperarA(REPOSADA);
  };
  const acercar = async () => {
    for (let i = 0; i < 4 && await veces() < lejos * 1.5; i++) { await dobleToque(await puntoLibre()); await esperar(1800); }
    if (await veces() < lejos * 1.5) throw new Error('el doble toque no acerca');
    await esperarA(REPOSADA);
  };
  const ponerOpcion = async (que) => {
    for (let i = 0; i < 4 && await evaluar('__opcion()') !== que; i++) await evaluar(`document.getElementById('btnMinimapa').click()`);
    if (await evaluar('__opcion()') !== que) throw new Error(`no hay manera de poner «${que}»`);
  };

  // ── Los arrastres ──
  const traza = [];
  let acabada = null;
  pag.on('Tracing.dataCollected', ({ value }) => traza.push(...value));
  pag.on('Tracing.tracingComplete', () => acabada?.());
  await pag.send('Tracing.start', { transferMode: 'ReportEvents', bufferUsageReportingInterval: 5000,
    traceConfig: { recordMode: 'recordUntilFull', traceBufferSizeInKb: 300000,
      includedCategories: ['blink.user_timing', 'devtools.timeline', 'toplevel', 'cc', 'cc.benchmark', 'benchmark', 'viz', 'gpu', 'blink', 'disabled-by-default-devtools.timeline'] } });

  const medidas = [];
  let sentido = 1;
  const ALTO = Math.round(corto * 0.5);
  async function arrastrar(modo, pausa, clase) {
    siLoCogen();
    const n = await evaluar(`(() => { const n = __pasos.length; performance.mark('gesto ${medidas.length}'); return n; })()`);
    const [x0, x1] = sentido > 0 ? [0.6, 0.35] : [0.35, 0.6];
    sentido = -sentido;
    await sh(`input swipe ${Math.round(largo * x0)} ${ALTO} ${Math.round(largo * x1)} ${ALTO} 600`);
    await esperar(pausa);
    const pasos = await evaluar(`__pasos.slice(${n})`);
    const primero = pasos.find(p => p[0] === 'mueve');
    if (!primero) { console.log(`   ${modo} ${pausa}: el dedo no llegó`); return; }
    const t0 = primero[1];
    const cuadros = pasos.filter(p => p[0] === 'cuadro' && p[2] >= t0 - 40);
    const cambia = cuadros.find(c => c[3] && c[2] > t0);
    const sube = pasos.find(p => p[0] === 'sube')?.[1] ?? t0 + 600;
    const tiempos = cuadros.map(c => c[2]);
    let peor = 0;
    let peorEn = 0;
    for (let i = 1; i < tiempos.length && tiempos[i - 1] < t0 + 350; i++) if (tiempos[i] - tiempos[i - 1] > peor) { peor = tiempos[i] - tiempos[i - 1]; peorEn = tiempos[i - 1] - t0; }
    const m = { n: medidas.length, modo, pausa, clase, estaba: cuadros[0]?.[4], cambia: cambia ? cambia[2] - t0 : null, tCambia: cambia?.[2], t0, peor, peorEn,
      cuadros: cuadros.filter(c => c[2] < sube).length, largos: pasos.filter(p => p[0] === 'largo' && p[2] > t0 && p[1] < t0 + 600).map(p => ({ en: Math.round(p[1] - t0), dura: Math.round(p[2] - p[1]), pinta: p[3], estilo: p[4], que: p[5] })) };
    medidas.push(m);
    console.log(`   ${String(m.n).padStart(3)} ${clase.padEnd(8)} ${modo.padEnd(12)} pausa ${String(pausa).padStart(4)}  estaba ${m.estaba}  la vista cambia a ${m.cambia?.toFixed(0)} ms · peor fotograma ${peor.toFixed(0)} (a ${peorEn.toFixed(0)}) ${m.largos.map(l => `[${l.en}+${l.dura}, pinta ${l.pinta}, estilo ${l.estilo}: ${l.que}]`).join(' ')}`);
  }

  await acercar();
  console.log(`de cerca: ${(await veces()).toFixed(2)} veces; minimapa ${await evaluar(`document.querySelector('.minimapa').className + ' ' + document.querySelector('.minimapa').style.cssText`)}`);
  await esperar(2600);
  for (let v = 0; v < Number(VUELTAS); v++) {
    for (const modo of v % 2 ? [...MODOS].reverse() : MODOS) {
      await ponerOpcion(modo);
      for (const pausa of PAUSAS) {
        // Uno que no cuenta, para que lo de antes sea siempre lo mismo
        await sh(`input swipe ${Math.round(largo * 0.5)} ${ALTO} ${Math.round(largo * 0.5)} ${ALTO + sentido * 60} 200`);
        await esperar(pausa);
        await arrastrar(modo, pausa, 'seguido');
        await arrastrar(modo, pausa, 'seguido');
      }
    }
  }
  if (process.env.PRIMERA === '1') {
    for (let v = 0; v < Number(VUELTAS); v++) for (const modo of v % 2 ? [...MODOS].reverse() : MODOS) {
      await ponerOpcion(modo);
      await alejar();
      await esperar(1500);
      await acercar();
      await esperar(600);
      await arrastrar(modo, 1500, 'primero');
    }
  }
  const fin = new Promise(r => { acabada = r; });
  await pag.send('Tracing.end');
  await fin;
  await writeFile(path.join(CARPETA, 'traza.json'), JSON.stringify({ traceEvents: traza }));

  // ── De la traza: cuándo se presenta el primer fotograma con la vista ya movida ──
  const marcas = traza.filter(e => /^gesto \d+$/.test(e.name));
  const cuadrosDeTraza = traza.filter(e => e.name === 'PipelineReporter' && (e.ph === 'b' || e.ph === 'e'));
  const abiertos = new Map();
  const presentados = [];
  for (const e of cuadrosDeTraza.sort((a, b) => a.ts - b.ts)) {
    const k = `${e.pid}/${e.id2?.local ?? e.id}`;
    if (e.ph === 'b') abiertos.set(k, e);
    else { const b = abiertos.get(k); if (b) presentados.push({ de: b.ts, a: e.ts, ...(b.args?.chrome_frame_reporter || {}), ...(e.args?.chrome_frame_reporter || {}) }); abiertos.delete(k); }
  }
  for (const m of medidas) {
    const marca = marcas.find(e => e.name === `gesto ${m.n}`);
    const origen = marca && marca.args?.data?.startTime !== undefined ? marca.ts - marca.args.data.startTime * 1000 : null;
    if (origen === null || m.tCambia === undefined) continue;
    const cambia = origen + m.tCambia * 1000;
    // El fotograma cuyo intervalo abarca el momento en que el guion movió la vista
    const suyo = presentados.filter(p => p.de <= cambia && p.a >= cambia && !/DROPPED|NO_UPDATE/.test(p.state || '')).sort((a, b) => b.de - a.de)[0];
    m.seVe = suyo ? (suyo.a - origen) / 1000 - m.t0 : null;
  }
  console.log('\n  clase     opción        pausa   n   la vista cambia   se ve    peor fotograma (mediana / máx)');
  const grupos = new Map();
  for (const m of medidas) { const k = `${m.clase.padEnd(8)}  ${m.modo.padEnd(12)}  ${String(m.pausa).padStart(5)}`; (grupos.get(k) || grupos.set(k, []).get(k)).push(m); }
  const f = (v) => (v === null || v === undefined ? '—' : v.toFixed(0)).padStart(5);
  for (const [k, g] of grupos) console.log(`  ${k}  ${String(g.length).padStart(2)}   ${f(mediana(g.map(m => m.cambia)))} / ${f(Math.max(...g.map(m => m.cambia ?? 0)))}   ${f(mediana(g.map(m => m.seVe ?? null)))} / ${f(Math.max(...g.map(m => m.seVe ?? 0)))}   ${f(mediana(g.map(m => m.peor)))} / ${f(Math.max(...g.map(m => m.peor)))}`);
  console.log('  (ms desde que el dedo se mueve)');
  await writeFile(path.join(CARPETA, 'medidas.json'), JSON.stringify({ web, navegador: version.Browser, ventana, medidas }, null, 1));
} catch (err) {
  console.error(`ERROR: ${err.message}`);
  process.exitCode = 1;
} finally {
  await devolver();
}
