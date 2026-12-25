#!/usr/bin/env node
// El mando tocado justo después de un zoom, en un móvil de verdad, por adb y la depuración remota de
// su Chrome: se acerca a un panel con doble toque y, a los pocos ms de acabar el zoom, un dedo (adb
// shell input: pasa por donde pasan los dedos) toca un mando y, en cuanto se puede, lo arrastra.
// Dice a los cuántos ms de cada toque está en la pantalla lo que ese toque cambia: es lo que mide el
// navegador para cada suceso (Event Timing, lo del INP), hasta el fotograma ya presentado. Con
// PELICULA=1 guarda además los fotogramas de la página con su hora (Page.startScreencast), que lee
// leer_toque_movil.mjs: ahí se ve cuándo gira el mando. `screenrecord` no vale en todos los móviles.
//
// Antes: el móvil por adb, encendido y sin bloquear; Chrome delante y la pantalla apaisada los pone el
// guion, y al acabar lo deja todo como estaba. Si alguien toca la pantalla de verdad a media medida,
// para y se lo devuelve.
// Uso:  node design/zoom-general/medir_toque_movil.mjs <url> <carpeta> [esperas=100,300,700]
//       ADB='adb -s <serie>'   CDP=http://127.0.0.1:9223   PANEL=panel-3   MANDO=3 (el n.º de los que se ven)
//       VOLVER_A=<paquete>  la aplicación que se deja delante al acabar      PELICULA=1
//       las esperas son los ms entre el final del zoom (la vista deja de cambiar) y el dedo
import { spawn, execFile } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

const [URL_WEB, CARPETA, ESPERAS = '100,300,700'] = process.argv.slice(2);
if (!URL_WEB || !CARPETA) { console.error('uso: medir_toque_movil.mjs <url> <carpeta> [esperas]'); process.exit(2); }
const ADB = (process.env.ADB || 'adb').split(' ').filter(Boolean);
const PUERTO = new URL(process.env.CDP || 'http://127.0.0.1:9223').port;
const CDP = process.env.CDP || 'http://127.0.0.1:9223';
const PANEL = process.env.PANEL || 'panel-3';
const MANDO = Number(process.env.MANDO || 3);
const PELICULA = process.env.PELICULA === '1';
/** Lo que dura el toque que elige, y el arrastre que gira (ms y px del aparato). */
const TOQUE_MS = 60;
const ARRASTRE_MS = 700;
const ARRASTRE_PX = 330;

const esperar = (ms) => new Promise(r => setTimeout(r, ms));
const adb = (...args) => new Promise((ok, mal) => execFile(ADB[0], [...ADB.slice(1), ...args], { maxBuffer: 1 << 26 },
  (err, out, errTxt) => (err ? mal(new Error(`adb ${args.join(' ')}: ${errTxt || err.message}`)) : ok(out.trim()))));
const sh = (orden) => adb('shell', orden);

/** Una conexión CDP con promesas por id. */
async function conectar(ws) {
  const s = new WebSocket(ws);
  await new Promise((ok, mal) => { s.onopen = ok; s.onerror = mal; });
  let id = 0;
  const pend = new Map();
  const oyentes = new Map();
  s.onmessage = (m) => {
    const d = JSON.parse(m.data);
    if (d.method) { oyentes.get(d.method)?.(d.params); return; }
    if (!d.id || !pend.has(d.id)) return;
    const { ok, mal } = pend.get(d.id);
    pend.delete(d.id);
    d.error ? mal(new Error(`${d.error.message} ${d.error.data || ''}`)) : ok(d.result);
  };
  return {
    send: (method, params = {}) => new Promise((ok, mal) => { const i = ++id; pend.set(i, { ok, mal }); s.send(JSON.stringify({ id: i, method, params })); }),
    on: (method, f) => oyentes.set(method, f),
    close: () => s.close()
  };
}

// ── El aparato: cómo estaba, para dejarlo igual ──
const antes = {
  giro: await sh('settings get system user_rotation'),
  giroSolo: await sh('settings get system accelerometer_rotation'),
  foco: await sh('dumpsys window | grep mCurrentFocus')
};
console.log(`delante estaba: ${antes.foco.replace(/.*\{[^ ]+ [^ ]+ /, '').replace('}', '')}`);

/** Un toque de verdad en la pantalla (o una tecla): quien manda es quien lo tiene en la mano. */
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
  // El giro, como estaba; y los dos ajustes a mano al final, que hay móviles que con lo primero dejan el giro automático puesto
  await sh(`cmd window user-rotation ${antes.giroSolo === '1' ? 'free' : `lock ${antes.giro}`}; cmd window fixed-to-user-rotation default; sleep 1; `
    + `settings put system accelerometer_rotation ${antes.giroSolo}; settings put system user_rotation ${antes.giro}`).catch(e => console.error(e.message));
  if (nav && targetId) await nav.send('Target.closeTarget', { targetId }).catch(() => {});
  pag?.close();
  nav?.close();
  await adb('forward', '--remove', `tcp:${PUERTO}`).catch(() => {});
  // Si lo tiene en la mano, la aplicación la elige él
  if (!cogido && process.env.VOLVER_A) await sh(`monkey -p ${process.env.VOLVER_A} -c android.intent.category.LAUNCHER 1`).catch(e => console.error(e.message));
}
// Pase lo que pase, el aparato se queda como estaba
for (const senal of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(senal, () => devolver().finally(() => process.exit(1)));
process.on('unhandledRejection', (err) => { console.error(`ERROR: ${err?.message || err}`); devolver().finally(() => process.exit(1)); });

try {
  await mkdir(CARPETA, { recursive: true });
  await adb('forward', `tcp:${PUERTO}`, 'localabstract:chrome_devtools_remote');
  await sh('monkey -p com.android.chrome -c android.intent.category.LAUNCHER 1');
  await sh('cmd window fixed-to-user-rotation enabled; cmd window user-rotation lock 1');
  await esperar(1500);
  const [largo, corto] = (await sh('wm size')).match(/(\d+)x(\d+)/).slice(1).map(Number).sort((a, b) => b - a);

  const version = await (await fetch(`${CDP}/json/version`)).json();
  nav = await conectar(version.webSocketDebuggerUrl);
  ({ targetId } = await nav.send('Target.createTarget', { url: URL_WEB }));
  await nav.send('Target.activateTarget', { targetId });
  pag = await conectar(`${CDP.replace(/^http/, 'ws')}/devtools/page/${targetId}`);
  // Sin el service worker: si no, una web recién compilada sale con la versión de antes
  await pag.send('Network.enable');
  await pag.send('Network.setBypassServiceWorker', { bypass: true });
  await pag.send('Page.reload', { ignoreCache: true });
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
  await esperar(2500);
  await apartarDialogo();
  const version2 = await evaluar(`fetch('build-info.json').then(r => r.json()).then(j => j.version || JSON.stringify(j)).catch(() => '?')`);
  const ventana = await evaluar(`({ w: innerWidth, h: innerHeight, dpr: devicePixelRatio })`);
  console.log(`Chrome ${version.Browser} · versión ${version2} · ventana ${ventana.w}×${ventana.h} @${ventana.dpr} · pantalla ${largo}×${corto}`);

  // ── El diario de la página: cada cosa con su hora (la del aparato) ──
  await evaluar(`(() => {
    const d = window.__diario = [];
    const apuntar = (que) => d.push({ t: Math.round((performance.timeOrigin + performance.now()) * 10) / 10, que });
    window.__apuntar = apuntar;
    const h = window.__synthVistaHibrida;
    for (const que of ['empezar', 'parar', 'vivo']) h.escuchar(que, () => apuntar(que));
    // La hora de cada suceso es la del toque (ev.timeStamp), no la de cuando la página lo atiende; los del
    // guion traen la hora del ordenador que lo lanza, que no es la del móvil
    const hora = (ms) => Math.round((performance.timeOrigin + ms) * 10) / 10;
    for (const t of ['pointerdown', 'pointerup', 'pointercancel']) window.addEventListener(t, (ev) => {
      if (t === 'pointerdown') window.__giro = null;
      d.push({ t: hora(window.__deGuion ? performance.now() : ev.timeStamp), que: t + ' ' + ev.clientX.toFixed(1) + ' ' + ev.clientY.toFixed(1) + ' (atendido a los ' + Math.round(performance.now() - ev.timeStamp) + ' ms) ' + (ev.pointerType === 'touch' && !window.__deGuion ? 'dedo' : 'guion') });
    }, true);
    // Lo que mide el navegador de cada suceso: hasta el fotograma presentado con lo que haya cambiado
    new PerformanceObserver((lista) => {
      for (const e of lista.getEntries()) {
        if (e.name !== 'pointerdown' && e.name !== 'pointerup') continue;
        d.push({ t: hora(e.startTime + e.duration), suceso: hora(e.startTime), que: 'pintado ' + e.name + ' a los ' + e.duration + ' ms del suceso (el guion, de ' + Math.round(e.processingStart - e.startTime) + ' a ' + Math.round(e.processingEnd - e.startTime) + ')' });
      }
    }).observe({ type: 'event', durationThreshold: 16 });
    let antes = '';
    let escala = 0;
    let quieta = 0;
    (function mirar() {
      const e = h.estado();
      const s = window.__synthNavState.scale;
      // El zoom acaba cuando la escala lleva dos fotogramas sin cambiar
      if (s !== escala) { escala = s; quieta = 0; } else if (++quieta === 2) apuntar('escala quieta ' + s.toFixed(4));
      const p = document.getElementById(${JSON.stringify(PANEL)});
      const como = p.classList.contains('en-pausa') ? 'en-pausa' : p.classList.contains('en-lienzo') ? 'en-lienzo' : 'vivo';
      const ahora = como + (p.style.clipPath ? ' recortado' : '') + ' · telón ' + e.telon + ' · por pintar ' + e.porPintar.length
        + ' · piezas ' + (document.getElementById('viewportInner').classList.contains('solo-lienzo') ? 'no' : 'sí')
        + ' · encendidos ' + document.querySelectorAll('.is-tooltip-active').length
        + ' · cartelitos ' + document.querySelectorAll('.knob-tooltip.is-visible').length + ' «' + (document.querySelector('.knob-tooltip')?.textContent || '') + '»';
      if (ahora !== antes) { apuntar(ahora); antes = ahora; }
      // El mando de la medida: la primera vez que gira tras posar un dedo
      const giro = window.__mando?.querySelector('.knob-inner')?.style.transform || '';
      if (window.__giro === null) window.__giro = giro;
      else if (giro !== window.__giro && window.__giro !== undefined) { apuntar('gira el mando: ' + giro); window.__giro = undefined; }
      requestAnimationFrame(mirar);
    })();
  })()`);

  // ── De px de la web a px de la pantalla: dos toques de verdad, y dónde caen ──
  const caidos = [];
  for (const [fx, fy] of [[0.3, 0.45], [0.7, 0.75]]) {
    const [X, Y] = [Math.round(largo * fx), Math.round(corto * fy)];
    const n = await evaluar(`window.__diario.length`);
    await sh(`input tap ${X} ${Y}`);
    await esperar(500);
    const caido = await evaluar(`window.__diario.slice(${n}).find(a => a.que.startsWith('pointerdown'))?.que`);
    if (!caido) throw new Error('el toque de calibrar no llega a la página (¿otra cosa delante?)');
    const [, x, y] = caido.split(' ').map(Number);
    caidos.push({ X, Y, x, y });
    await esperar(500);
  }
  const kx = (caidos[1].X - caidos[0].X) / (caidos[1].x - caidos[0].x);
  const ky = (caidos[1].Y - caidos[0].Y) / (caidos[1].y - caidos[0].y);
  const aPantalla = ({ x, y }) => ({ X: Math.round(caidos[0].X + (x - caidos[0].x) * kx), Y: Math.round(caidos[0].Y + (y - caidos[0].y) * ky) });
  console.log(`un px de la web son ${kx.toFixed(3)} × ${ky.toFixed(3)} de la pantalla; la web empieza en ${aPantalla({ x: 0, y: 0 }).X}, ${aPantalla({ x: 0, y: 0 }).Y}`);
  await esperar(1500);

  const veces = () => evaluar(`window.__synthNavState.scale / window.__synthNavState.escalaDeEncaje()`);
  const puntoLibre = () => evaluar(`(() => {
    const p = document.getElementById(${JSON.stringify(PANEL)});
    const r = p.getBoundingClientRect();
    const fuera = 'button, input, select, textarea, a, .knob, .knob-inner, .knob-cap, .knob-wrap, .slider, .switch, .toggle, .fader, '
      + '.output-fader, .output-channel__slider, .output-channel__switch, .synth-toggle, .pin-btn, .matrix-cell, .joystick-pad, '
      + '.joystick-handle, .panel7-joystick-pad, .panel7-seq-switch, .panel7-seq-button, .panel-zoom-btn, [role="button"], '
      + '[role="slider"], [draggable="true"], [data-prevent-pan="true"], .rotary-switch, .output-channel__slider-wrap';
    for (let fy = 0.3; fy < 0.95; fy += 0.04) for (let fx = 0.3; fx < 0.95; fx += 0.04) {
      const x = r.left + r.width * fx, y = r.top + r.height * fy;
      if (x < 20 || y < 20 || x > innerWidth - 20 || y > innerHeight - 20) continue;
      const el = document.elementFromPoint(x, y);
      if (el && p.contains(el) && !el.closest(fuera)) return { x, y };
    }
    return null;
  })()`);
  // Dos toques con su hora: por la depuración remota cada uno espera a la página, y se pasarían de la ventana
  const dobleToque = async ({ x, y }) => {
    const t = Date.now() / 1000;
    await evaluar('window.__deGuion = true');
    for (const dt of [0, 0.12]) {
      await pag.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y, id: 0 }], timestamp: t + dt });
      await pag.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [], timestamp: t + dt + 0.04 });
    }
    await evaluar('window.__deGuion = false');
  };
  /** Un mando del panel que se vea entero, con sitio por arriba para el cartelito y por abajo para arrastrar. */
  const elMando = () => evaluar(`(() => {
    const todos = [...document.querySelectorAll('#${PANEL} .knob:has(> .knob-inner)')].map(e => [e, e.getBoundingClientRect()])
      .filter(([, r]) => r.top > 90 && r.bottom < innerHeight - 110 && r.left > 120 && r.right < innerWidth - 120);
    const [el, r] = window.__mando ? [window.__mando, window.__mando.getBoundingClientRect()] : todos[${MANDO}] || todos[0] || [];
    window.__mando = el;
    return r ? { x: r.left + r.width / 2, y: r.top + r.height / 2, lado: r.width } : null;
  })()`);
  const alejar = async () => {
    for (let i = 0; i < 3 && await veces() > lejos * 1.2; i++) { await dobleToque(await puntoLibre()); await esperar(1500); }
    if (await veces() > lejos * 1.2) throw new Error('no vuelve a la vista de abrir');
    await esperarA(REPOSADA);
    await esperar(1500);
  };
  const acercar = async (desde) => {
    const n = await evaluar(`window.__diario.length`);
    await dobleToque(desde);
    await esperarA(`window.__diario.slice(${n}).some(a => a.que.startsWith('escala quieta'))`, 5000);
    return evaluar(`window.__diario.slice(${n})`);
  };

  // ── El ensayo: dónde queda el mando tras el zoom, cuánto dura el zoom y cuánto tarda `input` en tocar ──
  const lejos = await veces();
  const ida = await puntoLibre();
  if (!ida) throw new Error(`no hay sitio libre en ${PANEL}`);
  const ensayo = await acercar(ida);
  const hora = (apuntes, que) => apuntes.find(a => a.que.startsWith(que))?.t;
  const duraZoom = hora(ensayo, 'escala quieta') - hora(ensayo, 'pointerdown');
  if (await veces() < lejos * 1.5) throw new Error(`el doble toque no acerca a ${PANEL}`);
  await esperarA(REPOSADA);
  const mando = await elMando();
  if (!mando) throw new Error(`no hay un mando a la vista en ${PANEL}`);
  const M = aPantalla(mando);
  // Cuánto tarda `input` desde que se pide hasta que el dedo está puesto: en un sitio libre
  const libre = aPantalla(await puntoLibre());
  const n0 = await evaluar(`window.__diario.length`);
  const pedido = Number((await sh(`date +%s%N; input swipe ${libre.X} ${libre.Y} ${libre.X} ${libre.Y} ${TOQUE_MS}`)).slice(0, 13));
  await esperar(400);
  const tardaInput = hora(await evaluar(`window.__diario.slice(${n0})`), 'pointerdown') - pedido;
  console.log(`el zoom dura ${Math.round(duraZoom)} ms; input tarda ${Math.round(tardaInput)} ms en tocar; el mando queda en ${M.X}, ${M.Y} (${Math.round(mando.lado * kx)} px de lado)`);
  await esperar(1500);
  await alejar();

  // ── Las pasadas ──
  const resumen = [];
  let marco = null;
  pag.on('Page.screencastFrame', (f) => {
    pag.send('Page.screencastFrameAck', { sessionId: f.sessionId }).catch(() => {});
    if (marco) marco.push(writeFile(path.join(marco.carpeta, `f-${Math.round(f.metadata.timestamp * 1000)}.jpg`), Buffer.from(f.data, 'base64')));
  });
  for (const [i, espera] of ESPERAS.split(',').map(Number).entries()) {
    siLoCogen();
    const nombre = `pasada-${i + 1}`;
    if (PELICULA) {
      marco = Object.assign([], { carpeta: path.join(CARPETA, nombre) });
      await mkdir(marco.carpeta, { recursive: true });
      await pag.send('Page.startScreencast', { format: 'jpeg', quality: 80, everyNthFrame: 1 });
      await esperar(500);
    }
    const n = await evaluar(`window.__diario.length`);
    // El dedo sale ya, con su espera dentro del aparato: el toque que elige y, en cuanto se puede, el arrastre que gira
    const dormir = Math.max(0, duraZoom + espera - tardaInput) / 1000;
    const dedo = sh(`sleep ${dormir.toFixed(3)}; input swipe ${M.X} ${M.Y} ${M.X} ${M.Y} ${TOQUE_MS}; input swipe ${M.X} ${M.Y} ${M.X} ${M.Y + ARRASTRE_PX} ${ARRASTRE_MS}`);
    if (duraZoom + espera < tardaInput) await esperar(tardaInput - duraZoom - espera);
    await dobleToque(ida);
    await dedo;
    await esperar(4500);
    siLoCogen();
    if (PELICULA) {
      await pag.send('Page.stopScreencast');
      await Promise.all(marco);
      marco = null;
    }
    const apuntes = await evaluar(`window.__diario.slice(${n})`);
    const cartel = await evaluar(`(() => { const r = document.querySelector('.knob-tooltip')?.getBoundingClientRect(); return r ? { x: r.left, y: r.top, ancho: r.width, alto: r.height } : null; })()`);
    const ahora = await elMando();
    const quieta = hora(apuntes, 'escala quieta');
    // Lo que importa: de cada toque del dedo, cuándo está pintado lo que cambia
    const de = (que, k) => apuntes.filter(a => a.que.startsWith(que) && (a.que.endsWith('dedo') || que.startsWith('pintado')))[k];
    const tras = (t, que) => apuntes.find(a => a.t >= t && a.que.includes(que));
    const [baja1, sube1, baja2, sube2] = [de('pointerdown', 0), de('pointerup', 0), de('pointerdown', 1), de('pointerup', 1)];
    const pintado = (suceso, toque) => { const a = toque && apuntes.find(x => x.que.startsWith(`pintado ${suceso} `) && Math.abs(x.suceso - toque.t) < 40); return a ? Math.round(a.t - toque.t) : null; };
    const r = {
      nombre, espera, real: baja1 ? Math.round(baja1.t - quieta) : null,
      elegido: sube1 && tras(sube1.t, 'encendidos 1') ? Math.round(tras(sube1.t, 'encendidos 1').t - sube1.t) : null,
      pintadoElegir: pintado('pointerup', sube1),
      pintadoAgarrar: pintado('pointerdown', baja2),
      primerGiro: baja2 && tras(baja2.t, 'gira') ? Math.round(tras(baja2.t, 'gira').t - baja2.t) : null,
      pintadoSoltar: pintado('pointerup', sube2),
      todoVivo: sube1 && tras(sube1.t, 'vivo · telón false · por pintar 0') ? Math.round(tras(sube1.t, 'vivo · telón false · por pintar 0').t - sube1.t) : null,
      movido: Math.hypot(ahora.x - mando.x, ahora.y - mando.y)
    };
    resumen.push(r);
    await writeFile(path.join(CARPETA, `${nombre}.json`), JSON.stringify({
      ...r, version: version2, ventana, mando: { x: mando.x, y: mando.y, lado: mando.lado }, cartel, arrastre: ARRASTRE_PX / ky, quieta, apuntes
    }, null, 1));
    console.log(`\n${nombre}: pedido a los ${espera} ms del final del zoom, el dedo cayó a los ${r.real}`);
    for (const a of apuntes) console.log(`   ${String(Math.round(a.t - quieta)).padStart(6)} ms  ${a.que}`);
    await alejar();
  }
  const ms = (v) => (v === null ? '—' : `${v}`).padStart(7);
  console.log('\n  dedo tras   elegido   SE VE     al agarrarlo   primer giro   al soltarlo   todo vivo');
  console.log('  el zoom     (guion)   elegido   se ve          (guion)       se ve         (del 1.er toque)');
  for (const r of resumen) console.log(`  ${ms(r.real)}   ${ms(r.elegido)}   ${ms(r.pintadoElegir)}   ${ms(r.pintadoAgarrar)}        ${ms(r.primerGiro)}       ${ms(r.pintadoSoltar)}       ${ms(r.todoVivo)}`);
  console.log('  (ms; «se ve» cuenta desde el suceso —levantar el dedo que elige, posar el que agarra, levantar el que suelta— hasta el fotograma presentado)');
  await writeFile(path.join(CARPETA, 'resumen.json'), JSON.stringify({ version: version2, navegador: version.Browser, ventana, panel: PANEL, pasadas: resumen }, null, 1));
} catch (err) {
  console.error(`ERROR: ${err.message}`);
  process.exitCode = 1;
} finally {
  await devolver();
}
